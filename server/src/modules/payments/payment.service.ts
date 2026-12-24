import crypto from "node:crypto";
import { query, withTransaction, type DbClient } from "../../config/db.js";
import { env } from "../../config/env.js";
import { getPaymentSigningSecret, getRazorpayClient, getWebhookSecret, hasRealRazorpayTestKeys } from "../../config/razorpay.js";
import { emitSeatUpdate } from "../../realtime/socket.js";
import { logAudit } from "../../utils/audit.js";
import { hmacSha256Hex, timingSafeEqualHex } from "../../utils/crypto.js";
import { sendBrandedEmail } from "../../utils/email.js";
import { AppError } from "../../utils/errors.js";
import { ensureTicketForBooking } from "../tickets/tickets.routes.js";

const SENSITIVE_KEY_PATTERN = /(card_number|pan|cvv|cvc|expiry|exp_month|exp_year|upi_pin|pin|password|secret|token)/i;

export function redactSensitiveFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactSensitiveFields);
  if (value && typeof value === "object") {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      clean[k] = SENSITIVE_KEY_PATTERN.test(k) ? "[REDACTED]" : redactSensitiveFields(v);
    }
    return clean;
  }
  return value;
}

export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string, secret = getPaymentSigningSecret()): boolean {
  if (!orderId || !paymentId || !signature) return false;
  return timingSafeEqualHex(hmacSha256Hex(`${orderId}|${paymentId}`, secret), signature);
}

export function verifyWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined, secret = getWebhookSecret()): boolean {
  if (!signatureHeader) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  return timingSafeEqualHex(expected, signatureHeader);
}

export function buildTestSignature(orderId: string, paymentId: string): string {
  return hmacSha256Hex(`${orderId}|${paymentId}`, getPaymentSigningSecret());
}

export async function createPaymentOrder(input: {
  bookingId?: number;
  splitInviteToken?: string;
  idempotencyKey: string;
  requesterUserId?: number;
}) {
  const existing = await query<Record<string, unknown>>(
    "SELECT id, razorpay_order_id, amount_paise, currency, status FROM payments WHERE idempotency_key = $1 LIMIT 1",
    [input.idempotencyKey],
  );
  if (existing.rows.length > 0) {
    return {
      orderId: String(existing.rows[0].razorpay_order_id),
      amountPaise: Number(existing.rows[0].amount_paise),
      currency: String(existing.rows[0].currency),
      keyId: hasRealRazorpayTestKeys() ? env.RAZORPAY_KEY_ID : "rzp_test_simulated",
      mode: hasRealRazorpayTestKeys() ? ("RAZORPAY_TEST" as const) : ("SIMULATED_TEST" as const),
      reusedIdempotent: true,
    };
  }

  let bookingId: number;
  let splitShareId: number | null = null;
  let amountPaise: number;
  let receiptLabel: string;

  if (input.splitInviteToken) {
    const sRes = await query<Record<string, unknown>>(
      `SELECT gs.id, gs.booking_id, gs.share_amount_paise, gs.status, b.booking_code
       FROM group_split_shares gs JOIN bookings b ON b.id = gs.booking_id
       WHERE gs.invite_token = $1 LIMIT 1`,
      [input.splitInviteToken],
    );
    if (sRes.rows.length === 0) throw new AppError(404, "SPLIT_NOT_FOUND", "Split invite not found.");
    if (sRes.rows[0].status === "PAID") throw new AppError(409, "ALREADY_PAID", "This share has already been paid.");
    splitShareId = Number(sRes.rows[0].id);
    bookingId = Number(sRes.rows[0].booking_id);
    amountPaise = Number(sRes.rows[0].share_amount_paise);
    receiptLabel = `${sRes.rows[0].booking_code}-S${splitShareId}`;
  } else {
    if (!input.bookingId) throw new AppError(400, "BOOKING_REQUIRED", "bookingId or splitInviteToken required.");
    const bRes = await query<Record<string, unknown>>(
      "SELECT id, booking_code, user_id, total_paise, status, booking_type FROM bookings WHERE id = $1 LIMIT 1",
      [input.bookingId],
    );
    if (bRes.rows.length === 0) throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found.");
    if (input.requesterUserId && Number(bRes.rows[0].user_id) !== input.requesterUserId) {
      throw new AppError(403, "FORBIDDEN", "Cannot pay for another customer's booking.");
    }
    if (bRes.rows[0].status === "CONFIRMED") throw new AppError(409, "ALREADY_CONFIRMED", "This booking is already confirmed.");
    if (bRes.rows[0].booking_type === "GROUP_SPLIT") throw new AppError(400, "USE_SPLIT_LINK", "Group split bookings must be paid via each member's invite link.");
    bookingId = Number(bRes.rows[0].id);
    amountPaise = Number(bRes.rows[0].total_paise);
    receiptLabel = String(bRes.rows[0].booking_code);
  }

  const rzp = getRazorpayClient();
  let orderId: string;
  let mode: "RAZORPAY_TEST" | "SIMULATED_TEST" = "SIMULATED_TEST";

  if (rzp) {
    const order = await rzp.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: receiptLabel.slice(0, 40),
      notes: { brand: "SeatVision by 3click", bookingId: String(bookingId) },
    });
    orderId = order.id;
    mode = "RAZORPAY_TEST";
  } else {
    orderId = `order_sim_${crypto.randomBytes(8).toString("hex")}`;
  }

  await query(
    `INSERT INTO payments (booking_id, split_share_id, idempotency_key, razorpay_order_id, amount_paise, currency, status)
     VALUES ($1, $2, $3, $4, $5, 'INR', 'CREATED')`,
    [bookingId, splitShareId, input.idempotencyKey, orderId, amountPaise],
  );

  return { orderId, amountPaise, currency: "INR", keyId: mode === "RAZORPAY_TEST" ? env.RAZORPAY_KEY_ID : "rzp_test_simulated", mode, reusedIdempotent: false };
}

