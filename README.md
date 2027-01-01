# CarCare_Services

AutoCare — Expo Router mobile app (`app/`, `src/`) + NestJS backend (`server/`).

## Demo accounts (local dev only)

Seeded by `server/scripts/seed-demo.ts` (`npm run seed:demo` in `server/`; idempotent, resets the demo garage to PENDING each run):

| Account | Identifier | Password |
|---|---|---|
| Demo Customer | +91 98765 43210 | `DemoPass123` |
| Demo Garage Partner | +91 98765 43211 | `DemoPass123` |
| Platform Admin | `ADMIN_EMAIL` from `server/.env` | `ADMIN_PASSWORD` from `server/.env` |

Demo garage **"Demo AutoWorks"** (28.6519, 77.1907, Karol Bagh, New Delhi) starts PENDING; approve it in the admin app (Garages → Pending) or via `npm run e2e:smoke`. The demo customer has a vehicle and a saved home address **with coordinates** (Connaught Place, 28.6315, 77.2167). Override phones/password with `DEMO_*` env vars. Never run demo seeds in production (`NODE_ENV=production` requires `ALLOW_DEMO_SEED=1`).

## Seeding workflow

```powershell
# 1. Postgres up, migrations applied in order (001, 001b, 002, 003, 004)
cd server
node scripts/apply-migration.cjs ../db/migrations/001_init.sql
node scripts/apply-migration.cjs ../db/migrations/001b_add_postgis.sql
node scripts/apply-migration.cjs ../db/migrations/002_add_customer_addresses.sql
node scripts/apply-migration.cjs ../db/migrations/003_multi_user_roles.sql
node scripts/apply-migration.cjs ../db/migrations/004_tracking_actor.sql
npm run db:check

# 2. Admin (ADMIN_PHONE / ADMIN_EMAIL / ADMIN_PASSWORD in server/.env)
npm run seed:admin

# 3. Demo customer + garage partner
npm run seed:demo

# 4. API + app
npm run build; node dist/main.js        # API on :3000
# (repo root) npx expo start
```

First admin sign-in goes through "Platform Admin" on the sign-in screen and forces a password change before any other API access. There is no public admin signup; further admins are provisioned from Admin → Users → Provision (or re-running the seed).

## End-to-end smoke test

With the API running and seeds applied:

```powershell
cd server
npm run e2e:smoke
```

Drives the full lifecycle (pending garage hidden/unbookable → admin approves → discovery → booking → accept → quote → approve → stages to COMPLETED → review → admin dashboard; reject flow; cross-role 403s) and exits non-zero on any failure.

## Google Maps / Geocoding (manual Google Cloud steps)

API keys are **not** committed — set them in env (see `.env.example`):

- `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` — Android (also feeds the `react-native-maps` plugin via `app.config.js`)
- `EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY` — iOS (enables `PROVIDER_GOOGLE` on iOS)
- `GOOGLE_GEOCODING_API_KEY` (server `.env`) — server-side geocoding proxy (`/geo/*`), IP-restricted

In Google Cloud Console: enable **Maps SDK for Android**, **Maps SDK for iOS**, and **Geocoding API**; restrict the Android key by package `com.anonymous.carcare` + SHA-1, the iOS key by bundle id, and the server key by IP. Rotate any previously committed key — treat it as exposed. Until keys are set, native flows fall back to on-device `expo-location` geocoding and web falls back to manual coordinates.

A development build is required for full map verification: `eas build --profile development` or `npx expo run:android` (Expo Go covers basic rendering only).

## Verification gates

```powershell
# frontend (repo root)
npx expo lint; npx tsc --noEmit; npm test

# backend (server/)
npm run typecheck; npm run lint; npm run build; npm test; npm run e2e:smoke
```