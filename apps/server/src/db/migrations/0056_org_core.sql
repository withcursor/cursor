ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS orgs (
  id text PRIMARY KEY,
  name text NOT NULL,
  created_by text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS org_members (
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner','admin','member')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id,user_id)
);

CREATE TABLE IF NOT EXISTS org_invites (
  id text PRIMARY KEY,
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','admin','member')),
  token_hash text NOT NULL UNIQUE,
  created_by text NOT NULL REFERENCES users(id),
  accepted_at timestamptz,
  revoked_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS org_invites_org_idx ON org_invites (org_id,email,created_at);

CREATE TABLE IF NOT EXISTS org_domains (
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  domain text NOT NULL,
  verified boolean NOT NULL DEFAULT false,
  verification_token_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  verified_at timestamptz,
  PRIMARY KEY (org_id,domain)
);

CREATE TABLE IF NOT EXISTS user_org_states (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  active_org_id text REFERENCES orgs(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
