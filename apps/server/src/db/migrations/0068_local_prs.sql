CREATE TABLE IF NOT EXISTS local_prs (
  repo text NOT NULL,
  number integer NOT NULL CHECK (number > 0),
  owner_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  path text NOT NULL,
  base_branch text NOT NULL,
  head_branch text NOT NULL,
  state text NOT NULL CHECK (state IN ('draft','open','closed','merged')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (repo,number)
);

CREATE TABLE IF NOT EXISTS local_checkout_owners (
  path text PRIMARY KEY,
  owner_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
