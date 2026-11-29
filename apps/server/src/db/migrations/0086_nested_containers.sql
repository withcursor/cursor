ALTER TABLE threads ADD COLUMN IF NOT EXISTS nested_containers text NOT NULL DEFAULT 'off' CHECK (nested_containers IN ('off','sidecar-sysbox'));
