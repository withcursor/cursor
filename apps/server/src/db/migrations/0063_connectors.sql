CREATE TABLE IF NOT EXISTS marketplace_installations (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plugin_key text NOT NULL,
  plugin_name text NOT NULL,
  server jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id,plugin_key)
);
