-- an official site's documents, listed before they are read: from its sitemaps, and the
-- documents its pages link. listing is cheap and reading is not (a council decision is a page
-- and its pdf), so each url waits here until a corpus build reads and indexes it into pages and
-- chunks. status: listed -> indexed, or failed (attempts counts the tries) or skipped (robots.txt)
create table if not exists corpus_items
(
    id              bigint generated always as identity primary key,
    url             text        not null unique,
    host            text        not null,
    kind            text        not null default '',
    title           text        not null default '',
    listed_on       date,
    found_on        text        not null default '',
    status          text        not null default 'listed'
        check (status in ('listed', 'indexed', 'failed', 'skipped')),
    attempts        integer     not null default 0,
    error           text        not null default '',
    page_id         bigint references pages (id),
    created_at      timestamptz not null default now(),
    updated_at      timestamptz not null default now()
);
create index if not exists corpus_items_queue on corpus_items (host, status, listed_on desc);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='paper_trail_api') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON corpus_items TO paper_trail_api;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='paper_trail_worker') THEN
    -- the worker lists and reads the corpus; nothing in it is a reviewer's decision
    GRANT SELECT, INSERT, UPDATE ON corpus_items TO paper_trail_worker;
  END IF;
END $$;
