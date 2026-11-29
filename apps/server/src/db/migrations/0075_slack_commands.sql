CREATE TABLE IF NOT EXISTS slack_thread_controls (
  thread_id text PRIMARY KEY REFERENCES threads(id) ON DELETE CASCADE,
  muted boolean NOT NULL DEFAULT false,
  unlinked boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS slack_captain_messages (
  id text PRIMARY KEY,
  captain text NOT NULL,
  mode text NOT NULL CHECK (mode IN ('queue','steer')),
  text text NOT NULL,
  thread_id text REFERENCES threads(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
