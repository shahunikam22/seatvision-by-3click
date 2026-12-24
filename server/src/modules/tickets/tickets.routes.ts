import crypto from "node:crypto";
import { Router } from "express";
import QRCode from "qrcode";
import { z } from "zod";
import { query } from "../../config/db.js";
import { env } from "../../config/env.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { hmacSha256Hex, timingSafeEqualHex } from "../../utils/crypto.js";
import { AppError } from "../../utils/errors.js";

export const ticketsRouter = Router();

export function signTicketPayload(data: { ticketCode: string; bookingCode: string; showId: number; seats: string[] }): string {
  const core = `${data.ticketCode}|${data.bookingCode}|${data.showId}|${data.seats.join(",")}`;
  const sig = hmacSha256Hex(core, env.QR_SIGNING_SECRET).slice(0, 32);
  return JSON.stringify({ ...data, brand: "SeatVision by 3click", sig });
}

export function verifyTicketSignature(rawPayload: string): { valid: boolean; parsed?: Record<string, unknown> } {
  try {
    const parsed = JSON.parse(rawPayload) as { ticketCode?: string; bookingCode?: string; showId?: number; seats?: string[]; sig?: string };
    if (!parsed.ticketCode || !parsed.bookingCode || !parsed.showId || !Array.isArray(parsed.seats) || !parsed.sig) return { valid: false };
    const core = `${parsed.ticketCode}|${parsed.bookingCode}|${parsed.showId}|${parsed.seats.join(",")}`;
    const expected = hmacSha256Hex(core, env.QR_SIGNING_SECRET).slice(0, 32);
    return { valid: timingSafeEqualHex(expected, parsed.sig), parsed: parsed as Record<string, unknown> };
  } catch {
    return { valid: false };
  }
}

