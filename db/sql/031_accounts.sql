-- who may change things: a name and a password, given out by whoever runs the site. there is no
-- way to sign up. every try to log in is counted, so a password can't be guessed by trying many
create table if not exists accounts
(
    id            bigint generated always as identity primary key,
    name          text        not null unique check (name = lower(name) and char_length(name) between 1 and 100),
    password_hash text        not null,
    created_at    timestamptz not null default now(),
    tries         integer     not null default 0,
    last_try_at   timestamptz
);

-- a browser that is logged in. only the hash of what it holds is kept, so nobody who reads this
-- table can log in with it. a removed account's go with it
create table if not exists logins
(
    token_hash text primary key,
    account_id bigint      not null references accounts (id) on delete cascade,
    expires_at timestamptz not null
);
create index if not exists logins_account on logins (account_id);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='paper_trail_api') THEN
    REVOKE ALL ON accounts, logins FROM paper_trail_api;
    -- it counts the tries. it can't add an account or change a password
    GRANT SELECT, UPDATE (tries, last_try_at) ON accounts TO paper_trail_api;
    GRANT SELECT, INSERT, DELETE ON logins TO paper_trail_api;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='paper_trail_worker') THEN
    REVOKE ALL ON accounts, logins FROM paper_trail_worker;
  END IF;
END $$;
