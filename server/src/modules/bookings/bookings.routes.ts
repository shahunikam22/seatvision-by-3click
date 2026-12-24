import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { buildBulkInsertValues, query, withTransaction } from "../../config/db.js";
import { env } from "../../config/env.js";
import { getRazorpayClient, hasRealRazorpayTestKeys } from "../../config/razorpay.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { emitSeatUpdate } from "../../realtime/socket.js";
import { logAudit } from "../../utils/audit.js";
import { randomTokenHex } from "../../utils/crypto.js";
import { sendBrandedEmail } from "../../utils/email.js";
import { AppError } from "../../utils/errors.js";
import { computeBookingTotals, splitAmountExact } from "../../utils/money.js";
import { promoteWaitlistForShow } from "../waitlist/waitlist.service.js";
import { calculatePromoDiscount } from "../discovery/extras.routes.js";
import { computeRefundPolicy } from "./refundPolicy.js";

export const bookingsRouter = Router();

const createBookingSchema = z.object({
  showId: z.number().int().positive(),
  lockToken: z.string().uuid("Valid seat lock token is required."),
  bookingType: z.enum(["SINGLE", "GROUP_SPLIT"]).default("SINGLE"),
  promoCode: z.string().trim().max(32).optional(),
  foodItems: z.array(z.object({ foodItemId: z.number().int().positive(), quantity: z.number().int().min(1).max(10) })).max(20).default([]),
  splitMembers: z.array(z.object({ name: z.string().trim().min(1).max(120), email: z.string().trim().toLowerCase().email().max(191) })).min(2).max(6).optional(),
});

