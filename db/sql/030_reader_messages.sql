-- what readers send about a promise: a source worth reading, or something that is wrong. a
-- reviewer reads it and deletes it, nothing in it is shown on the site. nothing about the sender
-- is ever stored here: no name, no address, no browser
create table if not exists reader_messages
(
    id            bigint generated always as identity primary key,
    created_at    timestamptz not null default now(),
    commitment_id bigint      not null references commitments (id) on delete cascade,
    kind          text        not null check (kind in ('source', 'problem')),
    url           text check (char_length(url) between 1 and 2000),
    note          text check (char_length(note) between 1 and 500),
    constraint reader_messages_says_something
        check (case kind when 'source' then url is not null else note is not null end)
);
create index if not exists reader_messages_commitment on reader_messages (commitment_id);

-- the spam checks that were used, so that each one lets a single message through. a row is
-- dropped some time after its check has expired
create table if not exists used_challenges
(
    signature  text primary key,
    expires_at timestamptz not null
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='paper_trail_api') THEN
    REVOKE ALL ON reader_messages, used_challenges FROM paper_trail_api;
    GRANT SELECT, INSERT, DELETE ON reader_messages, used_challenges TO paper_trail_api;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='paper_trail_worker') THEN
    REVOKE ALL ON reader_messages, used_challenges FROM paper_trail_worker;
  END IF;
END $$;
