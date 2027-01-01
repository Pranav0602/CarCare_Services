/**
 * Seed the initial ADMIN account (idempotent).
 *
 * Env: ADMIN_PHONE (+91… optional), ADMIN_EMAIL, ADMIN_PASSWORD (required), ADMIN_NAME (optional)
 *      ADMIN_FORCE=1  required to promote+reset an existing non-ADMIN account
 * Run:  npm run seed:admin     (from server/; or: npx tsx scripts/seed-admin.ts)
 * Admins have NO public signup — this script (or POST /admin/users from an existing admin)
 * is the only way to provision ADMIN accounts.
 * The seeded admin signs in via "Platform Admin" on the sign-in screen and is
 * forced to change the temporary password before any other API access.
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
    const existing = await pool.query<{ id: string; role: string }>(
      'SELECT id, role FROM users WHERE ($1::text IS NOT NULL AND phone = $1::text) OR ($2::text IS NOT NULL AND lower(email) = $2::text) LIMIT 1',
      [phone, email],
    );
    const hash = await bcrypt.hash(password, 10);
    if (existing.rows[0]) {
      const found = existing.rows[0];
      if (found.role !== 'ADMIN' && process.env.ADMIN_FORCE !== '1') {
        console.error(
          `Refusing to promote existing ${found.role} user ${found.id} to ADMIN and reset its password. ` +
            'Re-run with ADMIN_FORCE=1 only if this is intentional (e.g. recovering the first admin).',
        );
        process.exit(1);
      }
      await pool.query(
        "UPDATE users SET role='ADMIN', password_hash=$1, must_change_password=TRUE, account_status='ACTIVE', updated_at=NOW() WHERE id=$2",
        [hash, found.id],
      );
      await pool.query(
        "INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata) VALUES ($1::uuid,'ADMIN','admin.seed','user',$2::uuid,$3::jsonb)",
        [found.id, found.id, JSON.stringify({ via: 'seed-admin', promotedFrom: found.role })],
      ).catch(() => undefined);
      console.log(`Updated existing user ${found.id} to ADMIN (password reset, must_change_password=true)`);
    } else {
      const inserted = await pool.query<{ id: string }>(
        "INSERT INTO users (phone, email, full_name, role, password_hash, is_verified, account_status, must_change_password) VALUES ($1,$2,$3,'ADMIN',$4,TRUE,'ACTIVE',TRUE) RETURNING id",
        [phone, email, name, hash],
      );
      await pool.query(
        "INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata) VALUES ($1::uuid,'ADMIN','admin.seed','user',$2::uuid,$3::jsonb)",
        [inserted.rows[0].id, inserted.rows[0].id, JSON.stringify({ via: 'seed-admin' })],
      ).catch(() => undefined);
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
