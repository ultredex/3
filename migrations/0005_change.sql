-- 0005_change.sql
-- Lean editor audit log. Apply to Ultredex Neon only (project cold-union-25061003).
-- One row per write; before/after hold only the fields that changed.

CREATE TABLE IF NOT EXISTS dex.change (
  change_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  table_name text NOT NULL,
  record_id text NOT NULL,
  action text NOT NULL
    CHECK (action IN ('insert', 'update', 'retire', 'unretire', 'retract', 'unretract')),
  before jsonb,
  after jsonb,
  source_id text REFERENCES dex.source (source_id),
  citation_url text,
  note text
);

COMMENT ON TABLE dex.change IS
  'Dex editor audit log: dated, sourced before/after of changed fields only.';

CREATE INDEX IF NOT EXISTS change_record ON dex.change (table_name, record_id);
CREATE INDEX IF NOT EXISTS change_at ON dex.change (at DESC);
CREATE INDEX IF NOT EXISTS change_source ON dex.change (source_id);
