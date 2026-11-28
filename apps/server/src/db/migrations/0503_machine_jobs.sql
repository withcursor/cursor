ALTER TABLE threads ADD COLUMN IF NOT EXISTS machine_size text CHECK (machine_size IS NULL OR machine_size IN ('small','medium','large','big-guy'));
