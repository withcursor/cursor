ALTER TABLE device_placements DROP CONSTRAINT IF EXISTS device_placements_isolation_check;
ALTER TABLE device_placements ADD CONSTRAINT device_placements_isolation_check CHECK (isolation IN ('container','dedicated-user','none'));
ALTER TABLE device_placements ADD COLUMN IF NOT EXISTS linked_folder text;
CREATE TABLE IF NOT EXISTS device_runs (
  thread_id text PRIMARY KEY REFERENCES threads(id) ON DELETE CASCADE,
  run_id text NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  owner_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('thread','subagent','captain','crew')),
  parent_thread_id text REFERENCES threads(id) ON DELETE SET NULL,
  device_id text REFERENCES paired_devices(id) ON DELETE SET NULL,
  device_name text,
  state text NOT NULL CHECK (state IN ('ready','waiting-reconnect','done','failed')),
  sandbox text NOT NULL CHECK (sandbox IN ('container','none')),
  linked_folder text,
  git_identity jsonb NOT NULL DEFAULT '{}'::jsonb,
  model_tier text NOT NULL CHECK (model_tier IN ('free','paid')),
  sleeps_between_turns boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS device_run_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  thread_id text NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  direction text NOT NULL CHECK (direction IN ('device','browser')),
  kind text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  delivered_at timestamptz
);
CREATE INDEX IF NOT EXISTS device_run_events_thread ON device_run_events(thread_id,id);
