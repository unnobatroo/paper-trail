"""passage-level language analysis, heavy models only load when picked"""
from dataclasses import dataclass, field
from threading import Lock


@dataclass
class Analysis:
    lemmas: list[str] = field(default_factory=list)
    organisations: list[str] = field(default_factory=list)
    locations: list[str] = field(default_factory=list)
    dates: list[str] = field(default_factory=list)


# huspacy's lemmatizers read the tagger and morphologizer, never these
_NOT_FOR_LEMMAS = ["parser", "ner"]
# chunks per batch. the lemmatizer scores every token against ~4,000 lemma classes at once, so
# a batch of a whole long page (~26,000 tokens) needs a 400 mb array; 8 chunks of ~2,400
# characters stay near 70 mb and keep most of the batching gain
_LEMMA_BATCH = 8


def _lemmas(doc) -> list[str]:
    return [t.lemma_.lower() for t in doc if not t.is_space and not t.is_punct]


class HuSpacyAnalyzer:
    def __init__(self, model: str = "hu_core_news_lg"):
        self._model = model
        self._nlp = None
        self._lock = Lock()

    def _loaded(self):
        if self._nlp is None:
            with self._lock:
                if self._nlp is None:
                    import spacy
                    self._nlp = spacy.load(self._model)
        return self._nlp

    def lemmatize(self, passages: list[str]) -> list[list[str]]:
        """lemmas only, for indexing: batched, without the parser and the entity tagger, which
        lemmas don't use (same lemmas, about half the time on a page's chunks)"""
        docs = self._loaded().pipe(passages, disable=_NOT_FOR_LEMMAS, batch_size=_LEMMA_BATCH)
        return [_lemmas(doc) for doc in docs]

    def analyze(self, passage: str) -> Analysis:
        doc = self._loaded()(passage)
        return Analysis(
            lemmas=_lemmas(doc),
            organisations=list(dict.fromkeys(e.text for e in doc.ents if e.label_ == "ORG")),
            locations=list(dict.fromkeys(e.text for e in doc.ents if e.label_ in {"LOC", "GPE"})),
            dates=list(dict.fromkeys(e.text for e in doc.ents if e.label_ == "DATE")),
        )
