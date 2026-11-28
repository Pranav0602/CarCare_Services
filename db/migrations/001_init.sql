-- ============================================
-- Car Care & Garage Service Platform
-- Initial migration: PostgreSQL 15+ with PostGIS
-- Run: psql -U <user> -d <db> -f db/migrations/001_init.sql
-- ============================================

-- ---------------- users ----------------
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    phone VARCHAR(20) UNIQUE,
    email VARCHAR(255),
    full_name VARCHAR(255) NOT NULL DEFAULT '',
    avatar_url TEXT,
    role VARCHAR(20) NOT NULL DEFAULT 'CUSTOMER'
        CHECK (role IN ('CUSTOMER', 'GARAGE_OWNER', 'ADMIN')),
    password_hash TEXT,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_users_phone ON users (phone);
CREATE INDEX idx_users_role ON users (role);

-- ---------------- vehicles ----------------
CREATE TABLE vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    make VARCHAR(100),
    model VARCHAR(100),
    year INT,
    license_plate VARCHAR(20),
    fuel_type VARCHAR(20),
    vin VARCHAR(17),
    mileage INT DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enforces at most one vehicle per user when a license plate is present.
CREATE UNIQUE INDEX idx_vehicles_user_license_plate ON vehicles (user_id, license_plate) WHERE license_plate IS NOT NULL;

CREATE INDEX idx_vehicles_user ON vehicles (user_id);

-- ---------------- enum types ----------------
CREATE TYPE service_status AS ENUM (
    'PENDING', 'QUOTED', 'ACCEPTED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED'
);
CREATE TYPE service_type AS ENUM ('PACKAGE', 'CUSTOM_DIAGNOSTIC');
CREATE TYPE quote_status AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- ---------------- garages ----------------
-- NOTE: `location` is generated from latitude/longitude so clients always keep
-- the two columns in sync: INSERT ... latitude/longitude OR location (expression is generated).
CREATE TABLE garages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES users (id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    phone VARCHAR(20),
    address TEXT,
    rating_avg DECIMAL(3,2),
    total_reviews INT NOT NULL DEFAULT 0,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    operating_hours JSONB,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    -- The `location` geography column is added by the DO block below when PostGIS is installed.
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Verified garages partial index
CREATE INDEX garages_verified_partial_idx ON garages (is_verified) WHERE is_verified;

-- PostGIS is optional: the migration installs it when the server ships it, and
-- otherwise falls back to latitude/longitude queries (see 001b_add_postgis.sql).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'postgis') THEN
    BEGIN
      EXECUTE 'CREATE EXTENSION IF NOT EXISTS postgis';
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Could not install postgis extension: %', SQLERRM;
    END;
  END IF;

  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'geography') THEN
    -- PostGIS present: attach the spatial geography column + GIST index.
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'garages' AND column_name = 'location') THEN
      ALTER TABLE garages
        ADD COLUMN location GEOGRAPHY(POINT, 4326)
        GENERATED ALWAYS AS ((ST_SetSRID(ST_MakePoint(longitude, latitude), 4326))::geography) STORED;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE tablename = 'garages' AND indexdef LIKE '%USING GIST%location%') THEN
      CREATE INDEX garages_location_gist ON garages USING GIST (location);
    END IF;
  ELSE
    RAISE NOTICE 'PostGIS is not available on this server; latitude/longitude fallback queries are enabled.';
  END IF;
END $$;

-- ---------------- services_catalog ----------------
CREATE TABLE services_catalog (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    category VARCHAR(50),
    description TEXT,
    icon_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------- garage_services ----------------
CREATE TABLE garage_services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    garage_id UUID NOT NULL REFERENCES garages (id) ON DELETE CASCADE,
    service_id UUID NOT NULL REFERENCES services_catalog (id) ON DELETE CASCADE,
    base_price DECIMAL(10,2),
    estimated_duration_mins INT,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (garage_id, service_id)
);

CREATE INDEX idx_garage_services_garage ON garage_services (garage_id);

-- ---------------- service_requests ----------------
CREATE TABLE service_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    garage_id UUID NOT NULL REFERENCES garages (id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL REFERENCES vehicles (id) ON DELETE CASCADE,
    status service_status NOT NULL DEFAULT 'PENDING',
    service_type service_type NOT NULL DEFAULT 'PACKAGE',
    service_package VARCHAR(100),
    notes TEXT,
    issue_images TEXT[],
    schedule_date TIMESTAMPTZ,
    total_amount DECIMAL(10,2),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_service_requests_customer ON service_requests (customer_id);
CREATE INDEX idx_service_requests_garage ON service_requests (garage_id);
CREATE INDEX idx_service_requests_status ON service_requests (status);
CREATE INDEX idx_service_requests_created ON service_requests (created_at);

-- ---------------- quotes ----------------
-- items JSONB: [{ description: string, qty: number, unit_price: number }]
CREATE TABLE quotes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_request_id UUID NOT NULL REFERENCES service_requests (id) ON DELETE CASCADE,
    garage_id UUID NOT NULL REFERENCES garages (id) ON DELETE CASCADE,
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    tax DECIMAL(10,2) DEFAULT 0,
    total DECIMAL(10,2),
    status quote_status NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX quotes_one_per_request ON quotes (service_request_id);

-- ---------------- service_tracking_logs ----------------
CREATE TABLE service_tracking_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_request_id UUID NOT NULL REFERENCES service_requests (id) ON DELETE CASCADE,
    stage_name VARCHAR(100) NOT NULL,
    remarks TEXT,
    media_urls TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_tracking_logs_request ON service_tracking_logs (service_request_id);

-- ---------------- reviews ----------------
CREATE TABLE reviews (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_request_id UUID NOT NULL REFERENCES service_requests (id) ON DELETE CASCADE,
    garage_id UUID NOT NULL REFERENCES garages (id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (service_request_id)
);

CREATE INDEX idx_reviews_garage ON reviews (garage_id);

-- Keep garages.rating_avg / total_reviews fresh on every review insert.
CREATE OR REPLACE FUNCTION update_garage_stats() RETURNS TRIGGER AS $$
BEGIN
    UPDATE garages g
    SET rating_avg = COALESCE(r.avg_rating, 0)::DECIMAL(3,2),
        total_reviews = COALESCE(r.review_count, 0),
        updated_at = NOW()
    FROM (
        SELECT garage_id,
               ROUND(AVG(rating)::numeric, 2) AS avg_rating,
               COUNT(*) AS review_count
        FROM reviews
        GROUP BY garage_id
    ) r
    WHERE g.id = r.garage_id;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_garage_stats
    AFTER INSERT ON reviews
    FOR EACH ROW EXECUTE FUNCTION update_garage_stats();

-- ---------------- service_messages (direct chat between customer and garage) ----------------
CREATE TABLE service_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    service_request_id UUID NOT NULL REFERENCES service_requests (id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    sender_role VARCHAR(20) NOT NULL CHECK (sender_role IN ('CUSTOMER', 'GARAGE_OWNER', 'ADMIN')),
    content TEXT NOT NULL,
    media_urls TEXT[],
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_service_messages_request ON service_messages (service_request_id);
CREATE INDEX idx_service_messages_unread ON service_messages (is_read) WHERE NOT is_read;

-- ---------------- helper views (optional reads) ----------------
CREATE OR REPLACE VIEW active_requests AS
SELECT sr.*, g.name AS garage_name, g.address AS garage_address,
       u.phone AS customer_phone
FROM service_requests sr
JOIN garages g ON g.id = sr.garage_id
JOIN users u ON u.id = sr.customer_id
WHERE sr.status <> 'CANCELLED';
