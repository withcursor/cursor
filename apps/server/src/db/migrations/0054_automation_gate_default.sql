ALTER TABLE automations ALTER COLUMN gate_model SET DEFAULT '{"adapter":"fake","model":"fake-small"}'::jsonb;
UPDATE automations SET gate_model='{"adapter":"fake","model":"fake-small"}'::jsonb WHERE gate_model='{"adapter":"fake","model":"free-fast"}'::jsonb;
