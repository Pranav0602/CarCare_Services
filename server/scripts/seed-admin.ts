/**
 * Seed the initial ADMIN account (idempotent).
 *
 * Env: ADMIN_PHONE (+91… optional), ADMIN_EMAIL, ADMIN_PASSWORD (required), ADMIN_NAME (optional)
 * Run:  npx tsx scripts/seed-admin.ts        (or: bunx tsx scripts/seed-admin.ts)
 * Admins have NO public signup — this script (or POST /admin/users from an existing admin)
 * is the only way to provision ADMIN accounts.
 */
import { Pool } from 'pg';
import bcrypt from 'bcryptjs';

async function main(): Promise<void> {
  const password = process.env.ADMIN_PASSWORD;
  if (!password || password.length < 8) {
    console.error('ADMIN_PASSWORD is required and must be at least 8 characters');
    process.exit(1);
  }
  const phone = process.env.ADMIN_PHONE?.trim() || null;
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase() || null;
  if (!phone && !email) {
    console.error('Set ADMIN_PHONE and/or ADMIN_EMAIL');
    process.exit(1);
  }
  const name = process.env.ADMIN_NAME?.trim() || 'Platform Admin';
  const pool = new Pool({ connectionString: process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/car_services' });
  try {
    const existing = await pool.query<{ id: string }>(
      'SELECT id FROM users WHERE ($1 IS NOT NULL AND phone = $1) OR ($2 IS NOT NULL AND lower(email) = $2) LIMIT 1',
      [phone, email],
    );
    const hash = await bcrypt.hash(password, 10);
    if (existing.rows[0]) {
      await pool.query(
        "UPDATE users SET role='ADMIN', password_hash=$1, must_change_password=TRUE, account_status='ACTIVE', updated_at=NOW() WHERE id=$2",
        [hash, existing.rows[0].id],
      );
      console.log(`Updated existing user ${existing.rows[0].id} to ADMIN (password reset, must_change_password=true)`);
    } else {
      const inserted = await pool.query<{ id: string }>(
        "INSERT INTO users (phone, email, full_name, role, password_hash, is_verified, account_status, must_change_password) VALUES ($1,$2,$3,'ADMIN',$4,TRUE,'ACTIVE',TRUE) RETURNING id",
        [phone, email, name, hash],
      );
      console.log(`Created ADMIN user ${inserted.rows[0].id} (${email ?? phone}) — must_change_password=true`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('seed-admin failed:', (err as Error)?.message || err);
  process.exit(1);
});
