-- SeatVision by 3click — Migration 002 (Supabase / PostgreSQL 15+)
-- Bookings, Payments, Webhooks, Splits, Refunds, Tickets, Waitlist, MIS & Advanced Tables
-- Security note: NEVER store card numbers, CVVs, expiry dates, or UPI PINs in any column.

CREATE TABLE IF NOT EXISTS bookings (
  id BIGSERIAL PRIMARY KEY,
  booking_code VARCHAR(24) NOT NULL UNIQUE,
  user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  show_id BIGINT NOT NULL REFERENCES shows (id) ON DELETE RESTRICT,
  theatre_id BIGINT NOT NULL REFERENCES theatres (id) ON DELETE RESTRICT,
  owner_id BIGINT NOT NULL REFERENCES owner_profiles (id) ON DELETE RESTRICT,
  booking_type VARCHAR(20) NOT NULL DEFAULT 'SINGLE' CHECK (booking_type IN ('SINGLE', 'GROUP_SPLIT')),
  status VARCHAR(25) NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (status IN (
    'PENDING_PAYMENT',
    'CONFIRMED',
    'CANCELLED',
    'EXPIRED',
    'REFUND_PENDING',
    'REFUNDED',
    'PARTIALLY_REFUNDED'
  )),
  seats_subtotal_paise INT NOT NULL DEFAULT 0,
  food_subtotal_paise INT NOT NULL DEFAULT 0,
  convenience_fee_paise INT NOT NULL DEFAULT 0,
  tax_paise INT NOT NULL DEFAULT 0,
  discount_paise INT NOT NULL DEFAULT 0,
  total_paise INT NOT NULL DEFAULT 0,
  commission_paise INT NOT NULL DEFAULT 0,
  owner_share_paise INT NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ,
  confirmed_at TIMESTAMPTZ,
  cancelled_at TIMESTAMPTZ,
  cancellation_reason VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_bookings_owner_status ON bookings (owner_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_bookings_show_status ON bookings (show_id, status);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_inventory_booking'
  ) THEN
    ALTER TABLE show_seat_inventory
      ADD CONSTRAINT fk_inventory_booking FOREIGN KEY (booking_id) REFERENCES bookings (id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS booking_seats (
  id BIGSERIAL PRIMARY KEY,
  booking_id BIGINT NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  show_id BIGINT NOT NULL REFERENCES shows (id) ON DELETE CASCADE,
  seat_id BIGINT NOT NULL REFERENCES seats (id) ON DELETE RESTRICT,
  unit_price_paise INT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'CANCELLED')),
  UNIQUE (booking_id, seat_id)
);
CREATE INDEX IF NOT EXISTS idx_booking_seats_show ON booking_seats (show_id, seat_id);

