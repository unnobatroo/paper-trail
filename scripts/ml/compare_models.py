"""save what a model answers, so that scoring can wait for people's labels

  uv run python scripts/ml/compare_models.py read strategy.pdf --prompt today \\
    --base-url http://127.0.0.1:18001/v1 --model M --revision R --out M/today.json
  uv run python scripts/ml/compare_models.py ask promises.jsonl --prompt prompt.md \\
    --schema schema.json --base-url http://127.0.0.1:18001/v1 --model M --revision R --out M/q.jsonl

read runs the app's own extractor over every page. --prompt today is the app's prompt as it is.
--prompt statements changes one thing: the model also says what kind of statement each item is,
and code drops what isn't a target, an action or a goal. `correctness_check.py score --answers`
compares the saved files with people's labels.
ask sends one request per line of a jsonl file and saves the raw answers.
an --out that exists is skipped. deploy/gpu/compare_models.sh runs all of it on a rented gpu
"""

import argparse
import hashlib
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from types import SimpleNamespace
from typing import Literal, get_args

from common import PROFILES, read_jsonl
from pydantic import BaseModel, ConfigDict

from paper_trail.domain.models import DocumentPage
from paper_trail.ml.asking import ReadReport, _Item, _Reply
from paper_trail.ml.client import ask_json, model_client
from paper_trail.ml.extraction import LLMExtractor, extraction_prompt
from paper_trail.ml.lang import LanguageProfile
from paper_trail.sources.pdf import read_pages

CONCURRENCY = 8  # the same for every model, so that their answers compare
TIMEOUT = 600  # a big model's longest answer takes over the app's 2 minutes when 8 run at once
Statement = Literal["measurable target", "concrete action", "broad goal", "fact or forecast",
                    "wish or opinion", "another body's programme", "heading"]
KEPT = get_args(Statement)[:3]
NOTE = ("jismailov/paper-trail-extract-4b was trained on the prompt “today”, so “statements” may "
        "hurt it. The other models weren't trained on either.")


class StatementItem(_Item):
    statement: Statement


class StatementReply(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[StatementItem]


def statement_prompt(profile: LanguageProfile, pages: list[DocumentPage]) -> str:
    """the app's prompt, with one more field in the list and in its example"""
    prompt = extraction_prompt(profile, pages)
    for before, more in (
            ("excerpt: one short verbatim quote from that page supporting it\n",
             "  statement: what the quote is, one of " + " | ".join(get_args(Statement)) + "\n"),
            ('"excerpt": "Install green roofs on four primary schools by 2027."',
             ', "statement": "concrete action"')):
        if before not in prompt:
            raise SystemExit(f"the app's prompt changed, it no longer has: {before}")
        prompt = prompt.replace(before, before + more, 1)
    return prompt


class StatementExtractor(LLMExtractor):
    def _ask(self, pages: list[DocumentPage]) -> _Reply | None:
        reply = ask_json(self._client, self._model, statement_prompt(self._profile, pages),
                         StatementReply, "policy_candidates", self._max_tokens)
        if reply is None:
            return None
        return _Reply(items=[i for i in reply.items if i.statement in KEPT])


PROMPTS = {"today": (LLMExtractor, extraction_prompt, _Reply),
           "statements": (StatementExtractor, statement_prompt, StatementReply)}


def recording(client, answers: list[dict]) -> SimpleNamespace:
    """the client, keeping every raw answer, also one the extractor can't use"""
    def create(**request):
        reply = client.chat.completions.create(**request)
        page = re.findall(r"^--- page (\d+) ---$", request["messages"][0]["content"], re.M)[0]
        answers.append({"page": int(page),
                        "finish_reason": reply.choices[0].finish_reason,
                        "content": reply.choices[0].message.content})
        return reply
    return SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))


