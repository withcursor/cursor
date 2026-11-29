CREATE TABLE IF NOT EXISTS slack_pr_cards (
  id text PRIMARY KEY,
  team_id text NOT NULL,
  channel_id text NOT NULL,
  message_ts text NOT NULL,
  thread_id text REFERENCES threads(id) ON DELETE SET NULL,
  repo text NOT NULL,
  pr_number integer NOT NULL,
  state text NOT NULL,
  auto_merge boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
