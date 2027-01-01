-- 004_tracking_actor.sql
-- Record WHO caused each service-request timeline entry (customer / garage
-- owner / admin / system), so the tracking timeline and disputes have an
-- actor, not just a stage. Additive and backward-compatible: both columns are
-- nullable and old rows keep actor = NULL.
--
-- Apply after 003, e.g. from server/:
--   node scripts/apply-migration.cjs ../db/migrations/004_tracking_actor.sql

ALTER TABLE service_tracking_logs
  ADD COLUMN IF NOT EXISTS actor_id UUID REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE service_tracking_logs
  ADD COLUMN IF NOT EXISTS actor_role VARCHAR(20);

CREATE INDEX IF NOT EXISTS idx_tracking_logs_actor ON service_tracking_logs(actor_id);
