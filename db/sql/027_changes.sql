-- what changed on the public record: a source confirmed, withdrawn, or relabelled. links keep only
-- the last decision, so without this a confirmed source that is later withdrawn leaves no trace.
-- append-only. the titles and the url are copied, and there are no foreign keys to commitments or
-- evidence, because a history must survive the removal of a promise or a source. who decided is
-- never recorded
create table if not exists changes
(
    id                  bigint generated always as identity primary key,
    happened_at         timestamptz not null default now(),
    commitment_id       bigint      not null,
    commitment_title    text        not null,
    evidence_id         bigint      not null,
    source_title        text        not null,
    source_url          text        not null,
    kind                text        not null
        check (kind in ('evidence_added', 'evidence_withdrawn', 'relationship_changed')),
    relationship_before text,
    relationship_after  text,
    reason              text
);
create index if not exists changes_newest on changes (happened_at desc, id desc);

-- the sources confirmed before this table existed, on the date they were confirmed. those without
-- a date are left out: a made-up one would be a false record. the relationship stays empty, since
-- the link knows only today's, and it may have been relabelled since. a source confirmed as
-- unrelated was never evidence, so it isn't one here either
insert into changes (happened_at, commitment_id, commitment_title, evidence_id, source_title,
                     source_url, kind)
select l.decided_at, c.id, c.title, e.id, e.title, e.url, 'evidence_added'
from links l
join evidence e on e.id = l.evidence_id
join commitments c on c.id = l.commitment_id
where l.review_status = 'accepted' and l.decided_at is not null
  and coalesce(l.relationship, l.suggested_relationship) <> 'probably_unrelated'
order by l.decided_at, l.id;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='paper_trail_api') THEN
    -- adds to the history, never rewrites it, whatever a server's default privileges give
    REVOKE ALL ON changes FROM paper_trail_api;
    GRANT SELECT, INSERT ON changes TO paper_trail_api;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='paper_trail_worker') THEN
    REVOKE ALL ON changes FROM paper_trail_worker;
    GRANT SELECT ON changes TO paper_trail_worker;
  END IF;
END $$;
