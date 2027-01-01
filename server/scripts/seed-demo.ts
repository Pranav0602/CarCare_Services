/**
 * Seed clearly-labelled DEMO accounts for local end-to-end testing (dev only).
 *
 * Creates (idempotent upserts — safe to re-run):
 *  - Demo Customer   (+91 98765 43210) with a vehicle + saved address WITH coordinates
 *  - Demo Garage Owner (+91 98765 43211) with a PENDING-verification garage near
 *    the customer, priced services attached
 *  - Catalog services the garage offers (insert-if-missing)
 *
 * The garage is reset to PENDING on every run so the admin approval step can
 * be re-tested. The Platform Admin is seeded separately: `npm run seed:admin`.
 *
 * Env overrides: DEMO_CUSTOMER_PHONE, DEMO_GARAGE_PHONE, DEMO_PASSWORD.
 * Refuses to run with NODE_ENV=production unless ALLOW_DEMO_SEED=1.
 *
 * Run: npm run seed:demo
 */
import { Pool } from 'pg';
import bcrypt from 'bcryptjs';

const CUSTOMER_PHONE = process.env.DEMO_CUSTOMER_PHONE?.trim() || '+919876543210';
const GARAGE_PHONE = process.env.DEMO_GARAGE_PHONE?.trim() || '+919876543211';
const PASSWORD = process.env.DEMO_PASSWORD?.trim() || 'DemoPass123';

const CUSTOMER_ADDRESS = {
  label: 'Home',
  addressLine1: 'Connaught Place, Block A',
  city: 'New Delhi',
  region: 'Delhi',
  postalCode: '110001',
  country: 'IN',
  latitude: 28.6315,
  longitude: 77.2167,
};

const GARAGE = {
  name: 'Demo AutoWorks',
  address: 'Karol Bagh, Ajmal Khan Road',
  city: 'New Delhi',
  latitude: 28.6519,
  longitude: 77.1907,
  phone: '+911141555501',
};

const CATALOG = [
  { name: 'General Service', category: 'Maintenance', basePrice: 1499, estimatedDurationMins: 60 },
  { name: 'Oil Change', category: 'Engine & Oil', basePrice: 999, estimatedDurationMins: 30 },
  { name: 'Brake Inspection', category: 'Brakes', basePrice: 799, estimatedDurationMins: 45 },
];

