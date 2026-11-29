ALTER TABLE orgs ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE orgs ADD COLUMN IF NOT EXISTS deleted_by text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE TABLE IF NOT EXISTS org_sharing_settings (
  org_id text PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,
  private_work boolean NOT NULL DEFAULT true,
  default_access text NOT NULL DEFAULT 'shared' CHECK (default_access IN ('shared','private')),
  member_default text NOT NULL DEFAULT 'shared' CHECK (member_default IN ('shared','private')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS org_resources (
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('project','thread','captain','folder')),
  resource_id text NOT NULL,
  owner_id text NOT NULL REFERENCES users(id),
  visibility text NOT NULL CHECK (visibility IN ('shared','private')),
  departed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (type,resource_id)
);

CREATE TABLE IF NOT EXISTS org_departed_members (
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id),
  role text NOT NULL,
  departed_by text NOT NULL REFERENCES users(id),
  departed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id,user_id)
);

CREATE TABLE IF NOT EXISTS service_users (
  id text PRIMARY KEY,
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','admin','member')),
  created_by text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS service_user_projects (service_user_id text NOT NULL REFERENCES service_users(id) ON DELETE CASCADE, project_id text NOT NULL, PRIMARY KEY(service_user_id,project_id));
CREATE TABLE IF NOT EXISTS service_user_grants (service_user_id text NOT NULL REFERENCES service_users(id) ON DELETE CASCADE,grant_key text NOT NULL, PRIMARY KEY(service_user_id,grant_key));
CREATE TABLE IF NOT EXISTS service_tokens (
  id text PRIMARY KEY,
  service_user_id text NOT NULL REFERENCES service_users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS org_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  actor_id text NOT NULL REFERENCES users(id),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS org_audit_log_org_idx ON org_audit_log(org_id,at);
