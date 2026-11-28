CREATE TABLE IF NOT EXISTS thread_forks (
  child_id text PRIMARY KEY REFERENCES threads(id) ON DELETE CASCADE,
  parent_id text NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('side','fork','fork-summary')),
  machine text NOT NULL CHECK (machine IN ('same','fresh')),
  passage text,
  source_session_id text,
  session_consumed boolean NOT NULL DEFAULT false,
  workspace_copied boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS thread_forks_parent_idx ON thread_forks (parent_id, created_at);