async function upsertUser(
  pool: Pool,
  opts: { phone: string; role: string; fullName: string; hash: string },
): Promise<string> {
  const found = await pool.query<{ id: string }>('SELECT id FROM users WHERE phone = $1 LIMIT 1', [opts.phone]);
  if (found.rows[0]) {
    await pool.query(
      "UPDATE users SET role=$2, full_name=$3, password_hash=$4, is_verified=TRUE, account_status='ACTIVE', must_change_password=FALSE, updated_at=NOW() WHERE id=$1",
      [found.rows[0].id, opts.role, opts.fullName, opts.hash],
    );
    return found.rows[0].id;
  }
  const inserted = await pool.query<{ id: string }>(
    "INSERT INTO users (phone, full_name, role, password_hash, is_verified, account_status, must_change_password) VALUES ($1,$2,$3,$4,TRUE,'ACTIVE',FALSE) RETURNING id",
    [opts.phone, opts.fullName, opts.role, opts.hash],
  );
  return inserted.rows[0].id;
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED !== '1') {
    console.error('seed-demo refuses to run in production without ALLOW_DEMO_SEED=1');
    process.exit(1);
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/car_services' });
  try {
    const hash = await bcrypt.hash(PASSWORD, 10);

    // --- demo customer + vehicle + address (with coordinates)
    const customerId = await upsertUser(pool, { phone: CUSTOMER_PHONE, role: 'CUSTOMER', fullName: 'Demo Customer', hash });
    const vehicle = await pool.query<{ id: string }>('SELECT id FROM vehicles WHERE user_id = $1 LIMIT 1', [customerId]);
    if (!vehicle.rows[0]) {
      await pool.query(
        "INSERT INTO vehicles (user_id, make, model, year, license_plate, fuel_type) VALUES ($1,'Maruti','Swift',2022,'DL01DEMO1','Petrol')",
        [customerId],
      );
    }
    await pool.query('UPDATE customer_addresses SET is_default = FALSE WHERE customer_id = $1', [customerId]);
    const addr = await pool.query<{ id: string }>(
      'SELECT id FROM customer_addresses WHERE customer_id = $1 AND label = $2 LIMIT 1',
      [customerId, CUSTOMER_ADDRESS.label],
    );
    if (addr.rows[0]) {
      await pool.query(
        'UPDATE customer_addresses SET address_line1=$2, city=$3, region=$4, postal_code=$5, country=$6, latitude=$7, longitude=$8, is_default=TRUE, updated_at=NOW() WHERE id=$1',
        [addr.rows[0].id, CUSTOMER_ADDRESS.addressLine1, CUSTOMER_ADDRESS.city, CUSTOMER_ADDRESS.region, CUSTOMER_ADDRESS.postalCode, CUSTOMER_ADDRESS.country, CUSTOMER_ADDRESS.latitude, CUSTOMER_ADDRESS.longitude],
      );
    } else {
      await pool.query(
        'INSERT INTO customer_addresses (customer_id, label, address_line1, city, region, postal_code, country, latitude, longitude, is_default) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE)',
        [customerId, CUSTOMER_ADDRESS.label, CUSTOMER_ADDRESS.addressLine1, CUSTOMER_ADDRESS.city, CUSTOMER_ADDRESS.region, CUSTOMER_ADDRESS.postalCode, CUSTOMER_ADDRESS.country, CUSTOMER_ADDRESS.latitude, CUSTOMER_ADDRESS.longitude],
      );
    }

    // --- demo garage owner + garage (PENDING verification)
    const ownerId = await upsertUser(pool, { phone: GARAGE_PHONE, role: 'GARAGE_OWNER', fullName: 'Demo Garage Owner', hash });
    let garageId: string;
    const existingGarage = await pool.query<{ id: string }>(
      'SELECT id FROM garages WHERE owner_id = $1 AND name = $2 LIMIT 1',
      [ownerId, GARAGE.name],
    );
    if (existingGarage.rows[0]) {
      garageId = existingGarage.rows[0].id;
      await pool.query(
        "UPDATE garages SET address=$2, city=$3, latitude=$4, longitude=$5, phone=$6, verification_status='PENDING', is_verified=FALSE, rejection_reason=NULL, is_accepting_orders=TRUE, fulfillment_type='GARAGE_DROPOFF', updated_at=NOW() WHERE id=$1",
        [garageId, GARAGE.address, GARAGE.city, GARAGE.latitude, GARAGE.longitude, GARAGE.phone],
      );
    } else {
      const inserted = await pool.query<{ id: string }>(
        "INSERT INTO garages (owner_id, name, address, city, latitude, longitude, phone, fulfillment_type, verification_status, is_verified, is_accepting_orders) VALUES ($1,$2,$3,$4,$5,$6,$7,'GARAGE_DROPOFF','PENDING',FALSE,TRUE) RETURNING id",
        [ownerId, GARAGE.name, GARAGE.address, GARAGE.city, GARAGE.latitude, GARAGE.longitude, GARAGE.phone],
      );
      garageId = inserted.rows[0].id;
    }

    // --- catalog + garage services
    for (const svc of CATALOG) {
      let catalogId: string;
      const found = await pool.query<{ id: string }>('SELECT id FROM services_catalog WHERE name = $1 LIMIT 1', [svc.name]);
      if (found.rows[0]) {
        catalogId = found.rows[0].id;
      } else {
        const inserted = await pool.query<{ id: string }>(
          'INSERT INTO services_catalog (name, category) VALUES ($1,$2) RETURNING id',
          [svc.name, svc.category],
        );
        catalogId = inserted.rows[0].id;
      }
      await pool.query(
        `INSERT INTO garage_services (garage_id, service_id, base_price, estimated_duration_mins, is_available)
         VALUES ($1,$2,$3,$4,TRUE)
         ON CONFLICT (garage_id, service_id) DO UPDATE SET base_price=EXCLUDED.base_price, estimated_duration_mins=EXCLUDED.estimated_duration_mins, is_available=TRUE`,
        [garageId, catalogId, svc.basePrice, svc.estimatedDurationMins],
      );
    }

    console.log([
      '',
      'Demo seed complete (dev accounts — do not use in production):',
      `  Customer      phone=${CUSTOMER_PHONE} password=${PASSWORD}`,
      `  Garage owner  phone=${GARAGE_PHONE} password=${PASSWORD}`,
      `  Garage        "${GARAGE.name}" (${garageId}) at ${GARAGE.latitude},${GARAGE.longitude} — PENDING verification`,
      `  Customer addr "${CUSTOMER_ADDRESS.addressLine1}, ${CUSTOMER_ADDRESS.city}" at ${CUSTOMER_ADDRESS.latitude},${CUSTOMER_ADDRESS.longitude}`,
      '  Platform Admin: run `npm run seed:admin` (uses ADMIN_* from server/.env), then approve the garage in the admin app.',
      '',
    ].join('\n'));
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('seed-demo failed:', (err as Error)?.message || err);
  process.exit(1);
});
