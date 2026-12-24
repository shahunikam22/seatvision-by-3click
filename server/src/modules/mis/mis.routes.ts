import { Router } from "express";
import { z } from "zod";
import { query } from "../../config/db.js";
import { requireAuth, requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { logAudit } from "../../utils/audit.js";
import { AppError } from "../../utils/errors.js";
import { forecastShowDemand, suggestDynamicPrice } from "./forecast.service.js";

export const misRouter = Router();
misRouter.use(requireAuth, requireRole("OWNER", "ADMIN"));

misRouter.get("/reports/summary", async (req, res, next) => {
  try {
    const isAdmin = req.user!.role === "ADMIN";
    const params = isAdmin ? [] : [req.user!.ownerId];

    const kpiRes = await query<Record<string, unknown>>(
      `SELECT
         COUNT(CASE WHEN b.status = 'CONFIRMED' THEN 1 END) AS confirmed_bookings,
         COUNT(CASE WHEN b.status IN ('CANCELLED', 'REFUNDED') THEN 1 END) AS cancelled_bookings,
         COALESCE(SUM(CASE WHEN b.status = 'CONFIRMED' THEN b.total_paise ELSE 0 END), 0) AS gross_revenue_paise,
         COALESCE(SUM(CASE WHEN b.status = 'CONFIRMED' THEN b.food_subtotal_paise ELSE 0 END), 0) AS food_revenue_paise,
         COALESCE(SUM(CASE WHEN b.status = 'CONFIRMED' THEN b.commission_paise ELSE 0 END), 0) AS commission_paise,
         COALESCE(SUM(CASE WHEN b.status = 'CONFIRMED' THEN b.owner_share_paise ELSE 0 END), 0) AS owner_share_paise
       FROM bookings b ${isAdmin ? "" : "WHERE b.owner_id = $1"}`,
      params,
    );
    const kpi = kpiRes.rows[0];

    const occRes = await query<Record<string, unknown>>(
      `SELECT
         COALESCE(SUM(CASE WHEN i.status = 'BOOKED' THEN 1 ELSE 0 END), 0) AS booked_seats,
         COUNT(i.id) AS total_inventory_seats
       FROM show_seat_inventory i JOIN shows s ON s.id = i.show_id JOIN theatres t ON t.id = s.theatre_id
       ${isAdmin ? "" : "WHERE t.owner_id = $1"}`,
      params,
    );
    const bookedSeats = Number(occRes.rows[0]?.booked_seats ?? 0);
    const totalSeats = Math.max(1, Number(occRes.rows[0]?.total_inventory_seats ?? 0));

    const byTheatre = await query(
      `SELECT t.id, t.name, t.city,
              COUNT(CASE WHEN b.status = 'CONFIRMED' THEN 1 END) AS bookings,
              COALESCE(SUM(CASE WHEN b.status = 'CONFIRMED' THEN b.total_paise ELSE 0 END), 0) AS revenue_paise
       FROM theatres t LEFT JOIN bookings b ON b.theatre_id = t.id
       ${isAdmin ? "" : "WHERE t.owner_id = $1"}
       GROUP BY t.id, t.name, t.city ORDER BY revenue_paise DESC`,
      params,
    );
    const transfers = await query(
      `SELECT id, mode, transfer_ref, gross_paise, commission_paise, net_owner_paise, status, settled_at
       FROM payout_transfers ${isAdmin ? "" : "WHERE owner_id = $1"} ORDER BY created_at DESC LIMIT 20`,
      params,
    );

    res.json({
      summary: {
        confirmedBookings: Number(kpi.confirmed_bookings),
        cancelledBookings: Number(kpi.cancelled_bookings),
        grossRevenuePaise: Number(kpi.gross_revenue_paise),
        foodRevenuePaise: Number(kpi.food_revenue_paise),
        commissionPaise: Number(kpi.commission_paise),
        ownerSharePaise: Number(kpi.owner_share_paise),
        bookedSeats,
        totalSeats,
        occupancyPct: Math.round((bookedSeats / totalSeats) * 1000) / 10,
      },
      byTheatre: byTheatre.rows,
      recentTransfers: transfers.rows,
    });
  } catch (err) {
    next(err);
  }
});

misRouter.get("/reports/heatmap/:showId", async (req, res, next) => {
  try {
    const showId = Number(req.params.showId);
    const showCheck = await query<Record<string, unknown>>(
      `SELECT s.id, t.owner_id, m.title AS movie_title, sc.name AS screen_name
       FROM shows s JOIN theatres t ON t.id = s.theatre_id
       JOIN movies m ON m.id = s.movie_id JOIN screens sc ON sc.id = s.screen_id
       WHERE s.id = $1 LIMIT 1`,
      [showId],
    );
    if (showCheck.rows.length === 0) throw new AppError(404, "SHOW_NOT_FOUND", "Show not found.");
    if (req.user!.role === "OWNER" && Number(showCheck.rows[0].owner_id) !== req.user!.ownerId) {
      throw new AppError(403, "FORBIDDEN_TENANT", "Cannot view another owner's heatmap.");
    }
    const seats = await query<Record<string, unknown>>(
      `SELECT st.row_label, st.seat_number, st.seat_code, st.category, st.view_score, i.status, i.effective_price_paise
       FROM show_seat_inventory i JOIN seats st ON st.id = i.seat_id
       WHERE i.show_id = $1 ORDER BY st.row_label, st.seat_number`,
      [showId],
    );
    res.json({
      show: showCheck.rows[0],
      heatmap: seats.rows.map((s) => ({
        rowLabel: String(s.row_label), seatNumber: Number(s.seat_number), seatCode: String(s.seat_code),
        category: String(s.category), viewScore: Number(s.view_score), status: String(s.status),
        heatValue: s.status === "BOOKED" ? 1.0 : s.status === "LOCKED" ? 0.65 : Number(s.view_score) / 20,
        revenuePaise: s.status === "BOOKED" ? Number(s.effective_price_paise) : 0,
      })),
    });
  } catch (err) {
    next(err);
  }
});

misRouter.get("/forecasts", async (req, res, next) => {
  try {
    const isAdmin = req.user!.role === "ADMIN";
    const shows = await query<Record<string, unknown>>(
      `SELECT s.id, s.start_time, s.base_price_paise, m.title AS movie_title, m.genre,
              t.name AS theatre_name, t.owner_id, sc.name AS screen_name, sc.screen_format, sc.total_seats,
              (SELECT COUNT(*) FROM show_seat_inventory i WHERE i.show_id = s.id AND i.status = 'BOOKED') AS booked_seats
       FROM shows s JOIN theatres t ON t.id = s.theatre_id JOIN screens sc ON sc.id = s.screen_id JOIN movies m ON m.id = s.movie_id
       WHERE s.status = 'SCHEDULED' ${isAdmin ? "" : "AND t.owner_id = $1"} ORDER BY s.start_time ASC`,
      isAdmin ? [] : [req.user!.ownerId],
    );
    res.json({
      forecasts: shows.rows.map((s) => ({
        showId: Number(s.id), movieTitle: String(s.movie_title), theatreName: String(s.theatre_name),
        screenName: String(s.screen_name), startTime: s.start_time, basePricePaise: Number(s.base_price_paise),
        bookedSeats: Number(s.booked_seats), totalSeats: Number(s.total_seats),
        ...forecastShowDemand({
          totalSeats: Number(s.total_seats), bookedSeats: Number(s.booked_seats), basePricePaise: Number(s.base_price_paise),
          showStartTime: new Date(String(s.start_time)), genre: String(s.genre), screenFormat: String(s.screen_format),
        }),
      })),
    });
  } catch (err) {
    next(err);
  }
});

misRouter.post("/forecasts/run", async (req, res, next) => {
  try {
    const isAdmin = req.user!.role === "ADMIN";
    const shows = await query<Record<string, unknown>>(
      `SELECT s.id, s.start_time, s.base_price_paise, m.genre, t.owner_id, sc.screen_format, sc.total_seats,
              (SELECT COUNT(*) FROM show_seat_inventory i WHERE i.show_id = s.id AND i.status = 'BOOKED') AS booked_seats
       FROM shows s JOIN theatres t ON t.id = s.theatre_id JOIN screens sc ON sc.id = s.screen_id JOIN movies m ON m.id = s.movie_id
       WHERE s.status = 'SCHEDULED' ${isAdmin ? "" : "AND t.owner_id = $1"}`,
      isAdmin ? [] : [req.user!.ownerId],
    );
    let generatedSuggestions = 0;
    for (const s of shows.rows) {
      const forecast = forecastShowDemand({
        totalSeats: Number(s.total_seats), bookedSeats: Number(s.booked_seats), basePricePaise: Number(s.base_price_paise),
        showStartTime: new Date(String(s.start_time)), genre: String(s.genre), screenFormat: String(s.screen_format),
      });
      await query(
        `INSERT INTO demand_forecasts (show_id, predicted_occupancy_pct, predicted_revenue_paise, confidence_score, demand_band, factor_breakdown)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
        [s.id, forecast.predictedOccupancyPct, forecast.predictedRevenuePaise, forecast.confidenceScore, forecast.demandBand, JSON.stringify(forecast.factorBreakdown)],
      );
      const suggestion = suggestDynamicPrice(Number(s.base_price_paise), forecast);
      if (suggestion.shouldSuggest) {
        const dup = await query("SELECT id FROM price_suggestions WHERE show_id = $1 AND status = 'PENDING' LIMIT 1", [s.id]);
        if (dup.rows.length === 0) {
          await query(
            `INSERT INTO price_suggestions (show_id, owner_id, current_base_price_paise, suggested_base_price_paise, change_pct, rationale, status)
             VALUES ($1, $2, $3, $4, $5, $6, 'PENDING')`,
            [s.id, s.owner_id, s.base_price_paise, suggestion.suggestedBasePricePaise, suggestion.changePct, suggestion.rationale],
          );
          generatedSuggestions++;
        }
      }
    }
    res.json({ ok: true, showsAnalyzed: shows.rows.length, generatedSuggestions });
  } catch (err) {
    next(err);
  }
});

misRouter.get("/price-suggestions", async (req, res, next) => {
  try {
    const isAdmin = req.user!.role === "ADMIN";
    const result = await query(
      `SELECT ps.*, m.title AS movie_title, t.name AS theatre_name, s.start_time
       FROM price_suggestions ps JOIN shows s ON s.id = ps.show_id JOIN movies m ON m.id = s.movie_id JOIN theatres t ON t.id = s.theatre_id
       ${isAdmin ? "" : "WHERE ps.owner_id = $1"}
       ORDER BY CASE ps.status WHEN 'PENDING' THEN 1 WHEN 'APPROVED' THEN 2 ELSE 3 END, ps.created_at DESC`,
      isAdmin ? [] : [req.user!.ownerId],
    );
    res.json({ suggestions: result.rows });
  } catch (err) {
    next(err);
  }
});

misRouter.post("/price-suggestions/:id/decision", validate(z.object({ decision: z.enum(["APPROVED", "REJECTED"]) })), async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const { decision } = req.body;
    const psRes = await query<Record<string, unknown>>("SELECT * FROM price_suggestions WHERE id = $1 LIMIT 1", [id]);
    if (psRes.rows.length === 0) throw new AppError(404, "SUGGESTION_NOT_FOUND", "Suggestion not found.");
    const ps = psRes.rows[0];
    if (req.user!.role === "OWNER" && Number(ps.owner_id) !== req.user!.ownerId) throw new AppError(403, "FORBIDDEN_TENANT", "You can only approve pricing for your own theatres.");
    if (ps.status !== "PENDING") throw new AppError(409, "ALREADY_REVIEWED", "This price suggestion was already reviewed.");

    await query("UPDATE price_suggestions SET status = $1, reviewed_by = $2, reviewed_at = NOW() WHERE id = $3", [decision, req.user!.id, id]);
    if (decision === "APPROVED") {
      const newBase = Number(ps.suggested_base_price_paise);
      await query("UPDATE shows SET base_price_paise = $1 WHERE id = $2", [newBase, ps.show_id]);
      await query(
        `UPDATE show_seat_inventory i
         SET effective_price_paise = ROUND(($1 * st.price_multiplier) / 100.0) * 100
         FROM seats st
         WHERE st.id = i.seat_id AND i.show_id = $2 AND i.status = 'AVAILABLE'`,
        [newBase, ps.show_id],
      );
    }
    await logAudit({ actorUserId: req.user!.id, actorRole: req.user!.role, action: `PRICE_SUGGESTION_${decision}`, entityType: "price_suggestions", entityId: id, metadata: { showId: ps.show_id, suggestedBasePaise: ps.suggested_base_price_paise } });
    res.json({ ok: true, id, status: decision });
  } catch (err) {
    next(err);
  }
});

misRouter.get("/reports/export", async (req, res, next) => {
  try {
    const isAdmin = req.user!.role === "ADMIN";
    const result = await query<Record<string, unknown>>(
      `SELECT b.booking_code, b.status, b.total_paise, b.commission_paise, b.owner_share_paise,
              m.title AS movie_title, t.name AS theatre_name, t.city, b.created_at
       FROM bookings b JOIN shows s ON s.id = b.show_id JOIN movies m ON m.id = s.movie_id JOIN theatres t ON t.id = b.theatre_id
       ${isAdmin ? "" : "WHERE b.owner_id = $1"} ORDER BY b.created_at DESC LIMIT 500`,
      isAdmin ? [] : [req.user!.ownerId],
    );
    const header = "BookingCode,Status,TotalINR,CommissionINR,OwnerShareINR,Movie,Theatre,City,CreatedAt";
    const lines = result.rows.map((r) => [
      r.booking_code, r.status, (Number(r.total_paise) / 100).toFixed(2), (Number(r.commission_paise) / 100).toFixed(2),
      (Number(r.owner_share_paise) / 100).toFixed(2), `"${String(r.movie_title).replaceAll('"', '""')}"`,
      `"${String(r.theatre_name).replaceAll('"', '""')}"`, r.city, new Date(String(r.created_at)).toISOString(),
    ].join(","));
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="seatvision-3click-mis-report.csv"');
    res.send([header, ...lines].join("\n"));
  } catch (err) {
    next(err);
  }
});
