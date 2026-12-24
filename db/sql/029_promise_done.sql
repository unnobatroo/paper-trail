-- when a person marked a promise as done as a whole. null = nobody has: a source saying "completed"
-- is no such mark, since it can speak of one street out of many. it stands only while a source
-- confirmed as direct evidence backs it: the code that takes the last one away clears it. set by
-- the api only, workers have no grant on it
alter table commitments add column if not exists done_at timestamptz;

-- the mark is part of the public history too. it is about the promise, so those entries name no
-- source
alter table changes
    alter column evidence_id drop not null,
    alter column source_title drop not null,
    alter column source_url drop not null,
    drop constraint if exists changes_kind_check,
    add constraint changes_kind_check
        check (kind in ('evidence_added', 'evidence_withdrawn', 'relationship_changed',
                        'marked_done', 'done_withdrawn')),
    drop constraint if exists changes_names_its_source,
    add constraint changes_names_its_source
        check (kind in ('marked_done', 'done_withdrawn')
               or num_nulls(evidence_id, source_title, source_url) = 0);