export async function ensureTicketForBooking(bookingId: number): Promise<{ ticketCode: string; qrPayloadSigned: string; qrDataUrl: string }> {
  const existing = await query<Record<string, unknown>>("SELECT ticket_code, qr_payload_signed FROM tickets WHERE booking_id = $1 LIMIT 1", [bookingId]);
  if (existing.rows.length > 0) {
    const qrPayloadSigned = String(existing.rows[0].qr_payload_signed);
    const qrDataUrl = await QRCode.toDataURL(qrPayloadSigned, { margin: 2, width: 240, color: { dark: "#080808", light: "#f5f5f5" } });
    return { ticketCode: String(existing.rows[0].ticket_code), qrPayloadSigned, qrDataUrl };
  }

  const bRes = await query<Record<string, unknown>>("SELECT id, booking_code, show_id, status FROM bookings WHERE id = $1 LIMIT 1", [bookingId]);
  if (bRes.rows.length === 0 || bRes.rows[0].status !== "CONFIRMED") {
    throw new AppError(400, "BOOKING_NOT_CONFIRMED", "Tickets can only be issued for confirmed bookings.");
  }
  const seatRes = await query<{ seat_code: string }>(
    "SELECT st.seat_code FROM booking_seats bs JOIN seats st ON st.id = bs.seat_id WHERE bs.booking_id = $1 ORDER BY st.seat_code ASC",
    [bookingId],
  );
  const ticketCode = `TKT-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const qrPayloadSigned = signTicketPayload({
    ticketCode,
    bookingCode: String(bRes.rows[0].booking_code),
    showId: Number(bRes.rows[0].show_id),
    seats: seatRes.rows.map((s) => String(s.seat_code)),
  });

  await query(
    "INSERT INTO tickets (booking_id, ticket_code, qr_payload_signed, is_valid) VALUES ($1, $2, $3, TRUE) ON CONFLICT (booking_id) DO NOTHING",
    [bookingId, ticketCode, qrPayloadSigned],
  );
  const qrDataUrl = await QRCode.toDataURL(qrPayloadSigned, { margin: 2, width: 240, color: { dark: "#080808", light: "#f5f5f5" } });
  return { ticketCode, qrPayloadSigned, qrDataUrl };
}

ticketsRouter.get("/:bookingCode", async (req, res, next) => {
  try {
    const resRows = await query<Record<string, unknown>>(
      `SELECT b.id, b.booking_code, b.show_id, b.status, b.total_paise, b.confirmed_at, b.cancelled_at,
              m.title AS movie_title, m.language, m.certification, m.duration_min,
              t.name AS theatre_name, t.city, t.address, sc.name AS screen_name, sc.screen_format,
              s.start_time, u.full_name AS customer_name
       FROM bookings b
       JOIN shows s ON s.id = b.show_id JOIN movies m ON m.id = s.movie_id
       JOIN theatres t ON t.id = b.theatre_id JOIN screens sc ON sc.id = s.screen_id JOIN users u ON u.id = b.user_id
       WHERE b.booking_code = $1 LIMIT 1`,
      [req.params.bookingCode],
    );
    if (resRows.rows.length === 0) throw new AppError(404, "TICKET_NOT_FOUND", "Booking not found.");
    const b = resRows.rows[0];
    const seats = await query<Record<string, unknown>>("SELECT st.seat_code, st.category, st.is_wheelchair FROM booking_seats bs JOIN seats st ON st.id = bs.seat_id WHERE bs.booking_id = $1 ORDER BY st.seat_code", [b.id]);
    const food = await query<Record<string, unknown>>("SELECT fi.name, bf.quantity, bf.unit_price_paise FROM booking_food_items bf JOIN food_items fi ON fi.id = bf.food_item_id WHERE bf.booking_id = $1", [b.id]);

    const ticketData = b.status === "CONFIRMED" ? await ensureTicketForBooking(Number(b.id)) : null;

    res.json({
      brand: "SeatVision by 3click",
      ticket: {
        bookingId: Number(b.id), bookingCode: String(b.booking_code), showId: Number(b.show_id), status: String(b.status),
        totalPaise: Number(b.total_paise), confirmedAt: b.confirmed_at, cancelledAt: b.cancelled_at,
        movieTitle: String(b.movie_title), language: String(b.language), certification: String(b.certification), durationMin: Number(b.duration_min),
        theatreName: String(b.theatre_name), city: String(b.city), address: String(b.address),
        screenName: String(b.screen_name), screenFormat: String(b.screen_format), startTime: b.start_time, customerName: String(b.customer_name),
        seats: seats.rows.map((s) => ({ seatCode: String(s.seat_code), category: String(s.category), isWheelchair: Boolean(s.is_wheelchair) })),
        foodItems: food.rows.map((f) => ({ name: String(f.name), quantity: Number(f.quantity), unitPricePaise: Number(f.unit_price_paise) })),
        ...(ticketData ?? {}),
      },
    });
  } catch (err) {
    next(err);
  }
});

ticketsRouter.post("/verify", requireAuth, requireRole("OWNER", "ADMIN"), validate(z.object({ qrPayload: z.string().min(10) })), async (req, res, next) => {
  try {
    const check = verifyTicketSignature(req.body.qrPayload);
    if (!check.valid || !check.parsed) throw new AppError(400, "INVALID_QR", "QR signature is invalid or tampered.");
    const ticketCode = String(check.parsed.ticketCode);
    const tkRes = await query<Record<string, unknown>>(
      "SELECT tk.id, tk.is_valid, tk.scanned_at, b.owner_id, b.status FROM tickets tk JOIN bookings b ON b.id = tk.booking_id WHERE tk.ticket_code = $1 LIMIT 1",
      [ticketCode],
    );
    if (tkRes.rows.length === 0) throw new AppError(404, "TICKET_NOT_FOUND", "Ticket record not found.");
    const t = tkRes.rows[0];
    if (req.user!.role === "OWNER" && Number(t.owner_id) !== req.user!.ownerId) throw new AppError(403, "FORBIDDEN_TENANT", "Ticket belongs to another theatre owner.");
    if (!Boolean(t.is_valid) || t.status !== "CONFIRMED") throw new AppError(409, "TICKET_CANCELLED", "This ticket is no longer valid.");
    const alreadyScanned = t.scanned_at !== null;
    if (!alreadyScanned) await query("UPDATE tickets SET scanned_at = NOW() WHERE id = $1", [t.id]);
    res.json({ valid: true, alreadyScanned, ticketCode, message: alreadyScanned ? "Warning: This QR ticket was already scanned earlier." : "Valid SeatVision by 3click ticket — entry approved." });
  } catch (err) {
    next(err);
  }
});
