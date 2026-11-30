-- when the evidence search last ran for a commitment. a search that finds nothing relevant
-- leaves no match behind, and without this the commitment looked never searched ("To search")
-- forever. backfilled from finished search jobs and from the matches searches left
alter table commitments add column if not exists searched_at timestamptz;

update commitments c set searched_at = coalesce(
    (select max(j.updated_at) from jobs j where j.kind = 'find_evidence' and j.status = 'done'
       and j.payload ->> 'commitment_id' = c.id::text),
    (select now() where exists (select 1 from links l where l.commitment_id = c.id)))
where c.searched_at is null;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='paper_trail_worker') THEN
    -- the worker notes that it searched, and nothing else about a confirmed commitment
    GRANT UPDATE (searched_at) ON commitments TO paper_trail_worker;
  END IF;
END $$;
