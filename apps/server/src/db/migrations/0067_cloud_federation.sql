CREATE TABLE IF NOT EXISTS cloud_federation_configs (
  credential_id text PRIMARY KEY REFERENCES cloud_oidc_credentials(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('aws','azure','google','vault')),
  config jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
