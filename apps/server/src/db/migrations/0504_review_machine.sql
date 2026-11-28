ALTER TABLE review_runs ADD COLUMN IF NOT EXISTS thread_id text REFERENCES threads(id) ON DELETE SET NULL;
ALTER TABLE review_runs ADD COLUMN IF NOT EXISTS machine_mem_mb integer;
ALTER TABLE review_runs ADD COLUMN IF NOT EXISTS checkout_head text;
ALTER TABLE review_runs ADD COLUMN IF NOT EXISTS agent_run_id text;
ALTER TABLE review_runs ADD COLUMN IF NOT EXISTS agent_output text;
ALTER TABLE review_runs ADD COLUMN IF NOT EXISTS error text;
