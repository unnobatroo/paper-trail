"""embedders: fastembed or model2vec offline, an openai-style server for real, hashing for tests"""

from __future__ import annotations

import hashlib
import os
import threading
from abc import ABC, abstractmethod
from typing import Any

import openai

from .client import model_client

# ~220mb onnx, fine on cpu
DEFAULT_EMBED_MODEL = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"


class EmbeddingProvider(ABC):
    model_name: str  # cache key, vectors from different models never mix

    @abstractmethod
    def embed(self, texts: list[str]) -> list[list[float]]: ...


class LocalEmbedder(EmbeddingProvider):
    def __init__(self, model: str = DEFAULT_EMBED_MODEL, cache_dir: str | None = None):
        self.model_name, self._cache_dir = model, cache_dir
        self._model = None
        self._lock = threading.Lock()

    def embed(self, texts: list[str]) -> list[list[float]]:
        # lazy, loading at boot froze small boxes
        with self._lock:
            if self._model is None:
                os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
                from fastembed import TextEmbedding
                self._model = TextEmbedding(model_name=self.model_name, cache_dir=self._cache_dir,
                                            threads=min(4, os.cpu_count() or 1))
        return [list(map(float, v)) for v in self._model.embed(texts)]


class StaticEmbedder(EmbeddingProvider):
    """model2vec static embeddings: a lookup + mean, no transformer, ms per batch on any cpu"""

    def __init__(self, model: str, cache_dir: str | None = None):
        self.model_name = f"model2vec:{model}"
        self._repo, self._cache_dir = model, cache_dir
        self._model = None
        self._lock = threading.Lock()

    def embed(self, texts: list[str]) -> list[list[float]]:
        with self._lock:
            if self._model is None:
                from huggingface_hub import snapshot_download
                from huggingface_hub.errors import LocalEntryNotFoundError
                from model2vec import StaticModel
                # snapshot first, from_pretrained has no cache_dir and re-downloads,
                # cache before network so an offline worker doesn't wait on a timeout
                args: dict[str, Any] = dict(cache_dir=self._cache_dir,
                                            allow_patterns=["*.json", "*.safetensors"])
                try:
                    path = snapshot_download(self._repo, local_files_only=True, **args)
                except LocalEntryNotFoundError:
                    path = snapshot_download(self._repo, **args)
                self._model = StaticModel.from_pretrained(path)
        return self._model.encode(texts).astype(float).tolist()


# how many times a text too long for the embedding model is cut by a quarter before giving up
_CUTS = 6


def _too_long(exc: Exception) -> bool:
    """the server refused the input for its length (vllm: "maximum context length")"""
    return "context length" in str(exc).lower() or "too long" in str(exc).lower()


class HttpEmbedder(EmbeddingProvider):
    def __init__(self, client, model: str, batch_size: int = 16):
        self.model_name = f"openai:{model}"
        self._client, self._model, self._batch = client, model, batch_size

    def embed(self, texts: list[str]) -> list[list[float]]:
        out = []
        for i in range(0, len(texts), self._batch):
            batch = texts[i:i + self._batch]
            try:
                out += self._embed_batch(batch)
            except openai.BadRequestError as exc:
                if not _too_long(exc):
                    raise
                # a chunk of numbers and symbols can exceed the model's context in tokens
                # though not in characters: the rest of the batch shouldn't fail with it
                out += [self._embed_fitting(text) for text in batch]
        return out

    def _embed_batch(self, batch: list[str]) -> list[list[float]]:
        # float, the sdk asks for base64 by default and not every server does it
        resp = self._client.embeddings.create(model=self._model, input=batch,
                                              encoding_format="float")
        rows = sorted(resp.data, key=lambda r: r.index)
        if [r.index for r in rows] != list(range(len(batch))):
            raise ValueError(f"sent {len(batch)} texts, got indices {[r.index for r in rows]}")
        return [list(map(float, r.embedding)) for r in rows]

    def _embed_fitting(self, text: str) -> list[float]:
        """one text, cut down until the model takes it: its start stands for it (the lexical
        index keeps the whole chunk)"""
        for _ in range(_CUTS):
            try:
                return self._embed_batch([text])[0]
            except openai.BadRequestError as exc:
                if not _too_long(exc) or len(text) < 2:
                    raise
                text = text[: len(text) * 3 // 4]
        return self._embed_batch([text])[0]


class HashingProvider(EmbeddingProvider):
    """token-hash vectors for tests, meaningless but the pipeline runs"""

    DIM = 384
    model_name = "hashing"

    def embed(self, texts: list[str]) -> list[list[float]]:
        out = []
        for text in texts:
            vec = [0.0] * self.DIM
            for token in text.lower().split():
                vec[int(hashlib.md5(token.encode()).hexdigest(), 16) % self.DIM] += 1.0
            out.append(vec)
        return out


def get_provider(model: str, base_url: str | None = None, api_key: str | None = None,
                 cache_dir: str | None = None) -> EmbeddingProvider:
    """"openai:<model>" -> server, "model2vec:<repo>" -> static, "hashing" -> stub,
    anything else -> local fastembed"""
    if model == "hashing":
        return HashingProvider()
    if model.startswith("openai:"):
        return HttpEmbedder(model_client(base_url, api_key), model.removeprefix("openai:"))
    if model.startswith("model2vec:"):
        return StaticEmbedder(model.removeprefix("model2vec:"), cache_dir)
    return LocalEmbedder(model or DEFAULT_EMBED_MODEL, cache_dir)
