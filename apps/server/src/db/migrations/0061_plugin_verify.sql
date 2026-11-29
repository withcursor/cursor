CREATE TABLE IF NOT EXISTS plugin_verifications (
  id text PRIMARY KEY,
  plugin_key text NOT NULL,
  version text NOT NULL,
  hash text NOT NULL,
  key_id text NOT NULL,
  verified boolean NOT NULL,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);
