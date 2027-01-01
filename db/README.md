# Car Care & Garage Service — Database

## Environment
- PostgreSQL 15+ with the **PostGIS** extension (`CREATE EXTENSION IF NOT EXISTS postgis;`).
- Drizzle ORM is used in the backend (`server/src/infra/database`); the GIST spatial index
  is created by the SQL migration below and queried with raw PostGIS SQL (see the spatial
  query spec in `../../spec/03_spatial_query.sql` if present, otherwise `server/src/garages/garages.service.ts`).

## Setup
1. Create the database if missing: `createdb car_care`
2. Run **all** migrations in order (001 → 002 → 003). Applying only 001 leaves the
   `users` table without the 003 columns (`account_status`, `must_change_password`, …)
   that the server selects on every OTP/login lookup, so auth fails at runtime.
   The server also fails fast at startup if required columns are missing.
   ```sh
   psql -U <user> -d car_care -f db/migrations/001_init.sql
   psql -U <user> -d car_care -f db/migrations/002_add_customer_addresses.sql
   psql -U <user> -d car_care -f db/migrations/003_multi_user_roles.sql
   ```
   (or, from `server/`, the helper that applies one file: `node scripts/apply-migration.cjs ../db/migrations/003_multi_user_roles.sql` — repeat per file; 002/003 are idempotent)
3. Verify the state:
   ```sh
   # via the backend's helper scripts (run from server/):
   node scripts/apply-migration.cjs ../db/migrations/003_multi_user_roles.sql   # apply one migration (idempotent)
   node scripts/db-schema.cjs        # tables, enums, indexes, location column, required users columns (exits non-zero if columns are missing)
   ```

## PostGIS status (verified)

Run `node scripts/db-spatial-check.cjs` from `server/` (from the repo root):
- `CREATE EXTENSION postgis` is installed and the `geography` type exists.
- `garages.location GEOGRAPHY(POINT,4326)` column exists; index
  `garages_location_gist ON public.garages USING gist (location)` is active.
- The spec's spatial query (`ST_DWithin` + `ORDER BY ST_Distance`) executes
  successfully (returns 0 rows — no garages seeded yet).

With PostGIS active, `server/src/garages/garages.service.ts` uses the spatial path.

## PostGIS not available (fallback)

If the server does not ship PostGIS: the migration notices and creates no
`location` column; the backend falls back to Haversine distance on
`garages.latitude`/`garages.longitude` (`searchNearbyFallback`).
To enable the real spatial path later: install PostGIS, then run
`db/migrations/001b_add_postgis.sql` and restart the backend.

## Notes
- `garages.location` is a generated geography(POINT, 4326) column computed from
  `latitude` / `longitude`; insert with either column.
- The GIST index on `location` makes `ST_DWithin(...)` + `ORDER BY ST_Distance(...)` instant
  at city scale; add `AND g.is_verified = TRUE`.
- `service_status` enum: `PENDING | QUOTED | ACCEPTED | IN_PROGRESS | READY | COMPLETED | CANCELLED`.
- `quotes.items` JSONB shape: `[{ description: string, qty: number, unit_price: number }]`.
- `reviews` trigger (`trigger_update_garage_stats`) keeps `garages.rating_avg` / `total_reviews`.
- Optional convenience view: `active_requests`.