async function recordSplitTransfer(
  db: DbClient,
  input: { paymentId: number; bookingId: number; ownerId: number; grossPaise: number; commissionPaise: number },
): Promise<void> {
  const ownerRes = await db.query<Record<string, unknown>>(
    "SELECT payout_mode, razorpay_account_id FROM owner_profiles WHERE id = $1 LIMIT 1",
    [input.ownerId],
  );
  const netOwnerPaise = Math.max(0, input.grossPaise - input.commissionPaise);
  const useRoute =
    env.RAZORPAY_ROUTE_ENABLED &&
    ownerRes.rows[0]?.payout_mode === "ROUTE" &&
    typeof ownerRes.rows[0]?.razorpay_account_id === "string" &&
    String(ownerRes.rows[0].razorpay_account_id).startsWith("acc_");

  const mode = useRoute ? "RAZORPAY_ROUTE" : "SIMULATED_SPLIT";
  const transferRef = `${useRoute ? "trf_route" : "trf_sim"}_${input.paymentId}_${crypto.randomBytes(3).toString("hex")}`;

  await db.query(
    `INSERT INTO payout_transfers (payment_id, owner_id, booking_id, mode, transfer_ref, gross_paise, commission_paise, net_owner_paise, status, settled_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'SETTLED', NOW())
     ON CONFLICT (transfer_ref) DO NOTHING`,
    [input.paymentId, input.ownerId, input.bookingId, mode, transferRef, input.grossPaise, input.commissionPaise, netOwnerPaise],
  );
}

