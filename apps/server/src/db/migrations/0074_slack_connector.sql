CREATE TABLE IF NOT EXISTS slack_installations (
  team_id text PRIMARY KEY,
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  bot_token text NOT NULL,
  default_project_id text REFERENCES projects(id) ON DELETE SET NULL,
  aside_prefix text NOT NULL DEFAULT '--',
  link_to_thread boolean NOT NULL DEFAULT true,
  post_confirmations boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS slack_channel_projects (
  team_id text NOT NULL REFERENCES slack_installations(team_id) ON DELETE CASCADE,
  channel_id text NOT NULL,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  PRIMARY KEY (team_id,channel_id)
);
CREATE TABLE IF NOT EXISTS slack_thread_links (
  team_id text NOT NULL,
  channel_id text NOT NULL,
  slack_ts text NOT NULL,
  thread_id text NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  PRIMARY KEY (team_id,channel_id,slack_ts)
);

CREATE TABLE IF NOT EXISTS slack_user_links (
  team_id text NOT NULL,
  slack_user_id text NOT NULL,
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id,slack_user_id)
);
