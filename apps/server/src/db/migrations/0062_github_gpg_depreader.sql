CREATE TABLE IF NOT EXISTS managed_gpg_keys (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  fingerprint text NOT NULL UNIQUE,
  public_key text NOT NULL,
  sealed_secret bytea NOT NULL,
  key_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS dependency_reader_credentials (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  repos jsonb NOT NULL,
  token_hash text NOT NULL UNIQUE,
  read_only boolean NOT NULL DEFAULT true,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
