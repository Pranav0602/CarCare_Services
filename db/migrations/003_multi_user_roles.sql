-- ============================================
-- 003_multi_user_roles.sql — multi-user platform (CUSTOMER / GARAGE_OWNER / ADMIN)
-- Idempotent, backward-compatible, additive. Safe to re-run.
-- Run AFTER 001_init.sql / 002: psql -f db/migrations/003_multi_user_roles.sql
-- ============================================

-- ---------- fixes to 001 ----------
-- garages.owner_id was NOT NULL ... ON DELETE SET NULL (contradiction): make nullable.
ALTER TABLE garages ALTER COLUMN owner_id DROP NOT NULL;

-- ---------- users ----------
ALTER TABLE users ADD COLUMN IF NOT EXISTS account_status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspension_reason TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='users_account_status_check') THEN
    ALTER TABLE users ADD CONSTRAINT users_account_status_check CHECK (account_status IN ('ACTIVE','SUSPENDED','DEACTIVATED'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_unique ON users (lower(email)) WHERE email IS NOT NULL;

-- ---------- garages ----------
ALTER TABLE garages ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20) NOT NULL DEFAULT 'PENDING';
ALTER TABLE garages ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS verified_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS is_accepting_orders BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS service_radius_km INT DEFAULT 10;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS commission_rate DECIMAL(5,2) NOT NULL DEFAULT 10.00;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS business_license_url TEXT;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS verification_docs TEXT[];
ALTER TABLE garages ADD COLUMN IF NOT EXISTS cover_image_url TEXT;
ALTER TABLE garages ADD COLUMN IF NOT EXISTS gallery_urls TEXT[];
ALTER TABLE garages ADD COLUMN IF NOT EXISTS city VARCHAR(100);

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='garages_verification_status_check') THEN
    ALTER TABLE garages ADD CONSTRAINT garages_verification_status_check CHECK (verification_status IN ('PENDING','APPROVED','REJECTED','SUSPENDED'));
  END IF;
END $$;

-- Backfill: previously verified garages stay approved.
UPDATE garages SET verification_status='APPROVED' WHERE is_verified = TRUE AND verification_status='PENDING';

-- ---------- service_requests ----------
ALTER TABLE service_requests ADD COLUMN IF NOT EXISTS cancelled_by_role VARCHAR(20);
ALTER TABLE service_requests ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;
ALTER TABLE service_requests ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMPTZ;
ALTER TABLE service_requests ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE service_requests ADD COLUMN IF NOT EXISTS assigned_garage_notes TEXT;
ALTER TABLE service_requests ADD COLUMN IF NOT EXISTS commission_amount DECIMAL(10,2);
ALTER TABLE service_requests ADD COLUMN IF NOT EXISTS payout_status VARCHAR(20) NOT NULL DEFAULT 'UNSETTLED';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='service_requests_payout_status_check') THEN
    ALTER TABLE service_requests ADD CONSTRAINT service_requests_payout_status_check CHECK (payout_status IN ('UNSETTLED','PENDING','PAID','HELD'));
  END IF;
END $$;

-- ---------- quotes ----------
ALTER TABLE quotes ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE quotes ADD COLUMN IF NOT EXISTS valid_until TIMESTAMPTZ;
ALTER TABLE quotes ADD COLUMN IF NOT EXISTS revision_count INT NOT NULL DEFAULT 0;

-- ---------- reviews ----------
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS garage_reply TEXT;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS garage_replied_at TIMESTAMPTZ;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT FALSE;

-- ---------- audit_logs ----------
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_role VARCHAR(20),
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID,
    metadata JSONB,
    ip_address VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs (created_at DESC);

-- ---------- platform_settings ----------
CREATE TABLE IF NOT EXISTS platform_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    key VARCHAR(100) NOT NULL UNIQUE,
    value TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO platform_settings (key, value) VALUES
  ('default_commission_rate','10.00'),
  ('request_expiry_minutes','30'),
  ('maintenance_banner',''),
  ('support_phone',''),
  ('support_email','')
ON CONFLICT (key) DO NOTHING;

-- ---------- garage stats trigger: INSERT/UPDATE/DELETE, hidden-aware, last-review reset ----------
CREATE OR REPLACE FUNCTION update_garage_stats() RETURNS TRIGGER AS $$
DECLARE
  target_garage_id UUID;
BEGIN
  target_garage_id := COALESCE(NEW.garage_id, OLD.garage_id);
  UPDATE garages g
  SET rating_avg = (SELECT CASE WHEN COUNT(*)=0 THEN NULL ELSE ROUND(AVG(rating)::numeric,2)::DECIMAL(3,2) END
                    FROM reviews WHERE garage_id = target_garage_id AND is_hidden = FALSE),
      total_reviews = (SELECT COUNT(*) FROM reviews WHERE garage_id = target_garage_id AND is_hidden = FALSE),
      updated_at = NOW()
  WHERE g.id = target_garage_id;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_garage_stats ON reviews;
CREATE TRIGGER trigger_update_garage_stats
    AFTER INSERT OR UPDATE OR DELETE ON reviews
    FOR EACH ROW EXECUTE FUNCTION update_garage_stats();
