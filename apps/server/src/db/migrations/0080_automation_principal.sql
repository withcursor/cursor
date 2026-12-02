ALTER TABLE automations
  ADD COLUMN IF NOT EXISTS principal_kind text CHECK (principal_kind IN ('person','service')),
  ADD COLUMN IF NOT EXISTS principal_id text,
  ADD COLUMN IF NOT EXISTS disabled_reason text;
