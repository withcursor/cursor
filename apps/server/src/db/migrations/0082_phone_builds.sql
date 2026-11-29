CREATE TABLE IF NOT EXISTS phone_builds (
  id text PRIMARY KEY,
  thread_id text NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('expo-rn','native-ios','native-android')),
  status text NOT NULL CHECK (status IN ('queued','running','succeeded','failed','cancelled')),
  provider_build_id text,
  retry_of text,
  retry_count integer NOT NULL DEFAULT 0,
  infra_failure boolean NOT NULL DEFAULT false,
  queued_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS phone_control_sessions (
  id text PRIMARY KEY,
  thread_id text NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  provider_session_id text NOT NULL,
  status text NOT NULL CHECK (status IN ('active','waiting','sleeping','ended')),
  app_data_present boolean NOT NULL DEFAULT true,
  build_preserved boolean NOT NULL DEFAULT true,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
