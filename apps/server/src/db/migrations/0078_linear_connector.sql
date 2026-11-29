CREATE TABLE IF NOT EXISTS linear_connections (
  org_id text PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,
  workspace_id text NOT NULL UNIQUE,
  token_ref text NOT NULL,
  default_project_id text REFERENCES projects(id) ON DELETE SET NULL,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS linear_personal_links (
  user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workspace_id text NOT NULL,
  token_ref text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id,workspace_id)
);
CREATE TABLE IF NOT EXISTS linear_team_projects (
  workspace_id text NOT NULL,
  team_id text NOT NULL,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  PRIMARY KEY (workspace_id,team_id)
);
CREATE TABLE IF NOT EXISTS linear_repo_branches (
  workspace_id text NOT NULL,
  repo text NOT NULL,
  branch text NOT NULL,
  PRIMARY KEY (workspace_id,repo)
);
CREATE TABLE IF NOT EXISTS linear_issue_threads (
  workspace_id text NOT NULL,
  issue_id text NOT NULL,
  thread_id text NOT NULL UNIQUE REFERENCES threads(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id,issue_id)
);
