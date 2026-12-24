import { Router } from "express";
import { z } from "zod";
import { query } from "../../config/db.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/errors.js";
import { lockShowSeats, releaseShowSeatLock } from "./seatLock.service.js";
import { recommendBestSeats, type RecommendableSeat } from "./seatRecommender.js";

export const seatsRouter = Router();

const recommendSchema = z.object({
  partySize: z.number().int().min(1).max(10),
  maxPricePaisePerSeat: z.number().int().min(1000).optional(),
  zone: z.enum(["ANY", "FRONT", "CENTER", "BACK"]).default("ANY"),
  requireWheelchair: z.boolean().default(false),
  requireCompanion: z.boolean().default(false),
  requireAisle: z.boolean().default(false),
  requireLowClimb: z.boolean().default(false),
});

async function fetchShowSeats(showId: number): Promise<RecommendableSeat[]> {
  const res = await query<Record<string, unknown>>(
    `SELECT st.id, st.row_label, st.seat_number, st.seat_code, st.category,
            st.pos_x, st.pos_y, st.pos_z, st.rot_y,
            st.is_wheelchair, st.is_companion, st.is_aisle, st.is_low_climb,
            st.view_score, st.sightline_score, st.acoustic_score, st.distance_score,
            i.status, i.lock_expires_at, i.effective_price_paise
     FROM show_seat_inventory i
     JOIN seats st ON st.id = i.seat_id
     WHERE i.show_id = $1 AND st.is_active = TRUE
     ORDER BY st.row_label ASC, st.seat_number ASC`,
    [showId],
  );

  const now = Date.now();
  return res.rows.map((r) => {
    const rawStatus = String(r.status) as RecommendableSeat["status"];
    const lockExpired =
      rawStatus === "LOCKED" &&
      r.lock_expires_at !== null &&
      new Date(String(r.lock_expires_at)).getTime() < now;
    return {
      id: Number(r.id),
      rowLabel: String(r.row_label),
      seatNumber: Number(r.seat_number),
      seatCode: String(r.seat_code),
      category: String(r.category) as RecommendableSeat["category"],
      status: lockExpired ? "AVAILABLE" : rawStatus,
      effectivePricePaise: Number(r.effective_price_paise),
      posX: Number(r.pos_x),
      posY: Number(r.pos_y),
      posZ: Number(r.pos_z),
      isWheelchair: Boolean(r.is_wheelchair),
      isCompanion: Boolean(r.is_companion),
      isAisle: Boolean(r.is_aisle),
      isLowClimb: Boolean(r.is_low_climb),
      viewScore: Number(r.view_score),
      sightlineScore: Number(r.sightline_score),
      acousticScore: Number(r.acoustic_score),
      distanceScore: Number(r.distance_score),
    };
  });
}

