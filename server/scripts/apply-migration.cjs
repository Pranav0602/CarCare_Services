/* eslint-disable no-console */
// Applies one db/migrations/*.sql file to the configured database.
// Usage (from server/): node scripts/apply-migration.cjs ../db/migrations/003_multi_user_roles.sql
// With no argument it defaults to 001_init.sql — pass each pending migration explicitly, in order (001, 002, 003).
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

(async () => {
  const url = process.env.DATABASE_URL || 'postgresql://postgres:Pranav@2002@localhost:5432/car_services';
  const file = process.argv[2] || path.resolve(__dirname, '../../db/migrations/001_init.sql');
  const sql = fs.readFileSync(file, 'utf8');
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    await pool.query(sql);
    console.log('migration applied OK:', file);
  } catch (err) {
    console.error('FAILED:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
