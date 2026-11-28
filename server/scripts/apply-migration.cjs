/* eslint-disable no-console */
// Applies db/migrations/001_init.sql to the configured database.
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
