ALTER TABLE paired_devices
  ADD COLUMN IF NOT EXISTS org_id text REFERENCES orgs(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS device_access text NOT NULL DEFAULT 'personal' CHECK (device_access IN ('personal','shared')),
  ADD COLUMN IF NOT EXISTS agent_access text NOT NULL DEFAULT 'ask' CHECK (agent_access IN ('ask','always'));
ALTER TABLE device_pairing_codes ADD COLUMN IF NOT EXISTS org_id text REFERENCES orgs(id) ON DELETE SET NULL;
CREATE TABLE IF NOT EXISTS device_move_requests (
  id text PRIMARY KEY,
  thread_id text NOT NULL,
  from_device_id text,
  to_device_id text,
  status text NOT NULL CHECK (status IN ('needs-approval','moving','done','refused')),
  reason text,
  manifest jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