export async function settleCapturedPayment(input: {
  orderId: string;
  paymentId: string;
  methodLabel: string;
  signatureVerified: boolean;
  safeMeta?: Record<string, unknown>;
}) {
  let seatBroadcast: { showId: number; seatIds: number[] } | null = null;
  let confirmNotify: { bookingId: number; bookingCode: string; userEmail: string } | null = null;
  let outcome: "CONFIRMED" | "PARTIAL_SPLIT" | "DUPLICATE_IGNORED" | "LATE_REFUND_QUEUED" = "CONFIRMED";

  await withTransaction(async (db) => {
    const payRes = await db.query<Record<string, unknown>>(
      "SELECT * FROM payments WHERE razorpay_order_id = $1 LIMIT 1 FOR UPDATE",
      [input.orderId],
    );
    if (payRes.rows.length === 0) throw new AppError(404, "ORDER_NOT_FOUND", "Payment order not found.");

    const payment = payRes.rows[0];
    if (payment.status === "CAPTURED" || payment.status === "LATE_CAPTURED") {
      outcome = "DUPLICATE_IGNORED";
      return;
    }

    const bRes = await db.query<Record<string, unknown>>("SELECT * FROM bookings WHERE id = $1 LIMIT 1 FOR UPDATE", [payment.booking_id]);
    const booking = bRes.rows[0];
    const bookingId = Number(booking.id);
    const showId = Number(booking.show_id);

    const shareGross = Number(payment.amount_paise);
    const shareCommission = Number(booking.total_paise) > 0 ? Math.round((shareGross * Number(booking.commission_paise)) / Number(booking.total_paise)) : 0;

    if (payment.split_share_id) {
      await db.query("UPDATE group_split_shares SET status = 'PAID', paid_at = NOW() WHERE id = $1", [payment.split_share_id]);
      const pending = await db.query<{ cnt: string }>("SELECT COUNT(*) AS cnt FROM group_split_shares WHERE booking_id = $1 AND status <> 'PAID'", [bookingId]);
      if (Number(pending.rows[0].cnt) > 0) {
        await db.query(
          `UPDATE payments SET razorpay_payment_id = $1, method_label = $2, status = 'CAPTURED', signature_verified = $3, safe_gateway_meta = $4::jsonb WHERE id = $5`,
          [input.paymentId, input.methodLabel, input.signatureVerified, JSON.stringify(redactSensitiveFields(input.safeMeta ?? {})), payment.id],
        );
        await recordSplitTransfer(db, { paymentId: Number(payment.id), bookingId, ownerId: Number(booking.owner_id), grossPaise: shareGross, commissionPaise: shareCommission });
        outcome = "PARTIAL_SPLIT";
        return;
      }
    }

    const bSeatRes = await db.query<{ seat_id: number }>("SELECT seat_id FROM booking_seats WHERE booking_id = $1", [bookingId]);
    const seatIds = bSeatRes.rows.map((s) => Number(s.seat_id));

    const invRes = await db.query<Record<string, unknown>>(
      "SELECT seat_id, status, booking_id, locked_by_user_id, lock_expires_at FROM show_seat_inventory WHERE show_id = $1 AND seat_id = ANY($2::bigint[]) FOR UPDATE",
      [showId, seatIds],
    );

    const canClaimAll = invRes.rows.every((r) => {
      const st = String(r.status);
      if (st === "AVAILABLE") return true;
      if (st === "LOCKED" && (Number(r.booking_id) === bookingId || Number(r.locked_by_user_id) === Number(booking.user_id))) return true;
      if (st === "LOCKED" && r.lock_expires_at && new Date(String(r.lock_expires_at)).getTime() < Date.now()) return true;
      return false;
    });

    if (!canClaimAll) {
      await db.query(
        `UPDATE payments SET razorpay_payment_id = $1, method_label = $2, status = 'LATE_CAPTURED', signature_verified = $3, safe_gateway_meta = $4::jsonb WHERE id = $5`,
        [input.paymentId, input.methodLabel, input.signatureVerified, JSON.stringify(redactSensitiveFields(input.safeMeta ?? {})), payment.id],
      );
      await db.query("UPDATE bookings SET status = 'REFUND_PENDING', cancellation_reason = 'Late payment after seat expiry; auto-refund queued.' WHERE id = $1", [bookingId]);
      await db.query(
        `INSERT INTO refunds (booking_id, payment_id, mode, amount_paise, reason, status)
         VALUES ($1, $2, $3, $4, 'Late payment captured after seats were re-booked', 'INITIATED')`,
        [bookingId, payment.id, hasRealRazorpayTestKeys() ? "RAZORPAY_TEST" : "SIMULATED_REFUND", shareGross],
      );
      await logAudit({ actorUserId: Number(booking.user_id), actorRole: "SYSTEM", action: "LATE_PAYMENT_AUTO_REFUND_QUEUED", entityType: "bookings", entityId: bookingId }, db);
      outcome = "LATE_REFUND_QUEUED";
      return;
    }

    await db.query(
      "UPDATE show_seat_inventory SET status = 'BOOKED', booking_id = $1, lock_token = NULL, lock_expires_at = NULL WHERE show_id = $2 AND seat_id = ANY($3::bigint[])",
      [bookingId, showId, seatIds],
    );
    await db.query(
      `UPDATE payments SET razorpay_payment_id = $1, method_label = $2, status = 'CAPTURED', signature_verified = $3, safe_gateway_meta = $4::jsonb WHERE id = $5`,
      [input.paymentId, input.methodLabel, input.signatureVerified, JSON.stringify(redactSensitiveFields(input.safeMeta ?? {})), payment.id],
    );
    await db.query("UPDATE bookings SET status = 'CONFIRMED', confirmed_at = NOW() WHERE id = $1", [bookingId]);
    await recordSplitTransfer(db, { paymentId: Number(payment.id), bookingId, ownerId: Number(booking.owner_id), grossPaise: shareGross, commissionPaise: shareCommission });
    await logAudit({ actorUserId: Number(booking.user_id), actorRole: "CUSTOMER", action: "BOOKING_CONFIRMED_PAID", entityType: "bookings", entityId: bookingId, metadata: { orderId: input.orderId, methodLabel: input.methodLabel } }, db);

    const uRes = await db.query<{ email: string }>("SELECT email FROM users WHERE id = $1 LIMIT 1", [booking.user_id]);
    seatBroadcast = { showId, seatIds };
    confirmNotify = { bookingId, bookingCode: String(booking.booking_code), userEmail: String(uRes.rows[0]?.email ?? "") };
    outcome = "CONFIRMED";
  });

  if (seatBroadcast) {
    const sb = seatBroadcast as { showId: number; seatIds: number[] };
    emitSeatUpdate({ showId: sb.showId, seatIds: sb.seatIds, status: "BOOKED", lockExpiresAt: null });
  }
  if (confirmNotify) {
    const cn = confirmNotify as { bookingId: number; bookingCode: string; userEmail: string };
    try {
      const tk = await ensureTicketForBooking(cn.bookingId);
      if (cn.userEmail) {
        await sendBrandedEmail({
          to: cn.userEmail,
          subject: `SeatVision by 3click — Confirmed E-Ticket (${cn.bookingCode})`,
          heading: "Your seats are confirmed!",
          bodyLines: [`Booking code: <strong>${cn.bookingCode}</strong>`, `Ticket code: <strong>${tk.ticketCode}</strong>`, "Show your signed QR e-ticket at the theatre entrance."],
          ctaLabel: "Open QR E-Ticket",
          ctaUrl: `${env.CLIENT_ORIGIN}/ticket/${cn.bookingCode}`,
        });
      }
    } catch (err) {
      console.warn("[SeatVision Ticket/Email]", (err as Error).message);
    }
  }
  return { outcome };
}

