import { Router } from "express";
import { buildBulkInsertValues, query, withTransaction } from "../../config/db.js";
import { assertOwnerScope, requireAuth, requireRole } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { logAudit } from "../../utils/audit.js";
import { AppError } from "../../utils/errors.js";
import { buildStandardAuditoriumLayout, generateSeatsAndScores, type ScreenLayoutSpec } from "../../utils/seatGeometry.js";
import { uniqueSlug } from "../../utils/slug.js";
import {
  createFoodItemSchema,
  createMovieSchema,
  createScreenSchema,
  createShowSchema,
  createTheatreSchema,
  paymentAccountSchema,
  screenLayoutSchema,
} from "./owner.schemas.js";

export const ownerRouter = Router();
ownerRouter.use(requireAuth, requireRole("OWNER"));

ownerRouter.get("/profile", async (req, res, next) => {
  try {
    const ownerId = req.user!.ownerId;
    if (!ownerId) throw new AppError(403, "FORBIDDEN", "Owner profile missing.");
    const result = await query<Record<string, unknown>>(
      `SELECT id, business_name, gst_number, approval_status, rejection_reason,
              payout_mode, razorpay_account_id, account_holder_label, bank_last4, kyc_verified
       FROM owner_profiles WHERE id = $1 LIMIT 1`,
      [ownerId],
    );
    if (result.rows.length === 0) throw new AppError(404, "NOT_FOUND", "Owner profile not found.");
    const r = result.rows[0];
    res.json({
      profile: {
        id: Number(r.id),
        businessName: String(r.business_name),
        gstNumber: r.gst_number ? String(r.gst_number) : null,
        approvalStatus: String(r.approval_status),
        rejectionReason: r.rejection_reason ? String(r.rejection_reason) : null,
        payoutMode: String(r.payout_mode),
        razorpayAccountId: r.razorpay_account_id ? String(r.razorpay_account_id) : null,
        accountHolderLabel: r.account_holder_label ? String(r.account_holder_label) : null,
        bankLast4: r.bank_last4 ? String(r.bank_last4) : null,
        kycVerified: Boolean(r.kyc_verified),
      },
    });
  } catch (err) {
    next(err);
  }
});

ownerRouter.put("/payment-account", validate(paymentAccountSchema), async (req, res, next) => {
  try {
    const ownerId = req.user!.ownerId!;
    const { payoutMode, razorpayAccountId, accountHolderLabel, bankLast4 } = req.body;
    const effectiveMode = payoutMode === "ROUTE" && razorpayAccountId ? "ROUTE" : "SIMULATED";

    await query(
      `UPDATE owner_profiles
       SET payout_mode = $1, razorpay_account_id = $2, account_holder_label = $3, bank_last4 = $4
       WHERE id = $5`,
      [effectiveMode, razorpayAccountId || null, accountHolderLabel, bankLast4, ownerId],
    );
    await logAudit({
      actorUserId: req.user!.id,
      actorRole: "OWNER",
      action: "OWNER_PAYMENT_ACCOUNT_UPDATED",
      entityType: "owner_profiles",
      entityId: ownerId,
      metadata: { effectiveMode, bankLast4 },
    });
    res.json({
      ok: true,
      payoutMode: effectiveMode,
      accountHolderLabel,
      bankLast4,
      message: effectiveMode === "ROUTE"
        ? "Razorpay Route linked account saved (TEST mode)."
        : "Simulated split payout account configured for local TEST reconciliation.",
    });
  } catch (err) {
    next(err);
  }
});

ownerRouter.get("/theatres", async (req, res, next) => {
  try {
    const ownerId = req.user!.ownerId!;
    const theatresRes = await query<Record<string, unknown>>(
      `SELECT id, name, slug, city, state, address, amenities_json, approval_status, rejection_reason, is_active
       FROM theatres WHERE owner_id = $1 ORDER BY created_at DESC`,
      [ownerId],
    );

    const results = [];
    for (const t of theatresRes.rows) {
      const screens = await query<Record<string, unknown>>(
        "SELECT id, name, screen_format, total_seats, layout_version, rake_angle_deg, curve_radius_m, layout_config FROM screens WHERE theatre_id = $1 ORDER BY name",
        [t.id],
      );
      const food = await query<Record<string, unknown>>(
        "SELECT id, name, category, price_paise, is_veg, is_available FROM food_items WHERE theatre_id = $1 ORDER BY category, name",
        [t.id],
      );
      results.push({
        id: Number(t.id),
        name: String(t.name),
        slug: String(t.slug),
        city: String(t.city),
        state: String(t.state),
        address: String(t.address),
        amenities: Array.isArray(t.amenities_json) ? t.amenities_json : [],
        approvalStatus: String(t.approval_status),
        rejectionReason: t.rejection_reason ? String(t.rejection_reason) : null,
        isActive: Boolean(t.is_active),
        screens: screens.rows.map((s) => ({
          id: Number(s.id),
          name: String(s.name),
          format: String(s.screen_format),
          totalSeats: Number(s.total_seats),
          layoutVersion: Number(s.layout_version),
          rakeAngleDeg: Number(s.rake_angle_deg),
          curveRadiusM: Number(s.curve_radius_m),
          layoutConfig: s.layout_config,
        })),
        foodItems: food.rows.map((f) => ({
          id: Number(f.id),
          name: String(f.name),
          category: String(f.category),
          pricePaise: Number(f.price_paise),
          isVeg: Boolean(f.is_veg),
          isAvailable: Boolean(f.is_available),
        })),
      });
    }
    res.json({ theatres: results });
  } catch (err) {
    next(err);
  }
});

