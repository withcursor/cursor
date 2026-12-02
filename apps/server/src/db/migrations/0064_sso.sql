CREATE TABLE IF NOT EXISTS sso_domains (
  domain text PRIMARY KEY,
  verification_token text NOT NULL,
  verified_at timestamptz,
  require_sso boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sso_providers (
  id text PRIMARY KEY,
  domain text NOT NULL REFERENCES sso_domains(domain) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('oidc','saml')),
  name text NOT NULL,
  config jsonb NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS sso_identities (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider_id text NOT NULL REFERENCES sso_providers(id) ON DELETE CASCADE,
  subject text NOT NULL,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(provider_id,subject)
);
CREATE TABLE IF NOT EXISTS sso_challenges (
  state text PRIMARY KEY,
  provider_id text NOT NULL REFERENCES sso_providers(id) ON DELETE CASCADE,
  nonce text NOT NULL,
  verifier text NOT NULL,
  redirect_uri text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS sso_sessions (
  session_id text PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  provider_id text NOT NULL REFERENCES sso_providers(id) ON DELETE CASCADE,
  subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS passkey_challenges (
  session_id text PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  challenge text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS passkeys (
  id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id text NOT NULL UNIQUE,
  public_key jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sso_saml_assertions (
  provider_id text NOT NULL REFERENCES sso_providers(id) ON DELETE CASCADE,
  assertion_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(provider_id,assertion_id)
);
