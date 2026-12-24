import { Router } from "express";
import { z } from "zod";
import { query } from "../../config/db.js";
import { requireAuth } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { AppError } from "../../utils/errors.js";

export const extrasRouter = Router();

/**
 * Pure server-side promo discount calculator (used by /promos/validate and /bookings).
 */
export function calculatePromoDiscount(
  subtotalPaise: number,
  promo: {
    discountType: "FLAT" | "PERCENT";
    discountValue: number;
    minOrderPaise: number;
    maxDiscountPaise: number;
  },
): { eligible: boolean; discountPaise: number; reason?: string } {
  if (subtotalPaise < promo.minOrderPaise) {
    return {
      eligible: false,
      discountPaise: 0,
      reason: `Minimum order ₹${Math.round(promo.minOrderPaise / 100)} required.`,
    };
  }
  const raw =
    promo.discountType === "FLAT"
      ? promo.discountValue
      : Math.round((subtotalPaise * promo.discountValue) / 100);
  const capped = Math.min(raw, promo.maxDiscountPaise, subtotalPaise);
  return { eligible: true, discountPaise: Math.max(0, capped) };
}

extrasRouter.get("/promos", async (_req, res, next) => {
  try {
    const result = await query<Record<string, unknown>>(
      `SELECT id, code, title, description, discount_type, discount_value,
              min_order_paise, max_discount_paise, valid_until
       FROM promo_codes
       WHERE is_active = TRUE AND valid_until > NOW()
       ORDER BY discount_value DESC`,
    );
    res.json({
      promos: result.rows.map((p) => ({
        id: Number(p.id),
        code: String(p.code),
        title: String(p.title),
        description: String(p.description),
        discountType: String(p.discount_type),
        discountValue: Number(p.discount_value),
        minOrderPaise: Number(p.min_order_paise),
        maxDiscountPaise: Number(p.max_discount_paise),
        validUntil: p.valid_until,
      })),
    });
  } catch (err) {
    next(err);
  }
});

extrasRouter.post(
  "/promos/validate",
  validate(z.object({ code: z.string().trim().min(2).max(32), subtotalPaise: z.number().int().min(0) })),
  async (req, res, next) => {
    try {
      const code = String(req.body.code).toUpperCase();
      const result = await query<Record<string, unknown>>(
        `SELECT code, title, discount_type, discount_value, min_order_paise, max_discount_paise
         FROM promo_codes
         WHERE UPPER(code) = $1 AND is_active = TRUE AND valid_until > NOW()
         LIMIT 1`,
        [code],
      );
      if (result.rows.length === 0) {
        throw new AppError(404, "PROMO_NOT_FOUND", "Promo code is invalid or expired.");
      }
      const p = result.rows[0];
      const calc = calculatePromoDiscount(req.body.subtotalPaise, {
        discountType: String(p.discount_type) as "FLAT" | "PERCENT",
        discountValue: Number(p.discount_value),
        minOrderPaise: Number(p.min_order_paise),
        maxDiscountPaise: Number(p.max_discount_paise),
      });
      if (!calc.eligible) {
        throw new AppError(400, "PROMO_NOT_ELIGIBLE", calc.reason ?? "Order does not meet promo criteria.");
      }
      res.json({
        valid: true,
        code: String(p.code),
        title: String(p.title),
        discountPaise: calc.discountPaise,
      });
    } catch (err) {
      next(err);
    }
  },
);

