CREATE TABLE IF NOT EXISTS device_checkpoints (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id text NOT NULL REFERENCES paired_devices(id) ON DELETE CASCADE,
  thread_id text NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  bundle jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS device_checkpoints_thread ON device_checkpoints(thread_id,created_at DESC);
ALTER TABLE device_imports ADD COLUMN IF NOT EXISTS imported_thread_id text REFERENCES threads(id) ON DELETE SET NULL;

ALTER TABLE device_runs ADD COLUMN IF NOT EXISTS restored_checkpoint_id text REFERENCES device_checkpoints(id) ON DELETE SET NULL;
