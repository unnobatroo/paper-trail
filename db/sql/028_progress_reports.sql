-- the municipality's own progress reports among the sources. marked by a person, because an
-- address or a title can't tell: the evidence search has the judge read every passage of these,
-- and what they say is the city's word about itself
alter table official_sources add column if not exists progress_report boolean not null default false;
