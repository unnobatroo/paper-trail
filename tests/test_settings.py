import pytest
from pydantic import ValidationError

from paper_trail.settings import Settings


def config(**overrides):
    values = dict(_env_file=None, APP_ENV="production",
        DATABASE_URL="postgresql://user:pass@db/paper_trail",
        JOB_MODE="external", REVIEW_KEY="x" * 32,
        EMBED_MODEL="openai:Qwen/Qwen3-Embedding-0.6B",
        EMBED_BASE_URL="https://goethe:8443/v1",
        RERANKER="none")
    values.update(overrides)
    return Settings(**values)


@pytest.mark.parametrize("bad", [
    {"REVIEW_KEY": ""}, {"JOB_MODE": "internal"},
    {"DATABASE_URL": "mysql://x/y"},
    {"EMBED_BASE_URL": "file:///tmp/model"},
    {"RERANKER": "goethe"},  # no rerank url
])
def test_production_fails_closed(bad):
    with pytest.raises(ValidationError):
        config(**bad)


def test_production_configuration():
    assert config().environment == "production"


@pytest.mark.parametrize("bad", [
    {"DATABASE_URL": None},                                 # a missing setting
    {"DATABASE_URL": "mysql://user:made-up-secret@db/x"},   # a refused one
    {"RERANK_K": "made-up-secret"},                         # one of the wrong type
])
def test_errors_do_not_show_secrets(bad, monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    values = {"TYPESAFE_API_KEY": "made-up-secret", "DATABASE_URL": "postgresql://db/x"} | bad
    with pytest.raises(ValidationError) as error:
        Settings(_env_file=None, **{k: v for k, v in values.items() if v is not None})
    assert "secret" not in str(error.value)


def test_readers_messages_need_a_long_secret_and_a_review_key():
    assert config(ALTCHA_SECRET="s" * 32).altcha_secret == "s" * 32
    with pytest.raises(ValidationError, match="32 characters"):
        config(ALTCHA_SECRET="short")
    with pytest.raises(ValidationError, match="review key"):
        config(APP_ENV="development", ALTCHA_SECRET="s" * 32, REVIEW_KEY="")


def test_the_review_key_loses_a_pasted_line_break():
    assert config(REVIEW_KEY="x" * 32 + " \n").review_key == "x" * 32
    with pytest.raises(ValidationError, match="only spaces"):
        config(APP_ENV="development", REVIEW_KEY="  ")
