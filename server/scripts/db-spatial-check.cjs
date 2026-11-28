/* eslint-disable no-console */
// Smoke-checks the PostGIS spatial stack on garages (needs PostGIS installed).
const { Pool } = require('pg');

(async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL || 'postgresql://postgres:Pranav@2002@localhost:5432/car_services', max: 1 });
  try {
    const { rows: ver } = await pool.query('SELECT version() AS v');
    console.log('postgres:', ver[0].v.split(',')[0]);
    const { rows: exts } = await pool.query("SELECT extname FROM pg_extension WHERE extname IN ('postgis','postgis_topology','postgis_tiger_geocoder')");
    console.log('extensions:', exts.map((r) => r.extname).join(', '));
    const { rows: t } = await pool.query("SELECT typname FROM pg_type WHERE typname='geography'");
    console.log('geography type:', t.map((r) => r.typname).join(', ') || '(MISSING)');
    const { rows: cols } = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name='garages' AND column_name='location'");
    console.log('garages.location:', cols.map((c) => `${c.column_name}:${c.data_type}`).join(', ') || '(MISSING)');
    const { rows: gists } = await pool.query("SELECT indexname, indexdef FROM pg_indexes WHERE tablename='garages' AND indexname LIKE '%location%'");
    console.log('garages location indexes:', gists.map((r) => `${r.indexname} -> ${r.indexdef}`).join('; ') || '(NONE)');
    const { rows: q } = await pool.query(
      'SELECT count(*) AS n FROM garages WHERE is_verified AND ST_DWithin(location, ST_SetSRID(ST_MakePoint(-73.9857, 40.7484), 4326)::geography, 5000)',
    );
    console.log('spatial query OK, matching verified garages in NYC (0 expected, no garages seeded):', q[0].n);
  } catch (err) {
    console.error('FAILED:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
