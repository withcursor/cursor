CREATE TABLE IF NOT EXISTS automation_trigger_settings (
  automation_id text PRIMARY KEY REFERENCES automations(id) ON DELETE CASCADE,
  description text NOT NULL DEFAULT '',
  matching_pattern text,
  quiet_posts boolean NOT NULL DEFAULT false,
  burst_window_seconds integer NOT NULL DEFAULT 30 CHECK (burst_window_seconds BETWEEN 1 AND 300),
  burst_max_messages integer NOT NULL DEFAULT 20 CHECK (burst_max_messages <= 20),
  burst_max_bytes integer NOT NULL DEFAULT 102400 CHECK (burst_max_bytes <= 102400)
);
CREATE TABLE IF NOT EXISTS automation_trigger_events (
  id text PRIMARY KEY,
  automation_id text NOT NULL REFERENCES automations(id) ON DELETE CASCADE,
  vendor text NOT NULL CHECK (vendor IN ('slack','linear','webhook')),
  trigger_type text NOT NULL,
  payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
