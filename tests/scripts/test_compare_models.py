"""what a model answers is saved whole. the model is a small local server"""

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import compare_models
import pytest

from paper_trail.domain.models import DocumentPage
from paper_trail.ml.extraction import extraction_prompt
from tests.profiles import HU

PAGES = [DocumentPage(page_number=1, text="Padot építünk a téren. Kevesebb eső várható."),
         DocumentPage(page_number=2, text="Ezt az oldalt nem érti.")]


def item(excerpt: str, statement: str) -> dict:
    return {"type": "measure", "normalized_title": excerpt, "text": excerpt, "page": 1,
            "excerpt": excerpt, "statement": statement}


@pytest.fixture
def model():
    """answers page 1 with two items and page 2 with broken json, refuses a text that only has
    "leáll", and keeps every request"""
    requests = []

    class Model(BaseHTTPRequestHandler):
        def do_POST(self):
            request = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            requests.append(request)
            schema = json.dumps(request["response_format"])
            items = [item("Padot építünk a téren", "concrete action"),
                     item("Kevesebb eső várható", "fact or forecast")]
            if "statement" not in schema:
                items = [{k: v for k, v in i.items() if k != "statement"} for i in items]
            content = json.dumps({"items": items})
            if "nem érti" in request["messages"][0]["content"]:
                content = '{"items": ['
            elif "leáll" in request["messages"][0]["content"]:
                self.send_error(400)
                return
            body = json.dumps({"id": "1", "object": "chat.completion", "created": 1, "model": "m",
                               "choices": [{"index": 0, "finish_reason": "stop", "message": {
                                   "role": "assistant", "content": content}}]}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args):
            pass
    server = HTTPServer(("127.0.0.1", 0), Model)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/v1", requests
    server.shutdown()
    server.server_close()


def run(monkeypatch, url, *args):
    monkeypatch.setattr("sys.argv", ["compare_models.py", *map(str, args), "--base-url", url,
                                     "--model", "m", "--revision", "abc"])
    compare_models.main()


def test_both_prompts_are_read_and_saved_once(monkeypatch, model, tmp_path):
    url, requests = model
    monkeypatch.setattr(compare_models, "read_pages", lambda _: PAGES)
    saved = {}
    for prompt in compare_models.PROMPTS:
        out = tmp_path / f"{prompt}.json"
        run(monkeypatch, url, "read", "x.pdf", "--prompt", prompt, "--out", out)
        saved[prompt] = json.loads(out.read_text())
        asked = len(requests)
        run(monkeypatch, url, "read", "x.pdf", "--prompt", prompt, "--out", out)
        assert len(requests) == asked  # saved already
    # today's is the app's own request
    assert requests[0]["messages"][0]["content"] in {extraction_prompt(HU, [p]) for p in PAGES}
    today, statements = saved["today"], saved["statements"]
    assert [i["title"] for i in today["items"]] == ["Padot építünk a téren", "Kevesebb eső várható"]
    # the forecast is dropped, and stays in the raw answers
    assert [i["title"] for i in statements["items"]] == ["Padot építünk a téren"]
    assert "fact or forecast" in statements["answers"][0]["content"]
    assert today["unread"] == statements["unread"] == [2]
    assert statements["answers"][-1] == {"page": 2, "finish_reason": "stop",
                                         "content": '{"items": ['}
    assert today["prompt_sha256"] != statements["prompt_sha256"]
    assert (today["model"], today["revision"], today["pages"]) == ("m", "abc", 2)


def test_nothing_is_saved_when_a_request_failed(monkeypatch, model, tmp_path):
    # the whole page gets a broken answer, then the request for its second half fails
    page = DocumentPage(page_number=2, text="Ezt nem érti.\nItt leáll.")
    monkeypatch.setattr(compare_models, "read_pages", lambda _: [PAGES[0], page])
    with pytest.raises(SystemExit, match=r"failed on pages \[2\], nothing saved"):
        run(monkeypatch, model[0], "read", "x.pdf", "--prompt", "today",
            "--out", tmp_path / "today.json")
    assert list(tmp_path.iterdir()) == []


def test_a_half_written_file_isnt_taken_for_a_finished_one(monkeypatch, model, tmp_path):
    def disk_full(path, text, **_):
        path.write_bytes(text.encode()[:20])
        raise OSError("disk full")
    monkeypatch.setattr(compare_models, "read_pages", lambda _: PAGES)
    monkeypatch.setattr(Path, "write_text", disk_full)
    out = tmp_path / "today.json"
    with pytest.raises(OSError, match="disk full"):
        run(monkeypatch, model[0], "read", "x.pdf", "--prompt", "today", "--out", out)
    assert not out.exists()


def test_the_statement_prompt_only_adds_to_the_apps():
    ours = compare_models.statement_prompt(HU, PAGES)
    line = next(l for l in ours.splitlines(keepends=True) if l.startswith("  statement: "))
    assert '"statement": "concrete action"' in ours
    rest = ours.replace(line, "").replace(', "statement": "concrete action"', "")
    assert rest == extraction_prompt(HU, PAGES)


def test_every_line_of_a_file_is_asked(monkeypatch, model, tmp_path):
    url, requests = model
    for name, text in (("in.jsonl", '{"id": 1, "set": "a", "title": "Pad {x}", "summary": null}\n'
                                    '{"id": 1, "set": "b", "title": "nem érti", "summary": "s"}\n'),
                       ("prompt.md", "<!-- not sent -->\nPromise: {title}\nDetails: {summary}\n"),
                       ("schema.json", '{"type": "object"}')):
        (tmp_path / name).write_text(text)
    run(monkeypatch, url, "ask", tmp_path / "in.jsonl", "--prompt", tmp_path / "prompt.md",
        "--schema", tmp_path / "schema.json", "--out", tmp_path / "new" / "out.jsonl")
    assert {r["messages"][0]["content"] for r in requests} == {
        "Promise: Pad {x}\nDetails: \n", "Promise: nem érti\nDetails: s\n"}
    assert all(r["temperature"] == 0 for r in requests)
    first, second = map(json.loads, (tmp_path / "new" / "out.jsonl").read_text().splitlines())
    assert (first["set"], first["model"], first["revision"]) == ("a", "m", "abc")
    # an answer that isn't json is saved as it came
    assert (second["set"], second["answer"]) == ("b", '{"items": [')
