-- corpus items are found by the page they were read into (reset, the corpus search's join),
-- and corpus_items.page_id had no index
create index if not exists corpus_items_page on corpus_items (page_id);