extrasRouter.get("/movies/:idOrSlug/reviews", async (req, res, next) => {
  try {
    const idOrSlug = req.params.idOrSlug;
    const isNum = /^\d+$/.test(idOrSlug);
    const mRes = await query<{ id: number }>(
      `SELECT id FROM movies WHERE ${isNum ? "id = $1" : "slug = $1"} LIMIT 1`,
      [isNum ? Number(idOrSlug) : idOrSlug],
    );
    if (mRes.rows.length === 0) throw new AppError(404, "MOVIE_NOT_FOUND", "Movie not found.");
    const movieId = Number(mRes.rows[0].id);

    const revRes = await query<Record<string, unknown>>(
      `SELECT id, author_name, rating, headline, comment, created_at
       FROM movie_reviews WHERE movie_id = $1 ORDER BY created_at DESC LIMIT 30`,
      [movieId],
    );
    res.json({
      reviews: revRes.rows.map((r) => ({
        id: Number(r.id),
        authorName: String(r.author_name),
        rating: Number(r.rating),
        headline: String(r.headline),
        comment: String(r.comment),
        createdAt: r.created_at,
      })),
    });
  } catch (err) {
    next(err);
  }
});

extrasRouter.post(
  "/movies/:idOrSlug/reviews",
  requireAuth,
  validate(
    z.object({
      rating: z.number().int().min(1).max(10),
      headline: z.string().trim().min(3).max(160),
      comment: z.string().trim().min(8).max(1000),
    }),
  ),
  async (req, res, next) => {
    try {
      const idOrSlug = req.params.idOrSlug;
      const isNum = /^\d+$/.test(idOrSlug);
      const mRes = await query<{ id: number }>(
        `SELECT id FROM movies WHERE ${isNum ? "id = $1" : "slug = $1"} LIMIT 1`,
        [isNum ? Number(idOrSlug) : idOrSlug],
      );
      if (mRes.rows.length === 0) throw new AppError(404, "MOVIE_NOT_FOUND", "Movie not found.");
      const movieId = Number(mRes.rows[0].id);

      const uRes = await query<{ full_name: string }>("SELECT full_name FROM users WHERE id = $1 LIMIT 1", [req.user!.id]);
      const authorName = String(uRes.rows[0]?.full_name ?? "Verified Viewer");

      const ins = await query<{ id: number }>(
        `INSERT INTO movie_reviews (movie_id, user_id, author_name, rating, headline, comment)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [movieId, req.user!.id, authorName, req.body.rating, req.body.headline, req.body.comment],
      );

      await query(
        `UPDATE movies SET
           rating_avg = COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM movie_reviews WHERE movie_id = $1), rating_avg),
           rating_votes = (SELECT COUNT(*) FROM movie_reviews WHERE movie_id = $1)
         WHERE id = $1`,
        [movieId],
      );

      res.status(201).json({
        id: Number(ins.rows[0].id),
        authorName,
        rating: req.body.rating,
        headline: req.body.headline,
        comment: req.body.comment,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      next(err);
    }
  },
);

extrasRouter.get("/search", async (req, res, next) => {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (q.length < 1) {
      res.json({ movies: [], theatres: [] });
      return;
    }
    const like = `%${q}%`;
    const [mRes, tRes] = await Promise.all([
      query<Record<string, unknown>>(
        `SELECT id, title, slug, language, genre, rating_avg, certification, accent_color
         FROM movies WHERE status <> 'ARCHIVED' AND (title ILIKE $1 OR genre ILIKE $1 OR language ILIKE $1)
         ORDER BY rating_avg DESC LIMIT 6`,
        [like],
      ),
      query<Record<string, unknown>>(
        `SELECT id, name, slug, city, state
         FROM theatres WHERE approval_status = 'APPROVED' AND is_active = TRUE
           AND (name ILIKE $1 OR city ILIKE $1 OR address ILIKE $1)
         ORDER BY city ASC LIMIT 5`,
        [like],
      ),
    ]);
    res.json({
      movies: mRes.rows.map((m) => ({
        id: Number(m.id),
        title: String(m.title),
        slug: String(m.slug),
        language: String(m.language),
        genre: String(m.genre),
        ratingAvg: Number(m.rating_avg),
        certification: String(m.certification),
        accentColor: String(m.accent_color || "#e0231c"),
      })),
      theatres: tRes.rows.map((t) => ({
        id: Number(t.id),
        name: String(t.name),
        slug: String(t.slug),
        city: String(t.city),
        state: String(t.state),
      })),
    });
  } catch (err) {
    next(err);
  }
});
