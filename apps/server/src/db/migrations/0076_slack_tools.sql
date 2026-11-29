CREATE TABLE IF NOT EXISTS slack_personal_links (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  team_id text NOT NULL,
  token_ref text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id,team_id)
);
CREATE TABLE IF NOT EXISTS slack_private_allows (
  thread_id text NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  team_id text NOT NULL,
  channel_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (thread_id,team_id,channel_id)
);