ownerRouter.post("/theatres", validate(createTheatreSchema), async (req, res, next) => {
  try {
    const ownerId = req.user!.ownerId!;
    const { name, city, state, address, amenities } = req.body;
    const slug = uniqueSlug(`${name}-${city}`);
    const ins = await query<{ id: number }>(
      `INSERT INTO theatres (owner_id, name, slug, city, state, address, amenities_json, approval_status)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'PENDING') RETURNING id`,
      [ownerId, name, slug, city, state, address, JSON.stringify(amenities)],
    );
    const id = Number(ins.rows[0].id);
    await logAudit({
      actorUserId: req.user!.id,
      actorRole: "OWNER",
      action: "THEATRE_CREATED_PENDING",
      entityType: "theatres",
      entityId: id,
      metadata: { name, city },
    });
    res.status(201).json({ id, slug, approvalStatus: "PENDING", message: "Theatre submitted. It will go live after platform admin approval." });
  } catch (err) {
    next(err);
  }
});

ownerRouter.post("/theatres/:theatreId/screens", validate(createScreenSchema), async (req, res, next) => {
  try {
    const theatreId = Number(req.params.theatreId);
    const spec: ScreenLayoutSpec = req.body.layoutConfig ?? buildStandardAuditoriumLayout(req.body.variant ?? "boutique");
    const generatedSeats = generateSeatsAndScores(spec);

    const screenId = await withTransaction(async (db) => {
      const tRes = await db.query<{ owner_id: number }>("SELECT owner_id FROM theatres WHERE id = $1 LIMIT 1", [theatreId]);
      if (tRes.rows.length === 0) throw new AppError(404, "THEATRE_NOT_FOUND", "Theatre not found.");
      assertOwnerScope(req.user, Number(tRes.rows[0].owner_id));

      const scRes = await db.query<{ id: number }>(
        `INSERT INTO screens
          (theatre_id, name, screen_format, screen_width_m, screen_height_m, screen_distance_m,
           rake_angle_deg, curve_radius_m, layout_config, total_seats)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10) RETURNING id`,
        [theatreId, req.body.name, req.body.screenFormat, spec.screenWidthM, spec.screenHeightM, spec.screenDistanceM, spec.rakeAngleDeg, spec.curveRadiusM, JSON.stringify(spec), generatedSeats.length],
      );
      const newScreenId = Number(scRes.rows[0].id);

      const seatRows = generatedSeats.map((s) => [
        newScreenId, s.rowLabel, s.seatNumber, s.seatCode, s.category, s.priceMultiplier,
        s.posX, s.posY, s.posZ, s.rotY, s.isWheelchair, s.isCompanion, s.isAisle, s.isLowClimb,
        s.viewScore, s.sightlineScore, s.acousticScore, s.distanceScore,
      ]);
      const { placeholders, flatValues } = buildBulkInsertValues(seatRows);
      await db.query(
        `INSERT INTO seats
          (screen_id, row_label, seat_number, seat_code, category, price_multiplier, pos_x, pos_y, pos_z, rot_y,
           is_wheelchair, is_companion, is_aisle, is_low_climb, view_score, sightline_score, acoustic_score, distance_score)
         VALUES ${placeholders}`,
        flatValues,
      );
      return newScreenId;
    });

    res.status(201).json({ id: screenId, totalSeats: generatedSeats.length, message: "Screen and 3D seat layout created with View Scores out of 10." });
  } catch (err) {
    next(err);
  }
});

