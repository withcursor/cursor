ALTER TABLE sessions ADD COLUMN IF NOT EXISTS sign_in_method text NOT NULL DEFAULT 'password';
ALTER TABLE passkeys ADD COLUMN IF NOT EXISTS name text NOT NULL DEFAULT 'Passkey';
ALTER TABLE passkeys ADD COLUMN IF NOT EXISTS sign_count integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS totp_credentials (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  secret text NOT NULL,
  pending_secret text,
  enabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS recovery_codes (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,code_hash)
);
CREATE TABLE IF NOT EXISTS two_step_challenges (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  challenge text NOT NULL,
  browser_hash text NOT NULL,
  allowed_methods text[] NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS two_step_user_attempts (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  attempts integer NOT NULL,
  reset_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS org_two_step_settings (
  org_id text PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,
  level text NOT NULL CHECK(level IN ('off','any','passkeys-only')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS user_emails (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email text NOT NULL,
  verification_token_hash text,
  verified_at timestamptz,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,email)
);
CREATE UNIQUE INDEX IF NOT EXISTS user_emails_verified_email_key ON user_emails(email) WHERE verified_at IS NOT NULL;
CREATE TABLE IF NOT EXISTS user_email_outbox (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  email text NOT NULL,
  token text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,email)
);