function generateBookingCode(): string {
  return `SV3-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
}

bookingsRouter.post("/", requireAuth, requireRole("CUSTOMER"), validate(createBookingSchema), async (req, res, next) => {
  try {
    const { showId, lockToken, bookingType, foodItems, splitMembers, promoCode } = req.body;
    if (bookingType === "GROUP_SPLIT" && (!splitMembers || splitMembers.length < 2)) {
      throw new AppError(400, "SPLIT_MEMBERS_REQUIRED", "Add 2 to 6 members for group split booking.");
    }

    const booking = await withTransaction(async (db) => {
      const locked = await db.query<Record<string, unknown>>(
        `SELECT i.seat_id, i.effective_price_paise, i.lock_expires_at,
                st.seat_code, s.theatre_id, t.owner_id
         FROM show_seat_inventory i
         JOIN seats st ON st.id = i.seat_id
         JOIN shows s ON s.id = i.show_id
         JOIN theatres t ON t.id = s.theatre_id
         WHERE i.show_id = $1 AND i.lock_token = $2 AND i.locked_by_user_id = $3 AND i.status = 'LOCKED'
         FOR UPDATE OF i`,
        [showId, lockToken, req.user!.id],
      );
      if (locked.rows.length === 0) throw new AppError(409, "LOCK_NOT_FOUND", "No active seat lock found. Please re-select and lock your seats.");

      const earliestExpiry = locked.rows.reduce((min, r) => Math.min(min, new Date(String(r.lock_expires_at)).getTime()), Infinity);
      if (earliestExpiry < Date.now()) throw new AppError(409, "LOCK_EXPIRED", "Your seat hold has expired. Please lock seats again.");

      const theatreId = Number(locked.rows[0].theatre_id);
      const ownerId = Number(locked.rows[0].owner_id);

      const resolvedFood: Array<{ foodItemId: number; name: string; quantity: number; unitPricePaise: number }> = [];
      if (foodItems.length > 0) {
        const ids = foodItems.map((f: { foodItemId: number }) => f.foodItemId);
        const fRes = await db.query<{ id: number; name: string; price_paise: number }>(
          "SELECT id, name, price_paise FROM food_items WHERE theatre_id = $1 AND is_available = TRUE AND id = ANY($2::bigint[])",
          [theatreId, ids],
        );
        const priceMap = new Map(fRes.rows.map((f) => [Number(f.id), { name: String(f.name), price: Number(f.price_paise) }]));
        for (const item of foodItems) {
          const found = priceMap.get(item.foodItemId);
          if (!found) throw new AppError(400, "INVALID_FOOD_ITEM", "Selected food item is unavailable.");
          resolvedFood.push({ foodItemId: item.foodItemId, name: found.name, quantity: item.quantity, unitPricePaise: found.price });
        }
      }

      let discountPaise = 0;
      let appliedPromo: string | null = null;
      if (promoCode) {
        const pRes = await db.query<Record<string, unknown>>(
          "SELECT code, discount_type, discount_value, min_order_paise, max_discount_paise FROM promo_codes WHERE UPPER(code) = $1 AND is_active = TRUE AND valid_until > NOW() LIMIT 1",
          [String(promoCode).toUpperCase()],
        );
        if (pRes.rows.length > 0) {
          const seatFoodSub =
            locked.rows.reduce((s, r) => s + Number(r.effective_price_paise), 0) +
            resolvedFood.reduce((s, f) => s + f.unitPricePaise * f.quantity, 0);
          const p = pRes.rows[0];
          const calc = calculatePromoDiscount(seatFoodSub, {
            discountType: String(p.discount_type) as "FLAT" | "PERCENT",
            discountValue: Number(p.discount_value),
            minOrderPaise: Number(p.min_order_paise),
            maxDiscountPaise: Number(p.max_discount_paise),
          });
          if (calc.eligible) {
            discountPaise = calc.discountPaise;
            appliedPromo = String(p.code);
          }
        }
      }

      const totals = computeBookingTotals({
        seatPricesPaise: locked.rows.map((r) => Number(r.effective_price_paise)),
        foodItems: resolvedFood,
        convenienceFeePaise: env.CONVENIENCE_FEE_PAISE,
        gstPct: env.TAX_GST_PCT,
        commissionPct: env.PLATFORM_COMMISSION_PCT,
        discountPaise,
      });

      const bookingCode = generateBookingCode();
      const bRes = await db.query<{ id: number }>(
        `INSERT INTO bookings
          (booking_code, user_id, show_id, theatre_id, owner_id, booking_type, status,
           seats_subtotal_paise, food_subtotal_paise, convenience_fee_paise, tax_paise,
           discount_paise, total_paise, commission_paise, owner_share_paise, expires_at, promo_code)
         VALUES ($1, $2, $3, $4, $5, $6, 'PENDING_PAYMENT', $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         RETURNING id`,
        [
          bookingCode, req.user!.id, showId, theatreId, ownerId, bookingType,
          totals.seatsSubtotalPaise, totals.foodSubtotalPaise, totals.convenienceFeePaise,
          totals.taxPaise, totals.discountPaise, totals.totalPaise, totals.commissionPaise,
          totals.ownerSharePaise, new Date(earliestExpiry).toISOString(), appliedPromo,
        ],
      );
      const bookingId = Number(bRes.rows[0].id);

      const seatBulk = buildBulkInsertValues(locked.rows.map((r) => [bookingId, showId, r.seat_id, r.effective_price_paise]));
      await db.query(`INSERT INTO booking_seats (booking_id, show_id, seat_id, unit_price_paise) VALUES ${seatBulk.placeholders}`, seatBulk.flatValues);

      await db.query("UPDATE show_seat_inventory SET booking_id = $1 WHERE show_id = $2 AND lock_token = $3", [bookingId, showId, lockToken]);

      if (resolvedFood.length > 0) {
        const foodBulk = buildBulkInsertValues(resolvedFood.map((f) => [bookingId, f.foodItemId, f.quantity, f.unitPricePaise]));
        await db.query(`INSERT INTO booking_food_items (booking_id, food_item_id, quantity, unit_price_paise) VALUES ${foodBulk.placeholders}`, foodBulk.flatValues);
      }

      const shares: Array<{ id: number; memberName: string; memberEmail: string; shareAmountPaise: number; inviteToken: string; status: string }> = [];
      if (bookingType === "GROUP_SPLIT" && splitMembers) {
        const splitAmounts = splitAmountExact(totals.totalPaise, splitMembers.length);
        for (let i = 0; i < splitMembers.length; i++) {
          const inviteToken = randomTokenHex(24);
          const sRes = await db.query<{ id: number }>(
            `INSERT INTO group_split_shares (booking_id, member_name, member_email, seat_count, share_amount_paise, invite_token, status)
             VALUES ($1, $2, $3, 1, $4, $5, 'PENDING') RETURNING id`,
            [bookingId, splitMembers[i].name, splitMembers[i].email, splitAmounts[i], inviteToken],
          );
          shares.push({ id: Number(sRes.rows[0].id), memberName: splitMembers[i].name, memberEmail: splitMembers[i].email, shareAmountPaise: splitAmounts[i], inviteToken, status: "PENDING" });
        }
      }

      await logAudit(
        { actorUserId: req.user!.id, actorRole: "CUSTOMER", action: "BOOKING_CREATED", entityType: "bookings", entityId: bookingId, metadata: { bookingCode, bookingType, totalPaise: totals.totalPaise } },
        db,
      );

      return { id: bookingId, bookingCode, showId, bookingType, status: "PENDING_PAYMENT", seatCodes: locked.rows.map((r) => String(r.seat_code)), totals, expiresAt: new Date(earliestExpiry).toISOString(), splitShares: shares };
    });

    res.status(201).json({ brand: "SeatVision by 3click", booking });
  } catch (err) {
    next(err);
  }
});

bookingsRouter.get("/mine", requireAuth, requireRole("CUSTOMER"), async (req, res, next) => {
  try {
    const result = await query<Record<string, unknown>>(
      `SELECT b.id, b.booking_code, b.show_id, b.booking_type, b.status, b.total_paise,
              b.confirmed_at, b.cancelled_at, b.created_at,
              m.title AS movie_title, t.name AS theatre_name, t.city, sc.name AS screen_name, s.start_time,
              (SELECT STRING_AGG(st.seat_code, ',' ORDER BY st.seat_code)
               FROM booking_seats bs JOIN seats st ON st.id = bs.seat_id WHERE bs.booking_id = b.id) AS seat_codes,
              (SELECT ticket_code FROM tickets tk WHERE tk.booking_id = b.id LIMIT 1) AS ticket_code
       FROM bookings b
       JOIN shows s ON s.id = b.show_id
       JOIN movies m ON m.id = s.movie_id
       JOIN theatres t ON t.id = b.theatre_id
       JOIN screens sc ON sc.id = s.screen_id
       WHERE b.user_id = $1
       ORDER BY b.created_at DESC`,
      [req.user!.id],
    );
    res.json({
      bookings: result.rows.map((r) => ({
        id: Number(r.id),
        bookingCode: String(r.booking_code),
        showId: Number(r.show_id),
        bookingType: String(r.booking_type),
        status: String(r.status),
        totalPaise: Number(r.total_paise),
        movieTitle: String(r.movie_title),
        theatreName: String(r.theatre_name),
        city: String(r.city),
        screenName: String(r.screen_name),
        startTime: r.start_time,
        seatCodes: r.seat_codes ? String(r.seat_codes).split(",") : [],
        ticketCode: r.ticket_code ? String(r.ticket_code) : null,
        confirmedAt: r.confirmed_at,
        cancelledAt: r.cancelled_at,
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

bookingsRouter.get("/split-shares/:inviteToken", async (req, res, next) => {
  try {
    const result = await query<Record<string, unknown>>(
      `SELECT gs.id, gs.booking_id, gs.member_name, gs.member_email, gs.share_amount_paise, gs.status,
              b.booking_code, b.total_paise, b.status AS booking_status,
              m.title AS movie_title, t.name AS theatre_name, t.city, s.start_time,
              (SELECT STRING_AGG(st.seat_code, ',' ORDER BY st.seat_code)
               FROM booking_seats bs JOIN seats st ON st.id = bs.seat_id WHERE bs.booking_id = b.id) AS seat_codes
       FROM group_split_shares gs
       JOIN bookings b ON b.id = gs.booking_id
       JOIN shows s ON s.id = b.show_id
       JOIN movies m ON m.id = s.movie_id
       JOIN theatres t ON t.id = b.theatre_id
       WHERE gs.invite_token = $1 LIMIT 1`,
      [req.params.inviteToken],
    );
    if (result.rows.length === 0) throw new AppError(404, "SPLIT_SHARE_NOT_FOUND", "Split payment link not found.");
    const r = result.rows[0];
    res.json({
      brand: "SeatVision by 3click",
      share: {
        id: Number(r.id),
        bookingId: Number(r.booking_id),
        bookingCode: String(r.booking_code),
        memberName: String(r.member_name),
        memberEmail: String(r.member_email),
        shareAmountPaise: Number(r.share_amount_paise),
        bookingTotalPaise: Number(r.total_paise),
        status: String(r.status),
        bookingStatus: String(r.booking_status),
        movieTitle: String(r.movie_title),
        theatreName: String(r.theatre_name),
        city: String(r.city),
        startTime: r.start_time,
        seatCodes: r.seat_codes ? String(r.seat_codes).split(",") : [],
      },
    });
  } catch (err) {
    next(err);
  }
});

const cancelSchema = z.object({ reason: z.string().trim().max(300).default("Cancelled by customer") });

bookingsRouter.post("/:id/cancel", requireAuth, requireRole("CUSTOMER"), validate(cancelSchema), async (req, res, next) => {
  try {
    const bookingId = Number(req.params.id);
    if (!Number.isInteger(bookingId) || bookingId <= 0) throw new AppError(400, "INVALID_ID", "Invalid booking ID.");

    let releasedShowId = 0;
    let releasedSeatIds: number[] = [];
    let refundSummary = { refundPct: 0, refundAmountPaise: 0, policyLabel: "" };
    let bookingCode = "";
    let userEmail = "";

    await withTransaction(async (db) => {
      const bRes = await db.query<Record<string, unknown>>(
        `SELECT b.*, s.start_time, u.email
         FROM bookings b JOIN shows s ON s.id = b.show_id JOIN users u ON u.id = b.user_id
         WHERE b.id = $1 LIMIT 1 FOR UPDATE OF b`,
        [bookingId],
      );
      if (bRes.rows.length === 0) throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found.");
      const b = bRes.rows[0];
      if (Number(b.user_id) !== req.user!.id) throw new AppError(403, "FORBIDDEN", "Cannot cancel another customer's booking.");
      if (b.status !== "CONFIRMED" && b.status !== "PENDING_PAYMENT") {
        throw new AppError(409, "CANNOT_CANCEL", `Booking in status ${b.status} cannot be cancelled.`);
      }

      bookingCode = String(b.booking_code);
      userEmail = String(b.email);
      releasedShowId = Number(b.show_id);
      refundSummary =
        b.status === "CONFIRMED"
          ? computeRefundPolicy(Number(b.total_paise), new Date(String(b.start_time)))
          : { refundPct: 0, refundAmountPaise: 0, policyLabel: "Unpaid booking released" };

      const seatRes = await db.query<{ seat_id: number }>("SELECT seat_id FROM booking_seats WHERE booking_id = $1", [bookingId]);
      releasedSeatIds = seatRes.rows.map((s) => Number(s.seat_id));

      if (releasedSeatIds.length > 0) {
        await db.query(
          `UPDATE show_seat_inventory
           SET status = 'AVAILABLE', lock_token = NULL, locked_by_user_id = NULL, lock_expires_at = NULL, booking_id = NULL
           WHERE show_id = $1 AND seat_id = ANY($2::bigint[])`,
          [releasedShowId, releasedSeatIds],
        );
      }

      await db.query("UPDATE booking_seats SET status = 'CANCELLED' WHERE booking_id = $1", [bookingId]);
      await db.query("UPDATE tickets SET is_valid = FALSE WHERE booking_id = $1", [bookingId]);
      await db.query(
        "UPDATE bookings SET status = $1, cancelled_at = NOW(), cancellation_reason = $2 WHERE id = $3",
        [refundSummary.refundAmountPaise > 0 ? "REFUNDED" : "CANCELLED", req.body.reason, bookingId],
      );

      if (refundSummary.refundAmountPaise > 0) {
        const payRes = await db.query<Record<string, unknown>>(
          "SELECT id, razorpay_payment_id FROM payments WHERE booking_id = $1 AND status = 'CAPTURED' LIMIT 1",
          [bookingId],
        );
        if (payRes.rows.length > 0) {
          let rzpRefundId: string | null = null;
          let mode: "RAZORPAY_TEST" | "SIMULATED_REFUND" = "SIMULATED_REFUND";
          const rzp = getRazorpayClient();
          const pid = String(payRes.rows[0].razorpay_payment_id ?? "");
          if (rzp && hasRealRazorpayTestKeys() && pid.startsWith("pay_") && !pid.startsWith("pay_sim_")) {
            const r = await rzp.payments.refund(pid, { amount: refundSummary.refundAmountPaise, notes: { brand: "SeatVision by 3click", bookingCode } });
            rzpRefundId = r.id;
            mode = "RAZORPAY_TEST";
          }
          await db.query(
            `INSERT INTO refunds (booking_id, payment_id, razorpay_refund_id, mode, amount_paise, reason, status, processed_at)
             VALUES ($1, $2, $3, $4, $5, $6, 'PROCESSED', NOW())`,
            [bookingId, payRes.rows[0].id, rzpRefundId, mode, refundSummary.refundAmountPaise, req.body.reason],
          );
          await db.query("UPDATE payout_transfers SET status = 'REVERSED' WHERE booking_id = $1", [bookingId]);
        }
      }

      await logAudit(
        { actorUserId: req.user!.id, actorRole: "CUSTOMER", action: "BOOKING_CANCELLED", entityType: "bookings", entityId: bookingId, metadata: { bookingCode, refundAmountPaise: refundSummary.refundAmountPaise } },
        db,
      );
    });

    if (releasedSeatIds.length > 0) {
      emitSeatUpdate({ showId: releasedShowId, seatIds: releasedSeatIds, status: "AVAILABLE", lockExpiresAt: null });
      await promoteWaitlistForShow(releasedShowId);
    }

    if (userEmail) {
      await sendBrandedEmail({
        to: userEmail,
        subject: `SeatVision by 3click — Booking ${bookingCode} Cancelled`,
        heading: "Booking Cancelled",
        bodyLines: [
          `Your booking <strong>${bookingCode}</strong> has been cancelled.`,
          `Policy applied: ${refundSummary.policyLabel}.`,
          `Refund amount: <strong>₹${(refundSummary.refundAmountPaise / 100).toFixed(2)}</strong>.`,
        ],
      });
    }

    res.json({ ok: true, bookingCode, ...refundSummary });
  } catch (err) {
    next(err);
  }
});