seatsRouter.get("/shows/:showId/seats", async (req, res, next) => {
  try {
    const showId = Number(req.params.showId);
    if (!Number.isInteger(showId) || showId <= 0) throw new AppError(400, "INVALID_ID", "Invalid show ID.");

    const showRes = await query<Record<string, unknown>>(
      `SELECT s.id, s.start_time, s.base_price_paise,
              m.title AS movie_title, m.language, m.duration_min, m.accent_color,
              t.id AS theatre_id, t.name AS theatre_name, t.city,
              sc.name AS screen_name, sc.screen_format, sc.layout_config
       FROM shows s
       JOIN movies m ON m.id = s.movie_id
       JOIN theatres t ON t.id = s.theatre_id
       JOIN screens sc ON sc.id = s.screen_id
       WHERE s.id = $1 AND t.approval_status = 'APPROVED' AND t.is_active = TRUE
       LIMIT 1`,
      [showId],
    );
    if (showRes.rows.length === 0) throw new AppError(404, "SHOW_NOT_FOUND", "Show not found.");

    const rawRes = await query<Record<string, unknown>>(
      `SELECT st.id, st.row_label, st.seat_number, st.seat_code, st.category,
              st.pos_x, st.pos_y, st.pos_z, st.rot_y,
              st.is_wheelchair, st.is_companion, st.is_aisle, st.is_low_climb,
              st.view_score, st.sightline_score, st.acoustic_score, st.distance_score,
              i.status, i.lock_expires_at, i.effective_price_paise
       FROM show_seat_inventory i
       JOIN seats st ON st.id = i.seat_id
       WHERE i.show_id = $1 AND st.is_active = TRUE
       ORDER BY st.row_label ASC, st.seat_number ASC`,
      [showId],
    );

    const now = Date.now();
    const seats = rawRes.rows.map((r) => {
      const rawStatus = String(r.status);
      const expired =
        rawStatus === "LOCKED" &&
        r.lock_expires_at !== null &&
        new Date(String(r.lock_expires_at)).getTime() < now;
      return {
        id: Number(r.id),
        rowLabel: String(r.row_label),
        seatNumber: Number(r.seat_number),
        seatCode: String(r.seat_code),
        category: String(r.category),
        status: expired ? "AVAILABLE" : rawStatus,
        lockExpiresAt: !expired && r.lock_expires_at ? r.lock_expires_at : null,
        effectivePricePaise: Number(r.effective_price_paise),
        posX: Number(r.pos_x),
        posY: Number(r.pos_y),
        posZ: Number(r.pos_z),
        rotY: Number(r.rot_y),
        isWheelchair: Boolean(r.is_wheelchair),
        isCompanion: Boolean(r.is_companion),
        isAisle: Boolean(r.is_aisle),
        isLowClimb: Boolean(r.is_low_climb),
        viewScore: Number(r.view_score),
        sightlineScore: Number(r.sightline_score),
        acousticScore: Number(r.acoustic_score),
        distanceScore: Number(r.distance_score),
      };
    });

    const sh = showRes.rows[0];
    res.json({
      show: {
        id: Number(sh.id),
        startTime: sh.start_time,
        basePricePaise: Number(sh.base_price_paise),
        movieTitle: String(sh.movie_title),
        language: String(sh.language),
        durationMin: Number(sh.duration_min),
        accentColor: String(sh.accent_color || "#e0231c"),
        theatreId: Number(sh.theatre_id),
        theatreName: String(sh.theatre_name),
        city: String(sh.city),
        screenName: String(sh.screen_name),
        screenFormat: String(sh.screen_format),
        layoutConfig: sh.layout_config,
      },
      seats,
    });
  } catch (err) {
    next(err);
  }
});

seatsRouter.post("/shows/:showId/recommend", validate(recommendSchema), async (req, res, next) => {
  try {
    const showId = Number(req.params.showId);
    if (!Number.isInteger(showId) || showId <= 0) throw new AppError(400, "INVALID_ID", "Invalid show ID.");
    const seats = await fetchShowSeats(showId);
    if (seats.length === 0) throw new AppError(404, "SHOW_NOT_FOUND", "No seat inventory found for this show.");
    res.json({ recommendations: recommendBestSeats(seats, req.body) });
  } catch (err) {
    next(err);
  }
});

const lockSeatsSchema = z.object({
  seatIds: z.array(z.number().int().positive()).min(1).max(10),
});

seatsRouter.post("/shows/:showId/locks", requireAuth, requireRole("CUSTOMER"), validate(lockSeatsSchema), async (req, res, next) => {
  try {
    const showId = Number(req.params.showId);
    if (!Number.isInteger(showId) || showId <= 0) throw new AppError(400, "INVALID_ID", "Invalid show ID.");
    res.status(201).json({ lock: await lockShowSeats(showId, req.user!.id, req.body.seatIds) });
  } catch (err) {
    next(err);
  }
});

seatsRouter.delete("/shows/:showId/locks/:lockToken", requireAuth, requireRole("CUSTOMER"), async (req, res, next) => {
  try {
    const showId = Number(req.params.showId);
    const lockToken = req.params.lockToken;
    if (!Number.isInteger(showId) || showId <= 0 || !lockToken) throw new AppError(400, "INVALID_REQUEST", "Invalid show or lock token.");
    const releasedSeatIds = await releaseShowSeatLock(showId, lockToken, req.user!.id);
    res.json({ ok: true, releasedSeatIds });
  } catch (err) {
    next(err);
  }
});
