-- whether a commitment names something the district would do, build, fund or organise (and so
-- something its records could show was done), as TypeSafe's Jev reads it: the probability, so
-- the threshold can change without asking again. null = not asked. a goal, a theme, a measured
-- indicator or a section title isn't searched for evidence
alter table commitments add column if not exists checkable real;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='paper_trail_worker') THEN
    GRANT UPDATE (checkable) ON commitments TO paper_trail_worker;
  END IF;
END $$;
