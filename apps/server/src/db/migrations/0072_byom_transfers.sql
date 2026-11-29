CREATE TABLE IF NOT EXISTS machine_transfers (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  thread_id text REFERENCES threads(id) ON DELETE SET NULL,
  source_machine text NOT NULL,
  source_path text NOT NULL,
  target_machine text NOT NULL,
  target_path text NOT NULL,
  status text NOT NULL CHECK (status IN ('running','done','failed')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
