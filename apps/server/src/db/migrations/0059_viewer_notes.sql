CREATE TABLE IF NOT EXISTS viewer_model_notes (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  file_path text NOT NULL,
  point jsonb NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS viewer_model_notes_file_idx ON viewer_model_notes(user_id,file_path);
