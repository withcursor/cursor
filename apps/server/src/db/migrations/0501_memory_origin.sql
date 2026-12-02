ALTER TABLE rules_memory ADD COLUMN IF NOT EXISTS origin text NOT NULL DEFAULT 'human';
ALTER TABLE rules_memory DROP CONSTRAINT IF EXISTS rules_memory_origin_check;
ALTER TABLE rules_memory ADD CONSTRAINT rules_memory_origin_check CHECK (origin IN ('human', 'captain'));
