CREATE TABLE IF NOT EXISTS push_vapid_keys (
  id text PRIMARY KEY,
  public_key text NOT NULL,
  private_jwk jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS push_scan_state (
  id text PRIMARY KEY,
  last_seen timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS push_deliveries (
  id text PRIMARY KEY,
  notification_id text NOT NULL,
  subscription_id text NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('sent','failed')),
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(notification_id,subscription_id)
);
CREATE TABLE IF NOT EXISTS user_appearance_settings (
  user_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  theme_id text NOT NULL CHECK (theme_id IN ('light','dark','custom')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS project_logos (
  project_id text PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
  content_type text NOT NULL,
  data bytea NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
