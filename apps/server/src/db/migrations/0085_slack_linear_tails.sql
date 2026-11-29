CREATE TABLE IF NOT EXISTS vendor_model_defaults (
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id text NOT NULL DEFAULT '',
  source text NOT NULL CHECK (source IN ('slack','linear')),
  model text NOT NULL,
  PRIMARY KEY (org_id,user_id,source)
);
CREATE TABLE IF NOT EXISTS vendor_issue_statuses (
  id text PRIMARY KEY,
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  title text NOT NULL,
  status text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
