CREATE TABLE IF NOT EXISTS machine_desktops (
  thread_id text PRIMARY KEY REFERENCES threads(id) ON DELETE CASCADE,
  state text NOT NULL CHECK (state IN ('starting','running','failed')),
  server_binary text NOT NULL,
  license text NOT NULL,
  target_host text NOT NULL,
  target_port integer NOT NULL,
  ticket_hash text NOT NULL,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS machine_file_transfers (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_thread_id text NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  target_thread_id text NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  path text NOT NULL,
  status text NOT NULL CHECK (status IN ('done','failed')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
