-- ============================================
-- Migration 002: customer saved addresses + garage fulfillment + request address
-- Safe / backward-compatible: only additive changes; uses IF NOT EXISTS.
-- Run AFTER db/migrations/001_init.sql.
-- ============================================

-- ---------------- customer_addresses ----------------
CREATE TABLE IF NOT EXISTS customer_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    label VARCHAR(100) NOT NULL DEFAULT 'Home',
    recipient_name VARCHAR(255),
    phone VARCHAR(20),
    address_line1 VARCHAR(255) NOT NULL,
    address_line2 VARCHAR(255),
    city VARCHAR(100) NOT NULL,
    region VARCHAR(100),
    postal_code VARCHAR(20),
    country VARCHAR(100) NOT NULL DEFAULT 'US',
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    delivery_instructions TEXT,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer ON customer_addresses (customer_id);

-- At most one default address per customer.
CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_addresses_one_default
    ON customer_addresses (customer_id)
    WHERE is_default;

-- ---------------- garages.fulfillment_type ----------------
-- GARAGE_DROPOFF: customer brings vehicle to the garage address (default; backward compatible).
-- MOBILE_SERVICE: garage comes to a customer-provided service address.
ALTER TABLE garages
    ADD COLUMN IF NOT EXISTS fulfillment_type VARCHAR(20) NOT NULL DEFAULT 'GARAGE_DROPOFF';

-- ---------------- service_requests.address_id ----------------
ALTER TABLE service_requests
    ADD COLUMN IF NOT EXISTS address_id UUID REFERENCES customer_addresses (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_service_requests_address ON service_requests (address_id);