CREATE TABLE IF NOT EXISTS booking_food_items (
  id BIGSERIAL PRIMARY KEY,
  booking_id BIGINT NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  food_item_id BIGINT NOT NULL REFERENCES food_items (id) ON DELETE RESTRICT,
  quantity INT NOT NULL DEFAULT 1,
  unit_price_paise INT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_booking_food_booking ON booking_food_items (booking_id);

CREATE TABLE IF NOT EXISTS group_split_shares (
  id BIGSERIAL PRIMARY KEY,
  booking_id BIGINT NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  member_name VARCHAR(120) NOT NULL,
  member_email VARCHAR(191) NOT NULL,
  seat_count INT NOT NULL DEFAULT 1,
  share_amount_paise INT NOT NULL,
  invite_token CHAR(48) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'EXPIRED', 'REFUNDED')),
  paid_by_user_id BIGINT REFERENCES users (id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_split_shares_booking ON group_split_shares (booking_id, status);

CREATE TABLE IF NOT EXISTS payments (
  id BIGSERIAL PRIMARY KEY,
  booking_id BIGINT NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  split_share_id BIGINT REFERENCES group_split_shares (id) ON DELETE SET NULL,
  idempotency_key VARCHAR(80) NOT NULL UNIQUE,
  razorpay_order_id VARCHAR(80) NOT NULL UNIQUE,
  razorpay_payment_id VARCHAR(80) UNIQUE,
  method_label VARCHAR(40),
  amount_paise INT NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'INR',
  status VARCHAR(25) NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED', 'AUTHORIZED', 'CAPTURED', 'FAILED', 'LATE_CAPTURED', 'REFUNDED')),
  signature_verified BOOLEAN NOT NULL DEFAULT FALSE,
  safe_gateway_meta JSONB,
  failure_reason VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments (booking_id, status);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id BIGSERIAL PRIMARY KEY,
  event_id VARCHAR(120) NOT NULL UNIQUE,
  event_type VARCHAR(80) NOT NULL,
  signature_valid BOOLEAN NOT NULL DEFAULT FALSE,
  processing_status VARCHAR(25) NOT NULL DEFAULT 'RECEIVED' CHECK (processing_status IN ('RECEIVED', 'PROCESSED', 'IGNORED_DUPLICATE', 'FAILED')),
  payload_redacted JSONB NOT NULL,
  error_message VARCHAR(500),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_webhook_type_status ON payment_webhook_events (event_type, processing_status);

CREATE TABLE IF NOT EXISTS payout_transfers (
  id BIGSERIAL PRIMARY KEY,
  payment_id BIGINT NOT NULL REFERENCES payments (id) ON DELETE RESTRICT,
  owner_id BIGINT NOT NULL REFERENCES owner_profiles (id) ON DELETE RESTRICT,
  booking_id BIGINT NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  mode VARCHAR(25) NOT NULL DEFAULT 'SIMULATED_SPLIT' CHECK (mode IN ('RAZORPAY_ROUTE', 'SIMULATED_SPLIT')),
  transfer_ref VARCHAR(100) NOT NULL UNIQUE,
  gross_paise INT NOT NULL,
  commission_paise INT NOT NULL,
  net_owner_paise INT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SETTLED', 'REVERSED', 'FAILED')),
  settled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payout_owner_status ON payout_transfers (owner_id, status, created_at);

CREATE TABLE IF NOT EXISTS refunds (
  id BIGSERIAL PRIMARY KEY,
  booking_id BIGINT NOT NULL REFERENCES bookings (id) ON DELETE RESTRICT,
  payment_id BIGINT NOT NULL REFERENCES payments (id) ON DELETE RESTRICT,
  razorpay_refund_id VARCHAR(80),
  mode VARCHAR(25) NOT NULL DEFAULT 'SIMULATED_REFUND' CHECK (mode IN ('RAZORPAY_TEST', 'SIMULATED_REFUND')),
  amount_paise INT NOT NULL,
  reason VARCHAR(300) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'INITIATED' CHECK (status IN ('INITIATED', 'PROCESSED', 'FAILED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_refunds_booking ON refunds (booking_id);
CREATE INDEX IF NOT EXISTS idx_refunds_payment ON refunds (payment_id);

CREATE TABLE IF NOT EXISTS tickets (
  id BIGSERIAL PRIMARY KEY,
  booking_id BIGINT NOT NULL UNIQUE REFERENCES bookings (id) ON DELETE CASCADE,
  ticket_code VARCHAR(32) NOT NULL UNIQUE,
  qr_payload_signed TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scanned_at TIMESTAMPTZ,
  is_valid BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS waitlist_entries (
  id BIGSERIAL PRIMARY KEY,
  show_id BIGINT NOT NULL REFERENCES shows (id) ON DELETE CASCADE,
  user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  seat_count INT NOT NULL DEFAULT 1,
  preferred_category VARCHAR(20) NOT NULL DEFAULT 'ANY' CHECK (preferred_category IN ('ANY', 'STANDARD', 'PRIME', 'RECLINER', 'VIP')),
  require_wheelchair BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(20) NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'OFFERED', 'CONVERTED', 'EXPIRED', 'CANCELLED')),
  offered_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_waitlist_show_queue ON waitlist_entries (show_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_waitlist_user ON waitlist_entries (user_id, status);

CREATE TABLE IF NOT EXISTS demand_forecasts (
  id BIGSERIAL PRIMARY KEY,
  show_id BIGINT NOT NULL REFERENCES shows (id) ON DELETE CASCADE,
  predicted_occupancy_pct NUMERIC(5, 2) NOT NULL,
  predicted_revenue_paise INT NOT NULL,
  confidence_score NUMERIC(4, 2) NOT NULL,
  demand_band VARCHAR(20) NOT NULL CHECK (demand_band IN ('LOW', 'MEDIUM', 'HIGH', 'SELLOUT_RISK')),
  factor_breakdown JSONB NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_forecasts_show_time ON demand_forecasts (show_id, generated_at);

CREATE TABLE IF NOT EXISTS price_suggestions (
  id BIGSERIAL PRIMARY KEY,
  show_id BIGINT NOT NULL REFERENCES shows (id) ON DELETE CASCADE,
  owner_id BIGINT NOT NULL REFERENCES owner_profiles (id) ON DELETE CASCADE,
  current_base_price_paise INT NOT NULL,
  suggested_base_price_paise INT NOT NULL,
  change_pct NUMERIC(5, 2) NOT NULL,
  rationale VARCHAR(500) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED')),
  reviewed_by BIGINT REFERENCES users (id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_price_suggestions_owner_status ON price_suggestions (owner_id, status, created_at);
CREATE INDEX IF NOT EXISTS idx_price_suggestions_show ON price_suggestions (show_id);

CREATE TABLE IF NOT EXISTS user_comfort_profiles (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  consent_given BOOLEAN NOT NULL DEFAULT FALSE,
  consent_at TIMESTAMPTZ,
  preferred_zone VARCHAR(12) NOT NULL DEFAULT 'CENTER' CHECK (preferred_zone IN ('FRONT', 'CENTER', 'BACK')),
  prefer_aisle BOOLEAN NOT NULL DEFAULT FALSE,
  prefer_wheelchair BOOLEAN NOT NULL DEFAULT FALSE,
  prefer_low_climb BOOLEAN NOT NULL DEFAULT FALSE,
  prefer_reduced_motion BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_language CHAR(2) NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'mr')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS booking_rooms (
  id BIGSERIAL PRIMARY KEY,
  room_code VARCHAR(16) NOT NULL UNIQUE,
  host_user_id BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  show_id BIGINT NOT NULL REFERENCES shows (id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'LOCKED', 'CLOSED')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_booking_rooms_show ON booking_rooms (show_id, status);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_user_id BIGINT REFERENCES users (id) ON DELETE SET NULL,
  actor_role VARCHAR(20) NOT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id BIGINT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_logs (actor_user_id, created_at);

-- Enable Row Level Security on all tables so Supabase's public publishable key
-- cannot directly read/write private tables without explicit policies.
-- The SeatVision Express backend connects via the privileged Postgres DATABASE_URL.
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users','refresh_tokens','owner_profiles','theatres','screens','seats','movies',
    'shows','show_seat_inventory','food_items','bookings','booking_seats',
    'booking_food_items','group_split_shares','payments','payment_webhook_events',
    'payout_transfers','refunds','tickets','waitlist_entries','demand_forecasts',
    'price_suggestions','user_comfort_profiles','booking_rooms','audit_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
  END LOOP;
END $$;
