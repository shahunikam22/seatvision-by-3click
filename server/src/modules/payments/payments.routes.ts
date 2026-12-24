import crypto from "node:crypto";
import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { query } from "../../config/db.js";
import { hasRealRazorpayTestKeys } from "../../config/razorpay.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/errors.js";
import { buildTestSignature, createPaymentOrder, processRazorpayWebhook, recordFailedPayment, settleCapturedPayment, verifyPaymentSignature } from "./payment.service.js";

export const paymentsRouter = Router();

const createOrderSchema = z.object({ bookingId: z.number().int().positive().optional(), splitInviteToken: z.string().min(10).max(80).optional(), idempotencyKey: z.string().min(8).max(80) });
const verifySchema = z.object({ orderId: z.string().min(4).max(80), paymentId: z.string().min(4).max(80), signature: z.string().min(16).max(200), methodLabel: z.enum(["card", "upi_id", "upi_qr", "netbanking", "wallet", "upi", "unknown"]).default("upi") });
const simFailSchema = z.object({ orderId: z.string().min(4).max(80), reason: z.string().max(240).default("Simulated TEST failure by user") });

export async function razorpayWebhookHandler(req: Request, res: Response, next: (err?: unknown) => void) {
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));
    const result = await processRazorpayWebhook(rawBody, req.header("x-razorpay-signature"), req.header("x-razorpay-event-id"));
    res.json({ ok: true, ...result });
  } catch (err) {
    next(err);
  }
}

paymentsRouter.post("/orders", validate(createOrderSchema), async (req, res, next) => {
  try {
    const order = await createPaymentOrder({ bookingId: req.body.bookingId, splitInviteToken: req.body.splitInviteToken, idempotencyKey: req.body.idempotencyKey });
    res.status(201).json({ brand: "SeatVision by 3click", order });
  } catch (err) {
    next(err);
  }
});

paymentsRouter.post("/verify", validate(verifySchema), async (req, res, next) => {
  try {
    const { orderId, paymentId, signature, methodLabel } = req.body;
    if (!verifyPaymentSignature(orderId, paymentId, signature)) {
      await recordFailedPayment(orderId, "Signature mismatch during verification");
      throw new AppError(400, "INVALID_SIGNATURE", "Payment signature verification failed.");
    }
    res.json({ ok: true, ...(await settleCapturedPayment({ orderId, paymentId, methodLabel, signatureVerified: true })) });
  } catch (err) {
    next(err);
  }
});

paymentsRouter.post("/simulate-test-capture", async (req, res, next) => {
  try {
    if (hasRealRazorpayTestKeys()) throw new AppError(403, "SIMULATION_DISABLED", "Real Razorpay TEST keys are active; use Standard Checkout.");
    const orderId = String(req.body?.orderId ?? "");
    const methodLabel = String(req.body?.methodLabel ?? "upi_qr");
    if (!orderId.startsWith("order_sim_")) throw new AppError(400, "INVALID_SIM_ORDER", "Only simulated TEST orders can use this endpoint.");
    const paymentId = `pay_sim_${crypto.randomBytes(6).toString("hex")}`;
    const signature = buildTestSignature(orderId, paymentId);
    const result = await settleCapturedPayment({ orderId, paymentId, methodLabel, signatureVerified: verifyPaymentSignature(orderId, paymentId, signature), safeMeta: { simulatedTestMode: true } });
    res.json({ ok: true, paymentId, ...result });
  } catch (err) {
    next(err);
  }
});

paymentsRouter.post("/simulate-failure", validate(simFailSchema), async (req, res, next) => {
  try {
    await recordFailedPayment(req.body.orderId, req.body.reason);
    res.json({ ok: true, status: "FAILED" });
  } catch (err) {
    next(err);
  }
});

paymentsRouter.get("/:bookingId/status", requireAuth, async (req, res, next) => {
  try {
    const bookingId = Number(req.params.bookingId);
    const bRes = await query<Record<string, unknown>>(
      "SELECT id, user_id, owner_id, booking_code, status, total_paise, commission_paise, owner_share_paise FROM bookings WHERE id = $1 LIMIT 1",
      [bookingId],
    );
    if (bRes.rows.length === 0) throw new AppError(404, "BOOKING_NOT_FOUND", "Booking not found.");
    const b = bRes.rows[0];
    const allowed = req.user!.role === "ADMIN" || Number(b.user_id) === req.user!.id || (req.user!.role === "OWNER" && Number(b.owner_id) === req.user!.ownerId);
    if (!allowed) throw new AppError(403, "FORBIDDEN", "Not allowed to view this payment status.");

    const payments = await query("SELECT razorpay_order_id, razorpay_payment_id, method_label, amount_paise, status, signature_verified, failure_reason, created_at FROM payments WHERE booking_id = $1 ORDER BY created_at DESC", [bookingId]);
    const transfers = await query("SELECT mode, transfer_ref, gross_paise, commission_paise, net_owner_paise, status, settled_at FROM payout_transfers WHERE booking_id = $1", [bookingId]);
    const refunds = await query("SELECT mode, amount_paise, reason, status, created_at FROM refunds WHERE booking_id = $1", [bookingId]);

    res.json({
      booking: { id: Number(b.id), bookingCode: String(b.booking_code), status: String(b.status), totalPaise: Number(b.total_paise), commissionPaise: Number(b.commission_paise), ownerSharePaise: Number(b.owner_share_paise) },
      payments: payments.rows,
      transfers: transfers.rows,
      refunds: refunds.rows,
    });
  } catch (err) {
    next(err);
  }
});
