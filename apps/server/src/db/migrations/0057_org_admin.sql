ALTER TABLE orgs ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
ALTER TABLE orgs ADD COLUMN IF NOT EXISTS deleted_by text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE TABLE IF NOT EXISTS org_sharing_settings (
  org_id text PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,
  private_work boolean NOT NULL DEFAULT true,
  default_access text NOT NULL DEFAULT 'shared' CHECK (default_access IN ('shared','private')),
  member_default text NOT NULL DEFAULT 'shared' CHECK (member_default IN ('shared','private')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS org_resources (
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('project','thread','captain','folder')),
  resource_id text NOT NULL,
  owner_id text NOT NULL REFERENCES users(id),
  visibility text NOT NULL CHECK (visibility IN ('shared','private')),
  departed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (type,resource_id)
);

CREATE TABLE IF NOT EXISTS org_departed_members (
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES users(id),
  role text NOT NULL,
  departed_by text NOT NULL REFERENCES users(id),
  departed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (org_id,user_id)
);

CREATE TABLE IF NOT EXISTS service_users (
  id text PRIMARY KEY,
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','admin','member')),
  created_by text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS service_user_projects (service_user_id text NOT NULL REFERENCES service_users(id) ON DELETE CASCADE, project_id text NOT NULL, PRIMARY KEY(service_user_id,project_id));
CREATE TABLE IF NOT EXISTS service_user_grants (service_user_id text NOT NULL REFERENCES service_users(id) ON DELETE CASCADE,grant_key text NOT NULL, PRIMARY KEY(service_user_id,grant_key));
CREATE TABLE IF NOT EXISTS service_tokens (
  id text PRIMARY KEY,
  service_user_id text NOT NULL REFERENCES service_users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS org_audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  org_id text NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  actor_id text NOT NULL REFERENCES users(id),
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS org_audit_log_org_idx ON org_audit_log(org_id,at);
ALTER TABLE folders ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','shared'));

CREATE OR REPLACE FUNCTION flotilla_register_org_resource() RETURNS trigger AS $$
DECLARE
  v_org text;
  v_type text;
  v_visibility text;
BEGIN
  SELECT active_org_id INTO v_org FROM user_org_states WHERE user_id=NEW.owner_id;
  IF v_org IS NULL OR NOT EXISTS (SELECT 1 FROM org_members WHERE org_id=v_org AND user_id=NEW.owner_id) THEN
    RETURN NEW;
  END IF;
  IF TG_TABLE_NAME='projects' THEN
    v_type := 'project';
  ELSIF TG_TABLE_NAME='folders' THEN
    v_type := 'folder';
  ELSIF NEW.role='captain' THEN
    v_type := 'captain';
  ELSE
    v_type := 'thread';
  END IF;
  v_visibility := CASE WHEN TG_TABLE_NAME IN ('projects','threads') THEN NEW.visibility ELSE 'private' END;
  INSERT INTO org_resources (org_id,type,resource_id,owner_id,visibility)
  VALUES (v_org,v_type,NEW.id,NEW.owner_id,v_visibility)
  ON CONFLICT (type,resource_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS projects_org_resource ON projects;
CREATE TRIGGER projects_org_resource AFTER INSERT ON projects FOR EACH ROW EXECUTE FUNCTION flotilla_register_org_resource();
DROP TRIGGER IF EXISTS threads_org_resource ON threads;
CREATE TRIGGER threads_org_resource AFTER INSERT ON threads FOR EACH ROW EXECUTE FUNCTION flotilla_register_org_resource();
DROP TRIGGER IF EXISTS folders_org_resource ON folders;
CREATE TRIGGER folders_org_resource AFTER INSERT ON folders FOR EACH ROW EXECUTE FUNCTION flotilla_register_org_resource();

CREATE OR REPLACE FUNCTION flotilla_sync_org_resource_owner() RETURNS trigger AS $$
DECLARE
  v_type text;
  rec record;
BEGIN
  IF TG_TABLE_NAME='projects' THEN
    v_type := 'project';
  ELSIF TG_TABLE_NAME='folders' THEN
    v_type := 'folder';
  ELSIF NEW.role='captain' THEN
    v_type := 'captain';
  ELSE
    v_type := 'thread';
  END IF;
  FOR rec IN SELECT * FROM org_resources WHERE type=v_type AND resource_id=NEW.id LOOP
    IF EXISTS (SELECT 1 FROM org_members WHERE org_id=rec.org_id AND user_id=NEW.owner_id) THEN
      UPDATE org_resources SET owner_id=NEW.owner_id,departed=false WHERE type=v_type AND resource_id=NEW.id;
    ELSE
      DELETE FROM org_resources WHERE type=v_type AND resource_id=NEW.id;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION flotilla_sync_org_resource_visibility() RETURNS trigger AS $$
DECLARE
  v_type text;
BEGIN
  IF TG_TABLE_NAME='projects' THEN
    v_type := 'project';
  ELSIF TG_TABLE_NAME='folders' THEN
    v_type := 'folder';
  ELSIF NEW.role='captain' THEN
    v_type := 'captain';
  ELSE
    v_type := 'thread';
  END IF;
  UPDATE org_resources SET visibility=NEW.visibility WHERE type=v_type AND resource_id=NEW.id;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS projects_org_resource_owner ON projects;
CREATE TRIGGER projects_org_resource_owner AFTER UPDATE OF owner_id ON projects FOR EACH ROW WHEN (OLD.owner_id IS DISTINCT FROM NEW.owner_id) EXECUTE FUNCTION flotilla_sync_org_resource_owner();
DROP TRIGGER IF EXISTS threads_org_resource_owner ON threads;
CREATE TRIGGER threads_org_resource_owner AFTER UPDATE OF owner_id ON threads FOR EACH ROW WHEN (OLD.owner_id IS DISTINCT FROM NEW.owner_id) EXECUTE FUNCTION flotilla_sync_org_resource_owner();
DROP TRIGGER IF EXISTS folders_org_resource_owner ON folders;
CREATE TRIGGER folders_org_resource_owner AFTER UPDATE OF owner_id ON folders FOR EACH ROW WHEN (OLD.owner_id IS DISTINCT FROM NEW.owner_id) EXECUTE FUNCTION flotilla_sync_org_resource_owner();

DROP TRIGGER IF EXISTS projects_org_resource_visibility ON projects;
CREATE TRIGGER projects_org_resource_visibility AFTER UPDATE OF visibility ON projects FOR EACH ROW WHEN (OLD.visibility IS DISTINCT FROM NEW.visibility) EXECUTE FUNCTION flotilla_sync_org_resource_visibility();
DROP TRIGGER IF EXISTS threads_org_resource_visibility ON threads;
CREATE TRIGGER threads_org_resource_visibility AFTER UPDATE OF visibility ON threads FOR EACH ROW WHEN (OLD.visibility IS DISTINCT FROM NEW.visibility) EXECUTE FUNCTION flotilla_sync_org_resource_visibility();
DROP TRIGGER IF EXISTS folders_org_resource_visibility ON folders;
CREATE TRIGGER folders_org_resource_visibility AFTER UPDATE OF visibility ON folders FOR EACH ROW WHEN (OLD.visibility IS DISTINCT FROM NEW.visibility) EXECUTE FUNCTION flotilla_sync_org_resource_visibility();

CREATE OR REPLACE FUNCTION flotilla_sync_org_resource_thread_role() RETURNS trigger AS $$
BEGIN
  IF NEW.role='captain' THEN
    UPDATE org_resources SET type='captain' WHERE type='thread' AND resource_id=NEW.id;
  ELSE
    UPDATE org_resources SET type='thread' WHERE type='captain' AND resource_id=NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS threads_org_resource_role ON threads;
CREATE TRIGGER threads_org_resource_role AFTER UPDATE OF role ON threads FOR EACH ROW WHEN (OLD.role IS DISTINCT FROM NEW.role) EXECUTE FUNCTION flotilla_sync_org_resource_thread_role();
