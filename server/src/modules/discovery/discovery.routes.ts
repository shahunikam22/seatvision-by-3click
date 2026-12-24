import { Router } from "express";
import { query } from "../../config/db.js";
import { AppError } from "../../utils/errors.js";

export const discoveryRouter = Router();

discoveryRouter.get("/cities", async (_req, res, next) => {
  try {
    const result = await query<Record<string, unknown>>(
      `SELECT city, state, COUNT(*) AS theatre_count
       FROM theatres
       WHERE approval_status = 'APPROVED' AND is_active = TRUE
       GROUP BY city, state
       ORDER BY city ASC`,
    );
    res.json({
      cities: result.rows.map((r) => ({
        city: String(r.city),
        state: String(r.state),
        theatreCount: Number(r.theatre_count),
      })),
    });
  } catch (err) {
    next(err);
  }
});

discoveryRouter.get("/movies", async (req, res, next) => {
  try {
    const city = typeof req.query.city === "string" ? req.query.city.trim() : "";
    const language = typeof req.query.language === "string" ? req.query.language.trim() : "";
    const genre = typeof req.query.genre === "string" ? req.query.genre.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";

    const where: string[] = ["m.status <> 'ARCHIVED'"];
    const params: unknown[] = [];

    if (language) {
      params.push(language);
      where.push(`m.language = $${params.length}`);
    }
    if (genre) {
      params.push(`%${genre}%`);
      where.push(`m.genre ILIKE $${params.length}`);
    }
    if (status === "NOW_SHOWING" || status === "UPCOMING") {
      params.push(status);
      where.push(`m.status = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      const p = params.length;
      where.push(`(m.title ILIKE $${p} OR m.synopsis ILIKE $${p} OR m.genre ILIKE $${p})`);
    }
    if (city) {
      params.push(city);
      where.push(
        `EXISTS (
          SELECT 1 FROM shows s
          JOIN theatres t ON t.id = s.theatre_id
          WHERE s.movie_id = m.id
            AND s.status = 'SCHEDULED'
            AND s.start_time >= NOW()
            AND t.city = $${params.length}
            AND t.approval_status = 'APPROVED'
            AND t.is_active = TRUE
        )`,
      );
    }

    const result = await query<Record<string, unknown>>(
      `SELECT m.id, m.title, m.slug, m.synopsis, m.language, m.genre, m.certification,
              m.duration_min, m.release_date, m.poster_url, m.accent_color, m.status,
              m.rating_avg, m.rating_votes, m.tagline, m.formats_json, m.cast_json, m.is_featured,
              (
                SELECT COUNT(*) FROM shows s
                JOIN theatres t ON t.id = s.theatre_id
                WHERE s.movie_id = m.id
                  AND s.status = 'SCHEDULED'
                  AND s.start_time >= NOW()
                  AND t.approval_status = 'APPROVED'
                  AND t.is_active = TRUE
              ) AS upcoming_show_count
       FROM movies m
       WHERE ${where.join(" AND ")}
       ORDER BY CASE m.status WHEN 'NOW_SHOWING' THEN 1 WHEN 'UPCOMING' THEN 2 ELSE 3 END, m.is_featured DESC, m.rating_avg DESC`,
      params,
    );

    res.json({
      movies: result.rows.map((r) => ({
        id: Number(r.id),
        title: String(r.title),
        slug: String(r.slug),
        synopsis: String(r.synopsis),
        language: String(r.language),
        genre: String(r.genre),
        certification: String(r.certification),
        durationMin: Number(r.duration_min),
        releaseDate: String(r.release_date).slice(0, 10),
        posterUrl: r.poster_url ? String(r.poster_url) : null,
        accentColor: String(r.accent_color || "#e0231c"),
        status: String(r.status),
        ratingAvg: Number(r.rating_avg ?? 8.2),
        ratingVotes: Number(r.rating_votes ?? 0),
        tagline: r.tagline ? String(r.tagline) : "",
        formats: Array.isArray(r.formats_json) ? r.formats_json : ["2D"],
        cast: Array.isArray(r.cast_json) ? r.cast_json : [],
        isFeatured: Boolean(r.is_featured),
        upcomingShowCount: Number(r.upcoming_show_count),
      })),
    });
  } catch (err) {
    next(err);
  }
});

discoveryRouter.get("/movies/:idOrSlug", async (req, res, next) => {
  try {
    const idOrSlug = req.params.idOrSlug;
    const isNum = /^\d+$/.test(idOrSlug);
    const movieRes = await query<Record<string, unknown>>(
      `SELECT id, title, slug, synopsis, language, genre, certification,
              duration_min, release_date, poster_url, accent_color, status,
              rating_avg, rating_votes, tagline, formats_json, cast_json, is_featured
       FROM movies
       WHERE ${isNum ? "id = $1" : "slug = $1"} AND status <> 'ARCHIVED'
       LIMIT 1`,
      [isNum ? Number(idOrSlug) : idOrSlug],
    );

    if (movieRes.rows.length === 0) throw new AppError(404, "MOVIE_NOT_FOUND", "Movie not found.");

    const m = movieRes.rows[0];
    const city = typeof req.query.city === "string" ? req.query.city.trim() : "";
    const showParams: unknown[] = [Number(m.id)];
    const cityFilter = city ? `AND t.city = $2` : "";
    if (city) showParams.push(city);

    const showRes = await query<Record<string, unknown>>(
      `SELECT s.id, s.start_time, s.end_time, s.base_price_paise, s.category_prices_paise,
              t.id AS theatre_id, t.name AS theatre_name, t.slug AS theatre_slug,
              t.city, t.state, t.address, t.amenities_json,
              sc.id AS screen_id, sc.name AS screen_name, sc.screen_format, sc.total_seats,
              (SELECT COUNT(*) FROM show_seat_inventory i WHERE i.show_id = s.id AND i.status = 'AVAILABLE') AS available_seats
       FROM shows s
       JOIN theatres t ON t.id = s.theatre_id
       JOIN screens sc ON sc.id = s.screen_id
       WHERE s.movie_id = $1
         AND s.status = 'SCHEDULED'
         AND s.start_time >= NOW()
         AND t.approval_status = 'APPROVED'
         AND t.is_active = TRUE
         ${cityFilter}
       ORDER BY t.city ASC, t.name ASC, s.start_time ASC`,
      showParams,
    );

    res.json({
      movie: {
        id: Number(m.id),
        title: String(m.title),
        slug: String(m.slug),
        synopsis: String(m.synopsis),
        language: String(m.language),
        genre: String(m.genre),
        certification: String(m.certification),
        durationMin: Number(m.duration_min),
        releaseDate: String(m.release_date).slice(0, 10),
        posterUrl: m.poster_url ? String(m.poster_url) : null,
        accentColor: String(m.accent_color || "#e0231c"),
        status: String(m.status),
        ratingAvg: Number(m.rating_avg ?? 8.2),
        ratingVotes: Number(m.rating_votes ?? 0),
        tagline: m.tagline ? String(m.tagline) : "",
        formats: Array.isArray(m.formats_json) ? m.formats_json : ["2D"],
        cast: Array.isArray(m.cast_json) ? m.cast_json : [],
        isFeatured: Boolean(m.is_featured),
      },
      shows: showRes.rows.map((s) => ({
        id: Number(s.id),
        startTime: s.start_time,
        endTime: s.end_time,
        basePricePaise: Number(s.base_price_paise),
        categoryPricesPaise: s.category_prices_paise ?? null,
        theatre: {
          id: Number(s.theatre_id),
          name: String(s.theatre_name),
          slug: String(s.theatre_slug),
          city: String(s.city),
          state: String(s.state),
          address: String(s.address),
          amenities: Array.isArray(s.amenities_json) ? s.amenities_json : [],
        },
        screen: {
          id: Number(s.screen_id),
          name: String(s.screen_name),
          format: String(s.screen_format),
          totalSeats: Number(s.total_seats),
        },
        availableSeats: Number(s.available_seats),
      })),
    });
  } catch (err) {
    next(err);
  }
});

discoveryRouter.get("/theatres", async (req, res, next) => {
  try {
    const city = typeof req.query.city === "string" ? req.query.city.trim() : "";
    const format = typeof req.query.format === "string" ? req.query.format.trim() : "";
    const where: string[] = ["t.approval_status = 'APPROVED'", "t.is_active = TRUE"];
    const params: unknown[] = [];

    if (city) {
      params.push(city);
      where.push(`t.city = $${params.length}`);
    }
    if (format) {
      params.push(format);
      where.push(`EXISTS (SELECT 1 FROM screens sc WHERE sc.theatre_id = t.id AND sc.screen_format = $${params.length})`);
    }

    const result = await query<Record<string, unknown>>(
      `SELECT t.id, t.name, t.slug, t.city, t.state, t.address, t.amenities_json,
              (SELECT COUNT(*) FROM screens sc WHERE sc.theatre_id = t.id) AS screen_count,
              (SELECT COALESCE(SUM(sc.total_seats), 0) FROM screens sc WHERE sc.theatre_id = t.id) AS seat_count,
              (SELECT STRING_AGG(DISTINCT sc.screen_format, ',') FROM screens sc WHERE sc.theatre_id = t.id) AS formats
       FROM theatres t
       WHERE ${where.join(" AND ")}
       ORDER BY t.city ASC, t.name ASC`,
      params,
    );

    res.json({
      theatres: result.rows.map((t) => ({
        id: Number(t.id),
        name: String(t.name),
        slug: String(t.slug),
        city: String(t.city),
        state: String(t.state),
        address: String(t.address),
        amenities: Array.isArray(t.amenities_json) ? t.amenities_json : [],
        screenCount: Number(t.screen_count),
        totalSeats: Number(t.seat_count),
        formats: t.formats ? String(t.formats).split(",") : [],
      })),
    });
  } catch (err) {
    next(err);
  }
});

discoveryRouter.get("/theatres/:idOrSlug", async (req, res, next) => {
  try {
    const idOrSlug = req.params.idOrSlug;
    const isNum = /^\d+$/.test(idOrSlug);
    const result = await query<Record<string, unknown>>(
      `SELECT id, name, slug, city, state, address, amenities_json
       FROM theatres
       WHERE ${isNum ? "id = $1" : "slug = $1"} AND approval_status = 'APPROVED' AND is_active = TRUE
       LIMIT 1`,
      [isNum ? Number(idOrSlug) : idOrSlug],
    );
    if (result.rows.length === 0) throw new AppError(404, "THEATRE_NOT_FOUND", "Theatre not found.");

    const t = result.rows[0];
    const theatreId = Number(t.id);

    const screens = await query<Record<string, unknown>>(
      `SELECT id, name, screen_format, total_seats, screen_width_m, screen_height_m, rake_angle_deg
       FROM screens WHERE theatre_id = $1 ORDER BY name ASC`,
      [theatreId],
    );
    const food = await query<Record<string, unknown>>(
      `SELECT id, name, description, category, price_paise, is_veg
       FROM food_items WHERE theatre_id = $1 AND is_available = TRUE ORDER BY category, name`,
      [theatreId],
    );

    res.json({
      theatre: {
        id: theatreId,
        name: String(t.name),
        slug: String(t.slug),
        city: String(t.city),
        state: String(t.state),
        address: String(t.address),
        amenities: Array.isArray(t.amenities_json) ? t.amenities_json : [],
        screens: screens.rows.map((s) => ({
          id: Number(s.id),
          name: String(s.name),
          format: String(s.screen_format),
          totalSeats: Number(s.total_seats),
          screenWidthM: Number(s.screen_width_m),
          screenHeightM: Number(s.screen_height_m),
          rakeAngleDeg: Number(s.rake_angle_deg),
        })),
        foodItems: food.rows.map((f) => ({
          id: Number(f.id),
          name: String(f.name),
          description: f.description ? String(f.description) : "",
          category: String(f.category),
          pricePaise: Number(f.price_paise),
          isVeg: Boolean(f.is_veg),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

discoveryRouter.get("/theatres/:theatreId/food", async (req, res, next) => {
  try {
    const theatreId = Number(req.params.theatreId);
    if (!Number.isInteger(theatreId) || theatreId <= 0) throw new AppError(400, "INVALID_ID", "Invalid theatre ID.");
    const result = await query<Record<string, unknown>>(
      `SELECT id, name, description, category, price_paise, is_veg
       FROM food_items WHERE theatre_id = $1 AND is_available = TRUE ORDER BY category, name`,
      [theatreId],
    );
    res.json({
      items: result.rows.map((f) => ({
        id: Number(f.id),
        name: String(f.name),
        description: f.description ? String(f.description) : "",
        category: String(f.category),
        pricePaise: Number(f.price_paise),
        isVeg: Boolean(f.is_veg),
      })),
    });
  } catch (err) {
    next(err);
  }
});

discoveryRouter.get("/shows/:showId", async (req, res, next) => {
  try {
    const showId = Number(req.params.showId);
    if (!Number.isInteger(showId) || showId <= 0) throw new AppError(400, "INVALID_ID", "Invalid show ID.");

    const result = await query<Record<string, unknown>>(
      `SELECT s.id, s.start_time, s.end_time, s.base_price_paise, s.category_prices_paise, s.status,
              m.id AS movie_id, m.title AS movie_title, m.slug AS movie_slug, m.language, m.genre,
              m.certification, m.duration_min, m.accent_color,
              t.id AS theatre_id, t.name AS theatre_name, t.city, t.state, t.address,
              sc.id AS screen_id, sc.name AS screen_name, sc.screen_format, sc.layout_config, sc.total_seats
       FROM shows s
       JOIN movies m ON m.id = s.movie_id
       JOIN theatres t ON t.id = s.theatre_id
       JOIN screens sc ON sc.id = s.screen_id
       WHERE s.id = $1 AND t.approval_status = 'APPROVED' AND t.is_active = TRUE
       LIMIT 1`,
      [showId],
    );
    if (result.rows.length === 0) throw new AppError(404, "SHOW_NOT_FOUND", "Show not found.");

    const r = result.rows[0];
    res.json({
      show: {
        id: Number(r.id),
        startTime: r.start_time,
        endTime: r.end_time,
        status: String(r.status),
        basePricePaise: Number(r.base_price_paise),
        categoryPricesPaise: r.category_prices_paise ?? null,
        movie: {
          id: Number(r.movie_id),
          title: String(r.movie_title),
          slug: String(r.movie_slug),
          language: String(r.language),
          genre: String(r.genre),
          certification: String(r.certification),
          durationMin: Number(r.duration_min),
          accentColor: String(r.accent_color || "#e0231c"),
        },
        theatre: {
          id: Number(r.theatre_id),
          name: String(r.theatre_name),
          city: String(r.city),
          state: String(r.state),
          address: String(r.address),
        },
        screen: {
          id: Number(r.screen_id),
          name: String(r.screen_name),
          format: String(r.screen_format),
          totalSeats: Number(r.total_seats),
          layoutConfig: r.layout_config,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});
