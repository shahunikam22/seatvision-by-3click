-- SeatVision by 3click — Migration 003 (Supabase / PostgreSQL 15+)
-- BookMyShow-grade enhancements: Promo Codes, Movie Reviews, Cast & Rich Discovery Metadata

ALTER TABLE movies
  ADD COLUMN IF NOT EXISTS rating_avg NUMERIC(3, 1) NOT NULL DEFAULT 8.4,
  ADD COLUMN IF NOT EXISTS rating_votes INT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cast_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS formats_json JSONB NOT NULL DEFAULT '["2D","3D"]'::jsonb,
  ADD COLUMN IF NOT EXISTS tagline VARCHAR(240),
  ADD COLUMN IF NOT EXISTS is_featured BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS movie_reviews (
  id BIGSERIAL PRIMARY KEY,
  movie_id BIGINT NOT NULL REFERENCES movies (id) ON DELETE CASCADE,
  user_id BIGINT REFERENCES users (id) ON DELETE SET NULL,
  author_name VARCHAR(120) NOT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 10),
  headline VARCHAR(160) NOT NULL,
  comment TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_reviews_movie ON movie_reviews (movie_id, created_at DESC);

CREATE TABLE IF NOT EXISTS promo_codes (
  id BIGSERIAL PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  title VARCHAR(120) NOT NULL,
  description VARCHAR(300) NOT NULL,
  discount_type VARCHAR(12) NOT NULL CHECK (discount_type IN ('FLAT', 'PERCENT')),
  discount_value INT NOT NULL,
  min_order_paise INT NOT NULL DEFAULT 0,
  max_discount_paise INT NOT NULL DEFAULT 25000,
  valid_until TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_watchlist (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  movie_id BIGINT NOT NULL REFERENCES movies (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, movie_id)
);

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS promo_code VARCHAR(32);

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['movie_reviews', 'promo_codes', 'user_watchlist'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;
