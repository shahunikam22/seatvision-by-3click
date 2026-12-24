-- SeatVision by 3click — Migration 001 (Supabase / PostgreSQL 15+)
-- Core Identity, Theatres, 3D Seats, Movies, Shows & Food Items

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE IF NOT EXISTS schema_migrations (
  id SERIAL PRIMARY KEY,
  filename VARCHAR(255) NOT NULL UNIQUE,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(191) NOT NULL UNIQUE,
  phone VARCHAR(20),
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER' CHECK (role IN ('CUSTOMER', 'OWNER', 'ADMIN')),
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'SUSPENDED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_role_status ON users (role, status);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires ON refresh_tokens (expires_at);

CREATE TABLE IF NOT EXISTS owner_profiles (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  business_name VARCHAR(160) NOT NULL,
  gst_number VARCHAR(30),
  approval_status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  approved_by BIGINT REFERENCES users (id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejection_reason VARCHAR(500),
  payout_mode VARCHAR(20) NOT NULL DEFAULT 'SIMULATED' CHECK (payout_mode IN ('ROUTE', 'SIMULATED')),
  razorpay_account_id VARCHAR(80),
  account_holder_label VARCHAR(120),
  bank_last4 CHAR(4),
  kyc_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_owner_profiles_approval ON owner_profiles (approval_status);

CREATE TABLE IF NOT EXISTS theatres (
  id BIGSERIAL PRIMARY KEY,
  owner_id BIGINT NOT NULL REFERENCES owner_profiles (id) ON DELETE CASCADE,
  name VARCHAR(160) NOT NULL,
  slug VARCHAR(180) NOT NULL UNIQUE,
  city VARCHAR(80) NOT NULL,
  state VARCHAR(80) NOT NULL,
  address VARCHAR(300) NOT NULL,
  latitude NUMERIC(10, 7),
  longitude NUMERIC(10, 7),
  amenities_json JSONB,
  approval_status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  approved_by BIGINT REFERENCES users (id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  rejection_reason VARCHAR(500),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_theatres_owner ON theatres (owner_id);
CREATE INDEX IF NOT EXISTS idx_theatres_city_approval ON theatres (city, approval_status, is_active);

CREATE TABLE IF NOT EXISTS screens (
  id BIGSERIAL PRIMARY KEY,
  theatre_id BIGINT NOT NULL REFERENCES theatres (id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  screen_format VARCHAR(25) NOT NULL DEFAULT '2D' CHECK (screen_format IN ('2D', '3D', 'LARGE_FORMAT', 'SPATIAL_AUDIO')),
  screen_width_m NUMERIC(5, 2) NOT NULL DEFAULT 14.00,
  screen_height_m NUMERIC(5, 2) NOT NULL DEFAULT 6.00,
  screen_distance_m NUMERIC(5, 2) NOT NULL DEFAULT 5.50,
  rake_angle_deg NUMERIC(4, 2) NOT NULL DEFAULT 12.00,
  curve_radius_m NUMERIC(6, 2) NOT NULL DEFAULT 32.00,
  layout_config JSONB NOT NULL,
  total_seats INT NOT NULL DEFAULT 0,
  layout_version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (theatre_id, name)
);

CREATE TABLE IF NOT EXISTS seats (
  id BIGSERIAL PRIMARY KEY,
  screen_id BIGINT NOT NULL REFERENCES screens (id) ON DELETE CASCADE,
  row_label VARCHAR(4) NOT NULL,
  seat_number INT NOT NULL,
  seat_code VARCHAR(12) NOT NULL,
  category VARCHAR(20) NOT NULL DEFAULT 'STANDARD' CHECK (category IN ('STANDARD', 'PRIME', 'RECLINER', 'VIP')),
  price_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.00,
  pos_x NUMERIC(6, 3) NOT NULL DEFAULT 0.000,
  pos_y NUMERIC(6, 3) NOT NULL DEFAULT 0.000,
  pos_z NUMERIC(6, 3) NOT NULL DEFAULT 0.000,
  rot_y NUMERIC(6, 4) NOT NULL DEFAULT 0.0000,
  is_wheelchair BOOLEAN NOT NULL DEFAULT FALSE,
  is_companion BOOLEAN NOT NULL DEFAULT FALSE,
  is_aisle BOOLEAN NOT NULL DEFAULT FALSE,
  is_low_climb BOOLEAN NOT NULL DEFAULT FALSE,
  view_score NUMERIC(3, 1) NOT NULL DEFAULT 5.0,
  sightline_score NUMERIC(3, 1) NOT NULL DEFAULT 5.0,
  acoustic_score NUMERIC(3, 1) NOT NULL DEFAULT 5.0,
  distance_score NUMERIC(3, 1) NOT NULL DEFAULT 5.0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (screen_id, seat_code)
);
CREATE INDEX IF NOT EXISTS idx_seats_screen_category ON seats (screen_id, category, is_active);

CREATE TABLE IF NOT EXISTS movies (
  id BIGSERIAL PRIMARY KEY,
  created_by_owner_id BIGINT REFERENCES owner_profiles (id) ON DELETE SET NULL,
  title VARCHAR(180) NOT NULL,
  slug VARCHAR(200) NOT NULL UNIQUE,
  synopsis TEXT NOT NULL,
  language VARCHAR(50) NOT NULL,
  genre VARCHAR(80) NOT NULL,
  certification VARCHAR(12) NOT NULL DEFAULT 'UA',
  duration_min INT NOT NULL,
  release_date DATE NOT NULL,
  poster_url VARCHAR(400),
  trailer_embed_url VARCHAR(400),
  accent_color CHAR(7) NOT NULL DEFAULT '#e0231c',
  status VARCHAR(20) NOT NULL DEFAULT 'NOW_SHOWING' CHECK (status IN ('NOW_SHOWING', 'UPCOMING', 'ARCHIVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_movies_status_lang ON movies (status, language);
CREATE INDEX IF NOT EXISTS idx_movies_owner ON movies (created_by_owner_id);

CREATE TABLE IF NOT EXISTS shows (
  id BIGSERIAL PRIMARY KEY,
  theatre_id BIGINT NOT NULL REFERENCES theatres (id) ON DELETE CASCADE,
  screen_id BIGINT NOT NULL REFERENCES screens (id) ON DELETE CASCADE,
  movie_id BIGINT NOT NULL REFERENCES movies (id) ON DELETE RESTRICT,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  base_price_paise INT NOT NULL,
  category_prices_paise JSONB,
  status VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'CANCELLED', 'COMPLETED')),
  sales_cutoff_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shows_screen_time ON shows (screen_id, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_shows_movie_time ON shows (movie_id, start_time, status);
CREATE INDEX IF NOT EXISTS idx_shows_theatre_time ON shows (theatre_id, start_time, status);

CREATE TABLE IF NOT EXISTS show_seat_inventory (
  id BIGSERIAL PRIMARY KEY,
  show_id BIGINT NOT NULL REFERENCES shows (id) ON DELETE CASCADE,
  seat_id BIGINT NOT NULL REFERENCES seats (id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'LOCKED', 'BOOKED', 'BLOCKED')),
  lock_token CHAR(36),
  locked_by_user_id BIGINT REFERENCES users (id) ON DELETE SET NULL,
  lock_expires_at TIMESTAMPTZ,
  booking_id BIGINT,
  effective_price_paise INT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (show_id, seat_id)
);
CREATE INDEX IF NOT EXISTS idx_inventory_status_expiry ON show_seat_inventory (status, lock_expires_at);
CREATE INDEX IF NOT EXISTS idx_inventory_lock_token ON show_seat_inventory (lock_token);

CREATE TABLE IF NOT EXISTS food_items (
  id BIGSERIAL PRIMARY KEY,
  theatre_id BIGINT NOT NULL REFERENCES theatres (id) ON DELETE CASCADE,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(240),
  category VARCHAR(50) NOT NULL,
  price_paise INT NOT NULL,
  is_veg BOOLEAN NOT NULL DEFAULT TRUE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_food_theatre_avail ON food_items (theatre_id, is_available);