export async function recordFailedPayment(orderId: string, reason: string): Promise<void> {
  await query("UPDATE payments SET status = 'FAILED', failure_reason = $1 WHERE razorpay_order_id = $2 AND status = 'CREATED'", [reason.slice(0, 300), orderId]);
}

export async function processRazorpayWebhook(rawBody: Buffer, signatureHeader: string | undefined, eventIdHeader: string | undefined) {
  const valid = verifyWebhookSignature(rawBody, signatureHeader);
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(rawBody.toString("utf8")) as Record<string, unknown>;
  } catch {
    throw new AppError(400, "INVALID_JSON", "Invalid webhook JSON payload.");
  }

  const eventId = eventIdHeader || String(parsed.event_id ?? crypto.randomUUID());
  const eventType = String(parsed.event ?? "unknown");
  const redacted = redactSensitiveFields(parsed);

  const ins = await query<{ id: number }>(
    `INSERT INTO payment_webhook_events (event_id, event_type, signature_valid, processing_status, payload_redacted)
     VALUES ($1, $2, $3, 'RECEIVED', $4::jsonb)
     ON CONFLICT (event_id) DO NOTHING
     RETURNING id`,
    [eventId, eventType, valid, JSON.stringify(redacted)],
  );
  if (ins.rows.length === 0) return { status: "IGNORED_DUPLICATE", eventId };

  const rowId = Number(ins.rows[0].id);
  if (!valid) {
    await query("UPDATE payment_webhook_events SET processing_status = 'FAILED', error_message = 'Invalid signature' WHERE id = $1", [rowId]);
    throw new AppError(401, "INVALID_WEBHOOK_SIGNATURE", "Webhook signature verification failed.");
  }

  try {
    const payloadObj = parsed.payload as Record<string, { entity?: Record<string, unknown> }> | undefined;
    const entity = payloadObj?.payment?.entity;
    if (eventType === "payment.captured" && entity) {
      await settleCapturedPayment({
        orderId: String(entity.order_id ?? ""),
        paymentId: String(entity.id ?? ""),
        methodLabel: String(entity.method ?? "unknown"),
        signatureVerified: true,
        safeMeta: { bank: entity.bank ?? null, wallet: entity.wallet ?? null, vpaMask: entity.vpa ? "upi-masked" : null },
      });
    } else if (eventType === "payment.failed" && entity) {
      await recordFailedPayment(String(entity.order_id ?? ""), String(entity.error_description ?? "Payment failed at gateway"));
    }
    await query("UPDATE payment_webhook_events SET processing_status = 'PROCESSED', processed_at = NOW() WHERE id = $1", [rowId]);
    return { status: "PROCESSED", eventId, eventType };
  } catch (err) {
    await query("UPDATE payment_webhook_events SET processing_status = 'FAILED', error_message = $1 WHERE id = $2", [(err as Error).message.slice(0, 500), rowId]);
    throw err;
  }
}
