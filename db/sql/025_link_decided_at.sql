-- when a person confirmed or rejected a match, so a reader can ask what evidence was added since
-- a date. decisions made before this column stay null: their date was never recorded, and a
-- made-up one would be a false record. set by the api only, workers have no grant on it
alter table links add column if not exists decided_at timestamptz;
