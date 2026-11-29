CREATE TABLE IF NOT EXISTS visual_checks (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  repo text NOT NULL,
  pr_number integer NOT NULL CHECK (pr_number > 0),
  target text NOT NULL CHECK (target IN ('web','mobile')),
  status text NOT NULL CHECK (status IN ('running','done','failed')),
  image text NOT NULL,
  app_url text,
  steps jsonb NOT NULL,
  artifacts jsonb NOT NULL DEFAULT '[]'::jsonb,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS visual_checks_user_created ON visual_checks(user_id,created_at DESC);
