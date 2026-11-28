ALTER TABLE captains ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS folders (
  id text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id text REFERENCES projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (owner_id, name)
);

CREATE TABLE IF NOT EXISTS folder_threads (
  folder_id text NOT NULL REFERENCES folders(id) ON DELETE CASCADE,
  thread_id text NOT NULL UNIQUE REFERENCES threads(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (folder_id, thread_id)
);

CREATE TABLE IF NOT EXISTS captain_lifecycle_observations (
  event_id text PRIMARY KEY,
  captain_id text NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
  crew_thread_id text REFERENCES threads(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS captain_lifecycle_state (
  captain_id text PRIMARY KEY REFERENCES threads(id) ON DELETE CASCADE,
  last_event_pos bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);


INSERT INTO folders (id,owner_id,project_id,name)
SELECT 'fld_' || replace(gen_random_uuid()::text,'-',''),owner_id,NULL,folder
FROM (SELECT DISTINCT owner_id,folder FROM threads WHERE folder IS NOT NULL AND folder<>'') existing
ON CONFLICT (owner_id,name) DO NOTHING;

INSERT INTO folder_threads (folder_id,thread_id)
SELECT f.id,t.id
FROM threads t JOIN folders f ON f.owner_id=t.owner_id AND f.name=t.folder
ON CONFLICT (thread_id) DO NOTHING;

INSERT INTO captain_lifecycle_state (captain_id,last_event_pos)
SELECT c.thread_id,COALESCE((SELECT max(pos) FROM events),0)
FROM captains c
ON CONFLICT (captain_id) DO NOTHING;
