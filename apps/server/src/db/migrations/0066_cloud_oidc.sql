CREATE TABLE IF NOT EXISTS cloud_oidc_keys (
  org_id text PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,
  kid text NOT NULL,
  public_jwk jsonb NOT NULL,
  private_jwk jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS cloud_oidc_credentials (
  id text PRIMARY KEY,
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  name text NOT NULL,
  audience text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS cloud_oidc_credential_projects (
  credential_id text NOT NULL REFERENCES cloud_oidc_credentials(id) ON DELETE CASCADE,
  project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  PRIMARY KEY(credential_id,project_id)
);
CREATE TABLE IF NOT EXISTS cloud_oidc_files (
  thread_id text NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  credential_id text NOT NULL REFERENCES cloud_oidc_credentials(id) ON DELETE CASCADE,
  path text NOT NULL,
  container_id text,
  expires_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(thread_id,credential_id)
);
