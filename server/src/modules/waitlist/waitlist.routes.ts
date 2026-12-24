import { Router } from "express";
import { z } from "zod";
import { query } from "../../config/db.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/errors.js";

export const waitlistRouter = Router();
waitlistRouter.use(requireAuth, requireRole("CUSTOMER"));

const joinWaitlistSchema = z.object({
  showId: z.number().int().positive(),
  seatCount: z.number().int().min(1).max(6).default(1),
  preferredCategory: z.enum(["ANY", "STANDARD", "PRIME", "RECLINER", "VIP"]).default("ANY"),
  requireWheelchair: z.boolean().default(false),
});

waitlistRouter.post("/", validate(joinWaitlistSchema), async (req, res, next) => {
  try {
    const { showId, seatCount, preferredCategory, requireWheelchair } = req.body;
    const showRes = await query("SELECT id FROM shows WHERE id = $1 AND status = 'SCHEDULED' LIMIT 1", [showId]);
    if (showRes.rows.length === 0) throw new AppError(404, "SHOW_NOT_FOUND", "Show not found or no longer active.");

    const dup = await query(
      `SELECT id FROM waitlist_entries
       WHERE show_id = $1 AND user_id = $2 AND status IN ('WAITING', 'OFFERED') LIMIT 1`,
      [showId, req.user!.id],
    );
    if (dup.rows.length > 0) throw new AppError(409, "ALREADY_WAITLISTED", "You are already on the waitlist for this show.");

    const ins = await query<{ id: number }>(
      `INSERT INTO waitlist_entries (show_id, user_id, seat_count, preferred_category, require_wheelchair, status)
       VALUES ($1, $2, $3, $4, $5, 'WAITING') RETURNING id`,
      [showId, req.user!.id, seatCount, preferredCategory, requireWheelchair],
    );

    res.status(201).json({
      id: Number(ins.rows[0].id),
      status: "WAITING",
      message: "Added to the FIFO waitlist. You will be notified as soon as matching seats open.",
    });
  } catch (err) {
    next(err);
  }
});

waitlistRouter.get("/mine", async (req, res, next) => {
  try {
    const result = await query<Record<string, unknown>>(
      `SELECT w.id, w.show_id, w.seat_count, w.preferred_category, w.require_wheelchair,
              w.status, w.offered_until, w.created_at,
              m.title AS movie_title, t.name AS theatre_name, t.city, s.start_time
       FROM waitlist_entries w
       JOIN shows s ON s.id = w.show_id
       JOIN movies m ON m.id = s.movie_id
       JOIN theatres t ON t.id = s.theatre_id
       WHERE w.user_id = $1
       ORDER BY w.created_at DESC`,
      [req.user!.id],
    );

    res.json({
      entries: result.rows.map((r) => ({
        id: Number(r.id),
        showId: Number(r.show_id),
        seatCount: Number(r.seat_count),
        preferredCategory: String(r.preferred_category),
        requireWheelchair: Boolean(r.require_wheelchair),
        status: String(r.status),
        offeredUntil: r.offered_until,
        createdAt: r.created_at,
        movieTitle: String(r.movie_title),
        theatreName: String(r.theatre_name),
        city: String(r.city),
        startTime: r.start_time,
      })),
    });
  } catch (err) {
    next(err);
  }
});

waitlistRouter.delete("/:id", async (req, res, next) => {
  try {
    const entryId = Number(req.params.id);
    if (!Number.isInteger(entryId) || entryId <= 0) throw new AppError(400, "INVALID_ID", "Invalid waitlist entry ID.");
    const upd = await query(
      `UPDATE waitlist_entries
       SET status = 'CANCELLED'
       WHERE id = $1 AND user_id = $2 AND status IN ('WAITING', 'OFFERED')`,
      [entryId, req.user!.id],
    );
    if (upd.rowCount === 0) throw new AppError(404, "WAITLIST_NOT_FOUND", "Waitlist entry not found.");
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
