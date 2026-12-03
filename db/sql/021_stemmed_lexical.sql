-- the lexical side of the evidence search stems with postgres (the profile's ts_config,
-- 'hungarian' for hu) instead of matching huspacy lemmas. on the retrieval benchmark (125
-- documents, 36 queries) stems beat lemmas after the reranker, ndcg@10 0.568 against 0.513,
-- and lemmatizing took five sixths of the time spent indexing a page. the stems are stored per chunk,
-- written with it in the deployment's own config, so a gin index can serve the whole corpus
drop index if exists chunks_lemma_search_gin;
alter table chunks drop column if exists lemma_search;
alter table chunks drop column if exists lemma_text;
-- the vectors' cache key named the lemmatizer, so every cached chunk is now stale. chunks are
-- a cache of fetched pages: a search embeds a page again the next time it reads it
delete from chunks;
alter table chunks add column if not exists lexical tsvector not null;
create index if not exists chunks_lexical_gin on chunks using gin(lexical);
