-- where the Wayback Machine keeps a copy of a confirmed source's page, so the proof survives the
-- page. its own table, not columns on evidence: the worker saves the copy after the review, and
-- it may not change reviewed evidence. has_quote: the confirmed passage was found in the copy;
-- without it the copy is kept, but proves nothing
create table if not exists source_copies
(
    evidence_id bigint primary key references evidence (id) on delete cascade,
    url         text        not null,
    captured_at timestamptz not null,
    has_quote   boolean     not null
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='paper_trail_api') THEN
    GRANT SELECT, INSERT, UPDATE ON source_copies TO paper_trail_api;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='paper_trail_worker') THEN
    GRANT SELECT, INSERT, UPDATE ON source_copies TO paper_trail_worker;
  END IF;
END $$;