def read(client, args) -> str:
    pages = read_pages(args.file)
    profile = LanguageProfile.load(PROFILES / f"{args.lang}.json")
    extractor, prompt, reply = PROMPTS[args.prompt]
    asked = prompt(profile, []) + json.dumps(reply.model_json_schema())
    answers: list[dict] = []
    report = ReadReport()
    start = time.monotonic()
    # one page a time, as the wiki says for this model and as it was trained
    windows = extractor(recording(client, answers), args.model, profile, window=1,
                        concurrency=CONCURRENCY).extract_windows(pages, report)
    items = [c for _, found in windows for c in found]
    if report.api_failed:
        raise SystemExit(f"requests failed on pages {sorted(report.api_failed)}, nothing saved. "
                         "run it again")
    print(f"{len(items)} items, no usable answer for {len(report.unread)} of {len(pages)} pages")
    return json.dumps({
        "model": args.model, "revision": args.revision, "prompt": args.prompt, "note": NOTE,
        "prompt_sha256": hashlib.sha256(asked.encode()).hexdigest(),
        "seconds": round(time.monotonic() - start), "pages": len(pages),
        "unread": sorted(report.unread),
        "items": [{"page": c.source_page, "type": c.suggested_type, "title": c.normalized_title,
                   "text": c.text, "quote": c.source_excerpt}
                  for c in sorted(items, key=lambda c: c.source_page)],
        "answers": sorted(answers, key=lambda a: a["page"])}, ensure_ascii=False, indent=1)


def ask(client, args) -> str:
    lines = read_jsonl(args.file)
    text = args.prompt.read_text(encoding="utf-8")
    template = re.sub(r"\A<!--.*?-->\s*", "", text, flags=re.S)
    schema = {"name": args.schema.stem, "strict": True,
              "schema": json.loads(args.schema.read_text(encoding="utf-8"))}

    def answer(line: dict) -> str:
        prompt = re.sub(r"\{(\w+)\}", lambda field: str(line[field[1]] or ""), template)
        reply = client.chat.completions.create(
            model=args.model, temperature=0, max_tokens=1024,
            messages=[{"role": "user", "content": prompt}],
            response_format={"type": "json_schema", "json_schema": schema}).choices[0]
        return json.dumps({
            "id": line["id"], "set": line["set"], "model": args.model, "revision": args.revision,
            "prompt_sha256": hashlib.sha256(text.encode()).hexdigest(),
            "finish_reason": reply.finish_reason, "answer": reply.message.content,
        }, ensure_ascii=False) + "\n"
    with ThreadPoolExecutor(CONCURRENCY) as pool:
        out = list(pool.map(answer, lines))
    print(f"{len(out)} answers")
    return "".join(out)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = ap.add_subparsers(required=True)
    r = commands.add_parser("read", help="extract from every page of a strategy")
    r.add_argument("file", type=Path, help="the strategy's pdf")
    r.add_argument("--prompt", choices=PROMPTS, required=True)
    r.add_argument("--lang", default="hu", help="a profile in tests/fixtures/profiles")
    a = commands.add_parser("ask", help="one request per line of a jsonl file")
    a.add_argument("file", type=Path, help="jsonl with id, set and the fields the prompt names")
    a.add_argument("--prompt", type=Path, required=True, help="text with {fields} to fill")
    a.add_argument("--schema", type=Path, required=True, help="json schema of an answer")
    for command, run in ((r, read), (a, ask)):
        command.add_argument("--base-url", required=True)
        command.add_argument("--key", default="local")
        command.add_argument("--model", required=True)
        command.add_argument("--revision", required=True, help="the one the server loaded")
        command.add_argument("--out", type=Path, required=True)
        command.set_defaults(run=run)
    args = ap.parse_args()
    if args.out.exists():
        print(f"{args.out} is there already, skipped")
        return
    saved = args.run(model_client(args.base_url, args.key, timeout=TIMEOUT), args)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    # whole or not at all: a file that exists is skipped next time
    unfinished = args.out.with_name(f"{args.out.name}.tmp")
    unfinished.write_text(saved, encoding="utf-8")
    unfinished.replace(args.out)


if __name__ == "__main__":
    main()
