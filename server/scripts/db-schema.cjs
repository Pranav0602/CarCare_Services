/* eslint-disable no-console */
// Detailed schema introspection for the car_services database.
const { Pool } = require('pg');

(async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:Pranav@2002@localhost:5432/car_services', max: 1 });
  try {
    const { rows: enums } = await pool.query("SELECT typname, typtype FROM pg_type WHERE typname IN ('service_status','service_type','quote_status','geography')");
    console.log('types:', enums.map((r) => `${r.typename}:${r.typtype}`).join(', ') || '(none)');
    const { rows: garagesCols } = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name='garages' ORDER BY ordinal_position");
    console.log('garages columns:', garagesCols.map((r) => `${r.column_name}:${r.data_type}`).join(', '));
    const { rows: gist } = await pool.query("SELECT indexname FROM pg_indexes WHERE tablename='garages'");
    console.log('garages indexes:', gist.map((r) => r.indexname).join(', '));
    const { rows: count } = await pool.query('SELECT count(*) AS n FROM garages');
    console.log('garage rows:', count[0].n);
    const { rows: b = [] } = await pool.query('SELECT relname FROM pg_class WHERE relkind=\'v\' AND relname=\'active_requests\'');
    console.log('active_requests view exists:', b.length > 0);
  } catch (err) {
    console.error('FAILED:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