ownerRouter.put("/screens/:screenId/layout", validate(screenLayoutSchema), async (req, res, next) => {
  try {
    const screenId = Number(req.params.screenId);
    const spec = req.body as ScreenLayoutSpec;
    const generatedSeats = generateSeatsAndScores(spec);

    await withTransaction(async (db) => {
      const check = await db.query<{ owner_id: number }>(
        "SELECT t.owner_id FROM screens sc JOIN theatres t ON t.id = sc.theatre_id WHERE sc.id = $1 LIMIT 1",
        [screenId],
      );
      if (check.rows.length === 0) throw new AppError(404, "SCREEN_NOT_FOUND", "Screen not found.");
      assertOwnerScope(req.user, Number(check.rows[0].owner_id));

      const booked = await db.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM show_seat_inventory i
         JOIN shows s ON s.id = i.show_id
         WHERE s.screen_id = $1 AND i.status IN ('BOOKED', 'LOCKED')`,
        [screenId],
      );
      if (Number(booked.rows[0].cnt) > 0) {
        throw new AppError(409, "LAYOUT_LOCKED_BY_BOOKINGS", "Cannot replace 3D seat layout while active locked or booked seats exist on this screen.");
      }

      await db.query("DELETE FROM seats WHERE screen_id = $1", [screenId]);
      await db.query(
        `UPDATE screens
         SET screen_width_m = $1, screen_height_m = $2, screen_distance_m = $3,
             rake_angle_deg = $4, curve_radius_m = $5, layout_config = $6::jsonb,
             total_seats = $7, layout_version = layout_version + 1
         WHERE id = $8`,
        [spec.screenWidthM, spec.screenHeightM, spec.screenDistanceM, spec.rakeAngleDeg, spec.curveRadiusM, JSON.stringify(spec), generatedSeats.length, screenId],
      );

      const seatRows = generatedSeats.map((s) => [
        screenId, s.rowLabel, s.seatNumber, s.seatCode, s.category, s.priceMultiplier,
        s.posX, s.posY, s.posZ, s.rotY, s.isWheelchair, s.isCompanion, s.isAisle, s.isLowClimb,
        s.viewScore, s.sightlineScore, s.acousticScore, s.distanceScore,
      ]);
      const { placeholders, flatValues } = buildBulkInsertValues(seatRows);
      await db.query(
        `INSERT INTO seats
          (screen_id, row_label, seat_number, seat_code, category, price_multiplier, pos_x, pos_y, pos_z, rot_y,
           is_wheelchair, is_companion, is_aisle, is_low_climb, view_score, sightline_score, acoustic_score, distance_score)
         VALUES ${placeholders}`,
        flatValues,
      );
    });

    res.json({ ok: true, totalSeats: generatedSeats.length });
  } catch (err) {
    next(err);
  }
});

ownerRouter.get("/movies", async (_req, res, next) => {
  try {
    const result = await query<Record<string, unknown>>(
      `SELECT id, title, slug, language, genre, certification, duration_min, release_date, accent_color, status
       FROM movies WHERE status <> 'ARCHIVED' ORDER BY release_date DESC`,
    );
    res.json({
      movies: result.rows.map((m) => ({
        id: Number(m.id),
        title: String(m.title),
        slug: String(m.slug),
        language: String(m.language),
        genre: String(m.genre),
        certification: String(m.certification),
        durationMin: Number(m.duration_min),
        releaseDate: String(m.release_date).slice(0, 10),
        accentColor: String(m.accent_color),
        status: String(m.status),
      })),
    });
  } catch (err) {
    next(err);
  }
});

ownerRouter.post("/movies", validate(createMovieSchema), async (req, res, next) => {
  try {
    const ownerId = req.user!.ownerId!;
    const { title, synopsis, language, genre, certification, durationMin, releaseDate, accentColor, status } = req.body;
    const slug = uniqueSlug(title);
    const ins = await query<{ id: number }>(
      `INSERT INTO movies
        (created_by_owner_id, title, slug, synopsis, language, genre, certification, duration_min, release_date, accent_color, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
      [ownerId, title, slug, synopsis, language, genre, certification, durationMin, releaseDate, accentColor, status],
    );
    res.status(201).json({ id: Number(ins.rows[0].id), slug });
  } catch (err) {
    next(err);
  }
});

ownerRouter.get("/shows", async (req, res, next) => {
  try {
    const ownerId = req.user!.ownerId!;
    const result = await query<Record<string, unknown>>(
      `SELECT s.id, s.start_time, s.end_time, s.base_price_paise, s.status,
              m.title AS movie_title, t.name AS theatre_name, sc.name AS screen_name,
              (SELECT COUNT(*) FROM show_seat_inventory i WHERE i.show_id = s.id AND i.status = 'BOOKED') AS booked_seats,
              sc.total_seats
       FROM shows s
       JOIN theatres t ON t.id = s.theatre_id
       JOIN screens sc ON sc.id = s.screen_id
       JOIN movies m ON m.id = s.movie_id
       WHERE t.owner_id = $1
       ORDER BY s.start_time DESC`,
      [ownerId],
    );
    res.json({
      shows: result.rows.map((r) => ({
        id: Number(r.id),
        startTime: r.start_time,
        endTime: r.end_time,
        basePricePaise: Number(r.base_price_paise),
        status: String(r.status),
        movieTitle: String(r.movie_title),
        theatreName: String(r.theatre_name),
        screenName: String(r.screen_name),
        bookedSeats: Number(r.booked_seats),
        totalSeats: Number(r.total_seats),
      })),
    });
  } catch (err) {
    next(err);
  }
});

ownerRouter.post("/shows", validate(createShowSchema), async (req, res, next) => {
  try {
    const { theatreId, screenId, movieId, startTime, basePricePaise } = req.body;
    const start = new Date(startTime);
    if (Number.isNaN(start.getTime())) throw new AppError(400, "INVALID_DATE", "Invalid show start time.");

    const showId = await withTransaction(async (db) => {
      const tRes = await db.query<{ owner_id: number }>("SELECT owner_id FROM theatres WHERE id = $1 LIMIT 1", [theatreId]);
      if (tRes.rows.length === 0) throw new AppError(404, "THEATRE_NOT_FOUND", "Theatre not found.");
      assertOwnerScope(req.user, Number(tRes.rows[0].owner_id));

      const scRes = await db.query("SELECT id FROM screens WHERE id = $1 AND theatre_id = $2 LIMIT 1", [screenId, theatreId]);
      if (scRes.rows.length === 0) throw new AppError(404, "SCREEN_NOT_FOUND", "Screen does not belong to this theatre.");

      const mRes = await db.query<{ duration_min: number }>("SELECT duration_min FROM movies WHERE id = $1 LIMIT 1", [movieId]);
      if (mRes.rows.length === 0) throw new AppError(404, "MOVIE_NOT_FOUND", "Movie not found.");

      const end = new Date(start.getTime() + (Number(mRes.rows[0].duration_min) + 20) * 60_000);
      const cutoff = new Date(start.getTime() - 15 * 60_000);

      const clashes = await db.query(
        `SELECT id FROM shows WHERE screen_id = $1 AND status = 'SCHEDULED' AND start_time < $2 AND end_time > $3 LIMIT 1`,
        [screenId, end.toISOString(), start.toISOString()],
      );
      if (clashes.rows.length > 0) {
        throw new AppError(409, "SHOW_CLASH", "Another show is already scheduled on this screen during the selected time window.");
      }

      const categoryPrices = {
        STANDARD: Math.round(basePricePaise * 1.0),
        PRIME: Math.round(basePricePaise * 1.25),
        RECLINER: Math.round(basePricePaise * 1.65),
        VIP: Math.round(basePricePaise * 2.0),
      };

      const showRes = await db.query<{ id: number }>(
        `INSERT INTO shows
          (theatre_id, screen_id, movie_id, start_time, end_time, base_price_paise, category_prices_paise, status, sales_cutoff_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, 'SCHEDULED', $8) RETURNING id`,
        [theatreId, screenId, movieId, start.toISOString(), end.toISOString(), basePricePaise, JSON.stringify(categoryPrices), cutoff.toISOString()],
      );
      const newShowId = Number(showRes.rows[0].id);

      const seatsRes = await db.query<{ id: number; price_multiplier: number }>(
        "SELECT id, price_multiplier FROM seats WHERE screen_id = $1 AND is_active = TRUE",
        [screenId],
      );
      if (seatsRes.rows.length > 0) {
        const invRows = seatsRes.rows.map((seat) => [
          newShowId, Number(seat.id), "AVAILABLE", Math.round((basePricePaise * Number(seat.price_multiplier)) / 100) * 100,
        ]);
        const { placeholders, flatValues } = buildBulkInsertValues(invRows);
        await db.query(
          `INSERT INTO show_seat_inventory (show_id, seat_id, status, effective_price_paise) VALUES ${placeholders}`,
          flatValues,
        );
      }
      return newShowId;
    });

    res.status(201).json({ id: showId, message: "Show scheduled and 3D seat inventory initialized." });
  } catch (err) {
    next(err);
  }
});

ownerRouter.post("/theatres/:theatreId/food", validate(createFoodItemSchema), async (req, res, next) => {
  try {
    const theatreId = Number(req.params.theatreId);
    const tRes = await query<{ owner_id: number }>("SELECT owner_id FROM theatres WHERE id = $1 LIMIT 1", [theatreId]);
    if (tRes.rows.length === 0) throw new AppError(404, "THEATRE_NOT_FOUND", "Theatre not found.");
    assertOwnerScope(req.user, Number(tRes.rows[0].owner_id));

    const { name, description, category, pricePaise, isVeg } = req.body;
    const ins = await query<{ id: number }>(
      "INSERT INTO food_items (theatre_id, name, description, category, price_paise, is_veg) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
      [theatreId, name, description ?? null, category, pricePaise, isVeg],
    );
    res.status(201).json({ id: Number(ins.rows[0].id) });
  } catch (err) {
    next(err);
  }
});
