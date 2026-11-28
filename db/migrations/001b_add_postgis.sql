-- ============================================
-- Run this once your PostgreSQL server has PostGIS installed
-- (e.g. `apt install postgresql-<version>-postgis-3` then restart the server).
-- Then re-run this file.
-- ============================================

CREATE EXTENSION IF NOT EXISTS postgis;

ALTER TABLE garages
  ADD COLUMN IF NOT EXISTS location GEOGRAPHY(POINT, 4326)
  GENERATED ALWAYS AS ((ST_SetSRID(ST_MakePoint(longitude, latitude), 4326))::geography) STORED;

CREATE INDEX IF NOT EXISTS garages_location_gist ON garages USING GIST (location);
