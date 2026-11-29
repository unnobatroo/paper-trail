import json
from types import SimpleNamespace

import httpx
import pytest
from openai import OpenAI

from paper_trail.ml.embeddings import (
    HashingProvider,
    HttpEmbedder,
    LocalEmbedder,
    StaticEmbedder,
    get_provider,
)


def _server(calls, shuffle=True):
    """fake sdk client, vector value = input length so order mixups show"""
    def create(model, input, encoding_format):
        calls.append(input)
        idx = list(range(len(input)))[::-1] if shuffle else list(range(len(input)))
        return SimpleNamespace(data=[SimpleNamespace(index=i, embedding=[float(len(input[i])), 0.0])
                                     for i in idx])
    return SimpleNamespace(embeddings=SimpleNamespace(create=create))


def test_batches_and_keeps_input_order():
    calls = []
    embedder = HttpEmbedder(_server(calls), "m", batch_size=2)
    vecs = embedder.embed(["a", "bb", "ccc", "dddd", "eeeee"])
    assert [v[0] for v in vecs] == [1.0, 2.0, 3.0, 4.0, 5.0]
    assert [len(c) for c in calls] == [2, 2, 1]


def test_model_name_is_prefixed():
    assert HttpEmbedder(_server([]), "Qwen/Qwen3-Embedding-0.6B").model_name == (
        "openai:Qwen/Qwen3-Embedding-0.6B")


def test_bad_indices_raise():
    # index 0 twice, 1 missing: would silently misalign vectors
    rows = [SimpleNamespace(index=0, embedding=[1.0]), SimpleNamespace(index=0, embedding=[2.0])]
    client = SimpleNamespace(embeddings=SimpleNamespace(
        create=lambda **kw: SimpleNamespace(data=rows)))
    with pytest.raises(ValueError):
        HttpEmbedder(client, "m").embed(["a", "b"])


def test_real_sdk_sends_key_path_and_float_encoding():
    seen = {}

    def handler(request: httpx.Request):
        seen.update(url=str(request.url), auth=request.headers["authorization"],
                    body=json.loads(request.content))
        return httpx.Response(200, json={"object": "list", "model": "m", "data": [
            {"object": "embedding", "index": 0, "embedding": [0.5, 0.25]}]})
    client = OpenAI(base_url="https://goethe:8443/v1", api_key="s3cret",
                    http_client=httpx.Client(transport=httpx.MockTransport(handler)))
    assert HttpEmbedder(client, "m").embed(["a"]) == [[0.5, 0.25]]
    assert seen["url"] == "https://goethe:8443/v1/embeddings"
    assert seen["auth"] == "Bearer s3cret"
    assert seen["body"]["encoding_format"] == "float"


def test_get_provider_picks_by_name():
    assert isinstance(get_provider("hashing"), HashingProvider)
    assert isinstance(get_provider("openai:m", base_url="http://x/v1"), HttpEmbedder)
    assert isinstance(get_provider("some/fastembed-model"), LocalEmbedder)
    with pytest.raises(ValueError):
        get_provider("openai:m")  # no server url


def test_model2vec_prefix_picks_static():
    embedder = get_provider("model2vec:minishlab/potion-multilingual-128M")
    assert isinstance(embedder, StaticEmbedder)
    assert embedder.model_name == "model2vec:minishlab/potion-multilingual-128M"


def test_model2vec_loads_cache_first_and_keeps_order(monkeypatch):
    import huggingface_hub
    import model2vec
    import numpy as np
    from huggingface_hub.errors import LocalEntryNotFoundError

    calls, loaded = [], []

    def snapshot(repo, local_files_only=False, **kw):
        calls.append((repo, local_files_only, kw["cache_dir"], kw["allow_patterns"]))
        if local_files_only:
            raise LocalEntryNotFoundError("not cached")
        return "/models/snap"

    class Model:
        def encode(self, texts):
            return np.array([[float(len(t)), 0.0] for t in texts], dtype=np.float32)

    monkeypatch.setattr(huggingface_hub, "snapshot_download", snapshot)
    monkeypatch.setattr(model2vec.StaticModel, "from_pretrained",
                        staticmethod(lambda path: loaded.append(path) or Model()))
    embedder = StaticEmbedder("org/m", cache_dir="/cache")
    assert embedder.embed(["a", "bbb", "cc"]) == [[1.0, 0.0], [3.0, 0.0], [2.0, 0.0]]
    embedder.embed(["x"])  # loads once
    assert [c[1] for c in calls] == [True, False]  # cache first, then the network
    assert calls[0][0] == "org/m" and calls[0][2] == "/cache"
    assert "*.safetensors" in calls[0][3] and loaded == ["/models/snap"]


def test_a_text_too_long_for_the_model_is_cut_until_it_fits_and_the_batch_survives():
    import openai

    def create(model, input, encoding_format):
        if any(len(t) > 10 for t in input):
            raise openai.BadRequestError(
                "This model's maximum context length is 2048 tokens.",
                response=httpx.Response(400, request=httpx.Request("POST", "http://x/v1")),
                body=None)
        return SimpleNamespace(data=[SimpleNamespace(index=i, embedding=[float(len(t)), 0.0])
                                     for i, t in enumerate(input)])

    client = SimpleNamespace(embeddings=SimpleNamespace(create=create))
    vecs = HttpEmbedder(client, "m", batch_size=4).embed(["short", "x" * 16])
    assert vecs[0][0] == 5.0  # the short one as it is
    assert vecs[1][0] <= 10  # the long one cut down to what the model takes


def test_other_bad_requests_still_fail():
    import openai

    def create(model, input, encoding_format):
        raise openai.BadRequestError(
            "unknown model", response=httpx.Response(400, request=httpx.Request("POST", "http://x")),
            body=None)

    with pytest.raises(openai.BadRequestError):
        HttpEmbedder(SimpleNamespace(embeddings=SimpleNamespace(create=create)), "m").embed(["a"])
