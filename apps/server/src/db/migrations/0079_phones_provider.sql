CREATE TABLE IF NOT EXISTS phone_connections (
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  provider text NOT NULL,
  token_ref text NOT NULL,
  mobile_builds_enabled boolean NOT NULL DEFAULT true,
  devices_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id,provider)
);
CREATE TABLE IF NOT EXISTS phone_user_approvals (
  org_id text NOT NULL,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  approved boolean NOT NULL DEFAULT false,
  PRIMARY KEY (org_id,user_id,provider)
);
CREATE TABLE IF NOT EXISTS phone_attachments (
  id text PRIMARY KEY,
  org_id text NOT NULL,
  thread_id text NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('ios','android')),
  model text NOT NULL,
  provider_session_id text NOT NULL,
  screen_only boolean NOT NULL DEFAULT true,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE TABLE IF NOT EXISTS phone_rates (
  provider text NOT NULL,
  platform text NOT NULL CHECK (platform IN ('ios','android')),
  usd_per_hour numeric NOT NULL,
  PRIMARY KEY (provider,platform)
);
INSERT INTO phone_rates (provider,platform,usd_per_hour) VALUES ('revyl','ios',5.40),('revyl','android',3.60) ON CONFLICT DO NOTHING;
