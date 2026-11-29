ALTER TABLE model_connections ADD COLUMN IF NOT EXISTS org_id text REFERENCES orgs(id) ON DELETE CASCADE;
ALTER TABLE model_connections ADD COLUMN IF NOT EXISTS azure_deployment text;
CREATE INDEX IF NOT EXISTS model_connections_org_idx ON model_connections(org_id);

CREATE TABLE IF NOT EXISTS org_model_settings (
  org_id text PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,
  members_connect_own boolean NOT NULL DEFAULT true,
  members_choose_runout boolean NOT NULL DEFAULT true,
  only_connection_id text,
  disabled_models jsonb NOT NULL DEFAULT '[]',
  compact_at integer NOT NULL DEFAULT 80,
  updated_at timestamptz NOT NULL DEFAULT now()
);
