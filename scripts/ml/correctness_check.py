"""how right Paper Trail is, measured against people, in two rounds

  APP=https://paper-trail-demo.vercel.app
  uv run python scripts/ml/correctness_check.py draw-promises --app $APP --pdf strategy.pdf \\
    --out round-1 --seed 20261224
  uv run python scripts/ml/correctness_check.py draw-evidence promises-anna.xlsx \\
    promises-bence.xlsx --sample round-1/sample.json --app $APP --out round-2 --seed 20261224
  uv run python scripts/ml/correctness_check.py score promises-*.xlsx evidence-*.xlsx \\
    --sample round-1/sample.json round-2/sample.json --app $APP
  uv run python scripts/ml/correctness_check.py score promises-*.xlsx \\
    --sample round-1/sample.json --answers out/*/today.json out/*/statements.json

round 1 asks which entries are real promises and which promises are missing. round 2 asks about the
evidence, only for promises a person confirmed in round 1. score works with round 1 alone.
keep sample.json away from the people: it says what the app thinks, the workbooks never do.
score reads the app's answers when it runs, so the same labels measure every later version.
--answers scores what compare_models.py saved instead, on the pages people finished
"""

import argparse
import json
import math
import random
import re
from collections import Counter
from itertools import combinations
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

import correctness_guide as guide
import requests
from label_agreement import kappa
from openpyxl import Workbook, load_workbook
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.worksheet.hyperlink import Hyperlink
from pypdf import PdfReader, PdfWriter
from scipy.stats import binomtest

from paper_trail.ml.quotes import norm, same_passage, squash
from paper_trail.services.evidence.finding import address as page_address
from paper_trail.services.workspace_service import display_title
from paper_trail.sources.pdf import read_pages

YES_NO = ("Yes", "No")
# the columns a person fills, with their choices; None = free text
KIND, WORDING, FITS, NOTE = "Kind", "Wording", "Does the title fit the quote?", "Note"
OUTCOME, SOURCE, QUOTE = "Outcome", "Best source (web address)", "Exact quote from the source"
RELATION, FINISHED, WORDS, ON_PAGE = ("What is the passage to the promise?", "Page finished?",
                                      "Exact words copied from the page", "On page")
TO_FILL = {
    "Promises": {KIND: guide.KINDS, WORDING: guide.WORDINGS, FITS: YES_NO, NOTE: None},
    "Evidence": {OUTCOME: guide.OUTCOMES, SOURCE: None, QUOTE: None, "Date of the source": None,
                 NOTE: None},
    "Passages": {RELATION: tuple(guide.RELATIONS.values()), NOTE: None},
}
# a line of the missed promises, the pages to pick from come with the sample
LINE = {ON_PAGE: None, WORDS: None, KIND: guide.KINDS[:3], WORDING: guide.WORDINGS}
NAME_CELL = "B3"

# pages of the strategy itself, without its cover, contents and annexes
PAGES, MIN_WORDS = range(5, 155), 50
WIDTHS = {ON_PAGE: 14, FINISHED: 14, WORDING: 14, WORDS: 45, QUOTE: 45}  # to fill, else 28
MAX_LINES = 27  # what fits in excel's highest row, the rest of a text would be out of sight
LINES = 300  # empty lines with dropdowns for missed promises


# the app's answers

def app_answers(app: str) -> dict:
    """every row, the promises among them the site shows, and the links between promises and
    sources with their passages, which the workspace leaves out"""
    def get(path: str):
        reply = requests.get(f"{app.rstrip('/')}{path}", timeout=120)
        reply.raise_for_status()
        return reply.json()
    workspace = get("/api/workspace")
    # as the site's toPromises: confirmed by a person, with something to look for
    shown = [r for r in workspace["rows"] if r["verdict"] and confirmed(r)]
    return {"all": workspace["rows"], "rows": shown,
            "links": get("/api/links"),
            "documents": workspace["documents"]}


def saved_answers(saved: dict) -> dict:
    """a model's items from compare_models.py, in the shape of the site's promises"""
    return {"rows": [{"title": i["title"], "group": [{
        "source_page": i["page"], "source_excerpt": i["quote"], "normalized_title": i["title"],
        "review_status": "accepted"}]} for i in saved["items"]]}


def confirmed(row: dict) -> list[dict]:
    return [m for m in row["group"] if m["review_status"] == "accepted"]


def title_of(row: dict) -> str:
    return readable(display_title(row["title"]))


def row_now(item: dict, app: dict) -> dict | None:
    """a sampled promise as the site shows it now, if it does. by its commitment, since row ids
    can change"""
    return next((r for r in app["rows"]
                 if {c["id"] for c in r["commitments"]} & set(item["commitments"])), None)


def label(link: dict) -> str:
    return guide.RELATIONS[link["link"]["relationship"] or link["link"]["suggested_relationship"]]


def standing(link: dict) -> bool:
    """not rejected by a person, so the site may show it"""
    return link["link"]["review_status"] != "rejected"


def links_of(row: dict, app: dict) -> list[dict]:
    ids = {c["id"] for c in row["commitments"]}
    return [l for l in app["links"] if l["link"]["commitment_id"] in ids]


# draw

def item(row: dict, app: dict, mention: dict | None = None, **more) -> dict:
    m = mention or (confirmed(row) or row["group"])[0]
    return {"row": row["id"], "commitments": [c["id"] for c in row["commitments"]],
            "title": title_of(row), "quote": squash(readable(m["source_excerpt"])),
            "page": m["source_page"], "document": app["documents"].get(str(m["document_id"])),
            **more}


def some(pool: list, n: int, rng: random.Random) -> list:
    return rng.sample(pool, min(n, len(pool)))


def shares(n: int, both: int, rng: random.Random) -> list[str]:
    who = (["Both"] * both + ["Person 1", "Person 2"] * n)[:n]
    rng.shuffle(who)
    return who


def numbered(items: list[dict], letter: str, both: int, rng: random.Random) -> list[dict]:
    rng.shuffle(items)
    return [{"id": f"{letter}{n}", "who": who, **i} for n, (i, who) in
            enumerate(zip(items, shares(len(items), both, rng), strict=True), 1)]


def sample_promises(app: dict, pages: list[int], seed: int) -> dict:
    rows = sorted(app["all"], key=lambda r: r["id"])
    rng = random.Random(f"{seed} promises")
    promises = numbered([item(r, app) for r in some(rows, 50, rng)], "P", 50, rng)
    rng = random.Random(f"{seed} pages")
    drawn = sorted(some(pages, 15, rng))
    return {"Promises": promises,
            "pages": [{"page": p, "who": who}
                      for p, who in zip(drawn, shares(len(drawn), 5, rng), strict=True)]}


def confirmed_promises(people: list[dict], sample: dict, app: dict) -> tuple[list[dict], list[str]]:
    """the promises the app shows that people called a target or an action in round 1, and the
    ones where somebody else said otherwise"""
    items = {i["id"]: i for i in sample["Promises"]}
    said: dict[int, list[tuple[str, str]]] = {}
    for person in people:
        judged = [(row_now(items[key], app), a[KIND])
                  for key, a in person["Promises"].items() if KIND in a]
        judged += [(row, l[KIND]) for l in person["lines"] for row in matching(l, app)]
        for row, kind in judged:
            if row:
                said.setdefault(row["id"], []).append((person["name"], kind))
    rows, disputed = [], []
    for row in sorted(app["rows"], key=lambda r: r["id"]):
        answers = said.get(row["id"], [])
        real = [kind in guide.CHECKABLE for _, kind in answers]
        if real and all(real):
            rows.append(row)
        elif any(real):
            disputed.append(f"{title_of(row)}: "
                            + ", ".join(f"{name} says {kind}" for name, kind in answers))
    return rows, disputed


def sample_evidence(rows: list[dict], app: dict, seed: int) -> dict:
    rng = random.Random(f"{seed} evidence")
    evidence = [item(r, app, gap=r["verdict"] == "gap") for r in some(rows, 50, rng)]
    evidence = numbered(evidence, "E", len(evidence) // 5, rng)
    rng = random.Random(f"{seed} passages")
    passages = []
    for row, link in balanced(rows, app, rng, 50):
        commitment = link["link"]["commitment_id"]
        made_from = {c["id"]: c["candidate_id"] for c in row["commitments"]}[commitment]
        mention = next((m for m in row["group"] if m["id"] == made_from), None)
        passages.append(item(row, app, mention, commitment=commitment, url=link["evidence"]["url"],
                             passage=link["evidence"]["snippet"], label=label(link)))
    return {"Evidence": evidence,
            "Passages": numbered(passages, "L", len(passages) * 3 // 10, rng)}


def balanced(rows: list[dict], app: dict, rng: random.Random, n: int) -> list[tuple[dict, dict]]:
    """links taken label by label in turn, so a rare label runs out before a common one fills
    the sample; another promise each time while there is one"""
    pools: dict[str, list] = {name: [] for name in guide.RELATIONS.values()}
    for row in rows:
        for link in links_of(row, app):
            if standing(link) and link["evidence"]["snippet"].strip():
                pools[label(link)].append((row, link))
    for pool in pools.values():
        pool.sort(key=lambda pair: pair[1]["link"]["id"])
        rng.shuffle(pool)
    picked, seen = [], set()
    while len(picked) < n and any(pools.values()):
        for pool in pools.values():
            if pool and len(picked) < n:
                pair = next((p for p in pool if p[0]["id"] not in seen), pool[0])
                pool.remove(pair)
                seen.add(pair[0]["id"])
                picked.append(pair)
    return picked


def readable(text: str) -> str:
    """a stored text as the site shows it, without the parser's marks and what excel refuses"""
    text = re.sub(r"<!--.*?-->", " ", text, flags=re.S)
    text = re.sub(r"^[ \t]*#{1,6}[ \t]+", "", text, flags=re.M)
    text = re.sub(r"[\ue000-\uf8ff]", "•", ILLEGAL_CHARACTERS_RE.sub(" ", text))
    return re.sub(r"\n\s*\n+", "\n", text).strip()


def new_book(texts: list[tuple]) -> Workbook:
    """a workbook with its instructions: a heading and a text, or a line of the examples"""
    book = Workbook()
    start = book.active
    start.title = "Start here"
    widths = (30, 56, 40, 8, 44)
    for at, width in enumerate(widths, 1):
        start.column_dimensions[get_column_letter(at)].width = width
    start.append(["Checking Paper Trail by hand"])
    start["A1"].font = Font(bold=True, size=16)
    for n, row in enumerate(texts, 2):
        start.append(row)
        for cell in start[n]:
            cell.alignment = Alignment(wrap_text=True, vertical="top", horizontal="left")
            cell.font = Font(bold=cell.column == 1 or row[0] == "Examples")
        across = widths
        if len(row) == 2:
            start.merge_cells(start_row=n, end_row=n, start_column=2, end_column=len(widths))
            across = (widths[0], sum(widths[1:]))
        # excel doesn't fit a row to merged cells
        start.row_dimensions[n].height = 16 * max(
            height(str(text), width - 4) for text, width in zip(row, across, strict=True))
    start[NAME_CELL].fill = PatternFill("solid", fgColor="FFF2CC")
    return book


def page_link(i: dict) -> tuple:
    # excel keeps what follows the # apart from the address
    return i["page"], i["document"] and Hyperlink(
        ref="", target=i["document"].split("#")[0], location=f"page={i['page']}")


def add_promises(book: Workbook, tab: str, items: list[dict]) -> None:
    add_table(book.create_sheet(tab),
              {"ID": 7, "Who": 10, "Page": 7, "Title": 34, "Exact quote": 70},
              [[i["id"], i["who"], page_link(i), i["title"], i["quote"]] for i in items],
              TO_FILL[tab])


def promises_book(sample: dict) -> Workbook:
    book = new_book(guide.PROMISES_GUIDE)
    missed = book.create_sheet(guide.MISSED)
    pages = [i["page"] for i in sample["pages"]]
    add_table(missed, {"Page": 7, "Page in strategy-pages.pdf": 16, "Who": 10},
              [[p["page"], n, p["who"]] for n, p in enumerate(sample["pages"], 1)],
              {FINISHED: YES_NO})
    add_table(missed, {}, [[]] * LINES, LINE | {ON_PAGE: pages, NOTE: None}, first=6)
    add_promises(book, "Promises", sample["Promises"])
    return book


def evidence_book(sample: dict) -> Workbook:
    book = new_book(guide.EVIDENCE_GUIDE)
    add_promises(book, "Evidence", sample["Evidence"])
    add_table(book.create_sheet("Passages"),
              {"ID": 7, "Who": 10, "Title": 28, "Promise": 42, "Passage": 110, "Source": 32},
              [[i["id"], i["who"], i["title"], i["quote"], fitting(readable(i["passage"]), 110),
                (i["url"], i["url"])] for i in sample["Passages"]], TO_FILL["Passages"])
    return book


def height(text: str, width: int) -> int:
    """how many lines a text takes in a column"""
    return sum(math.ceil(len(part) / width) or 1 for part in text.split("\n"))


def fitting(text: str, width: int) -> str:
    """without its line breaks when it is too long for a row with them"""
    return text if height(text, width) <= MAX_LINES else squash(text)


def add_table(sheet, given: dict[str, int], rows: list[list], fill: dict, first: int = 1) -> None:
    """a table from column `first` on: the `given` columns with their widths, then the ones to
    fill in yellow. a value with a link is a (value, link) pair"""
    names = [*given, *fill]
    for at, name in enumerate(names, first):
        head = sheet.cell(1, at, name)
        head.font, head.alignment = Font(bold=True), Alignment(wrap_text=True, vertical="top")
        head.fill = PatternFill("solid", fgColor="FFE699" if name in fill else "D9D9D9")
        sheet.column_dimensions[head.column_letter].width = given.get(name) or WIDTHS.get(name, 28)
    for n, row in enumerate(rows, 2):
        for at, value in enumerate([*row, *[None] * len(fill)], first):
            value, link = value if isinstance(value, tuple) else (value, None)
            cell = sheet.cell(n, at, value)
            cell.alignment = Alignment(wrap_text=True, vertical="top")
            if isinstance(value, str):
                cell.data_type = "s"  # a quote that starts with "=" is no formula
            if link:
                cell.hyperlink, cell.style = link, "Hyperlink"
                cell.alignment = Alignment(wrap_text=True, vertical="top")
        texts = [str(v[0] if isinstance(v, tuple) else v) for v in row]
        lines = [height(text, width) for text, width in zip(texts, given.values(), strict=True)]
        if lines:
            sheet.row_dimensions[n].height = 15 * min(max(2, *lines), MAX_LINES)
    for at, choices in enumerate(fill.values(), first + len(given)):
        if choices and rows:
            listed = DataValidation("list", formula1=f'"{",".join(map(str, choices))}"',
                                    showErrorMessage=True, error="Please pick from the list.")
            sheet.add_data_validation(listed)
            letter = get_column_letter(at)
            listed.add(f"{letter}2:{letter}{len(rows) + 1}")
    sheet.freeze_panes = "A2"


def new_files(out: Path, workbook: str) -> tuple[Path, Path]:
    paths = out / workbook, out / "sample.json"
    for path in paths:
        if path.exists():
            raise SystemExit(f"{path} is already there and may have answers, nothing drawn")
    out.mkdir(parents=True, exist_ok=True)
    return paths


def draw_promises(args) -> None:
    workbook, saved = new_files(args.out, "promises.xlsx")
    pages = [p.page_number for p in read_pages(args.pdf)
             if p.page_number in PAGES and len(p.text.split()) >= MIN_WORDS]
    sample = sample_promises(app_answers(args.app), pages, args.seed)
    promises_book(sample).save(workbook)
    reader, writer = PdfReader(args.pdf), PdfWriter()
    for p in sample["pages"]:
        writer.add_page(reader.pages[p["page"] - 1])
    writer.write(args.out / "strategy-pages.pdf")
    saved.write_text(json.dumps(sample, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(sample['Promises'])} promises and {len(sample['pages'])} pages")


def draw_evidence(args) -> None:
    round_1, app = json.loads(args.sample.read_text(encoding="utf-8")), app_answers(args.app)
    people = [read_labels(path, round_1) for path in args.labels]
    rows, disputed = confirmed_promises(people, round_1, app)
    if disputed:
        print("Left out, people disagree whether it is a target or action:", *disputed,
              sep="\n  ")
    if not rows:
        raise SystemExit("nobody confirmed a target or action that the app shows, nothing drawn. "
                         "fill in round 1 first")
    workbook, saved = new_files(args.out, "evidence.xlsx")
    sample = sample_evidence(rows, app, args.seed)
    evidence_book(sample).save(workbook)
    saved.write_text(json.dumps(sample, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(rows)} confirmed promises: {len(sample['Evidence'])} drawn for evidence, "
          f"{sum(i['gap'] for i in sample['Evidence'])} of them without any on the site, and "
          f"{len(sample['Passages'])} passages",
          dict(Counter(i["label"] for i in sample["Passages"])))


# score

def read_labels(path: Path, sample: dict) -> dict:
    """one person's answers: {tab: {id: {column: answer}}}, the pages they finished and the
    promises they wrote down. only answers that were given are in it"""
    book = load_workbook(path)

    def rows(tab: str, fill: dict) -> list[tuple[dict, dict]]:
        """each row's cells, and the answers among them"""
        if tab not in book.sheetnames:
            return []
        head, *rest = book[tab].values
        out = []
        for n, values in enumerate(rest, 2):
            cells = dict(zip(head, values, strict=True))
            given = {c: v for c in fill if (v := cells[c]) is not None and str(v).strip()}
            for column, value in given.items():
                if fill[column] and value not in fill[column]:
                    raise SystemExit(f"{path.name}, {tab}, row {n}: {value!r} is not one of the "
                                     f"choices for {column}")
            out.append((cells, given))
        return out

    out: dict = {"name": str(book["Start here"][NAME_CELL].value or path.stem)}
    for tab, fill in TO_FILL.items():
        titles = {i["id"]: i["title"] for i in sample.get(tab, [])}
        out[tab] = {cells["ID"]: given for cells, given in rows(tab, fill) if given}
        if any(given and titles.get(cells["ID"]) != cells["Title"]
               for cells, given in rows(tab, fill)):
            raise SystemExit(f"{path.name}, {tab}: these aren't the sample's rows, is this the "
                             "sample.json of the same draw?")
    out["finished"] = [cells["Page"] for cells, given in rows(guide.MISSED, {FINISHED: YES_NO})
                       if given.get(FINISHED) == "Yes"]
    lines = [given for _, given in rows(guide.MISSED, LINE | {
        ON_PAGE: [p["page"] for p in sample.get("pages", [])]}) if given]
    out["lines"] = [l for l in lines if {ON_PAGE, WORDS, KIND} <= l.keys()]
    out["incomplete"] = len(lines) - len(out["lines"])
    return out


def share(k: int, n: int) -> str:
    """"31 of 50 (62%, likely 48% to 74%)", the range is wilson's 95%"""
    if not n:
        return "nothing to count yet"
    low, high = binomtest(k, n).proportion_ci(method="wilson")
    return f"{k} of {n} ({k / n:.0%}, likely {low:.0%} to {high:.0%})"


def first(people: list[dict], tab: str, column: str) -> dict[str, dict]:
    """each item's answers, from the first person who filled this column"""
    out: dict[str, dict] = {}
    for person in people:
        for key, answers in person[tab].items():
            if column in answers:
                out.setdefault(key, answers)
    return out


def same_words(a: str, b: str) -> bool:
    """the same passage, or one inside the other. also without spaces: a pdf's text has them
    mid-word, and copying from another viewer puts them elsewhere"""
    short, long = sorted(("".join(norm(t).split()) for t in (a, b)), key=len)
    whole = r"(?!(?<=\d)\d)"  # not between two digits: "bench 1" isn't in "bench 10"
    return same_passage(a, b) or same_passage(short, long) or (
        len(short) >= 10 and re.search(whole + short + whole, long) is not None)


def address(url: str) -> str:
    """the app's address of a page, also for a link as people type or copy it"""
    parts = urlsplit(url.strip() if "://" in url else f"https://{url.strip()}")
    same_path = parts._replace(path=quote(unquote(parts.path)))
    return page_address(same_path.geturl()).removeprefix("www.")


def matching(line: dict, app: dict) -> list[dict]:
    """the app's promises that a written down line is about"""
    return [r for r in app["rows"] if any(
        m["source_page"] == line[ON_PAGE] and (same_words(line[WORDS], m["source_excerpt"])
                                               or same_words(line[WORDS], m["normalized_title"]))
        for m in confirmed(r))]


def firm(answer: dict) -> bool:
    """a target or an action, and not a soft one"""
    return answer[KIND] in guide.CHECKABLE and answer.get(WORDING) != guide.SOFT


def without_soft(answers: list[dict], counted: list[bool]) -> list[str]:
    """the share again without soft promises. a promise whose wording nobody gave is left out"""
    promises = [a for a in answers if a[KIND] in guide.CHECKABLE]
    unworded = sum(WORDING not in a for a in promises)
    if len(promises) == unworded:
        return []
    return [f"  without soft ones: {share(sum(counted), len(counted))}"
            + (f", {unworded} without a wording left out" if unworded else "")]


def score_promises(people: list[dict], sample: dict, app: dict) -> list[str]:
    """how many of the entries the site still lists are real promises"""
    items = {i["id"]: i for i in sample["Promises"]}
    now = {k: row_now(i, app) for k, i in items.items()}
    judged, fits = (first(people, "Promises", column) for column in (KIND, FITS))
    here = [a for k, a in judged.items() if now[k]]
    promises = [a[KIND] in guide.CHECKABLE for a in here]
    with_goals = [a[KIND] != guide.NO_PROMISE for a in here]
    # a title the app changed since wasn't judged
    fit = [a[FITS] == "Yes" for k, a in fits.items()
           if (row := now[k]) and title_of(row) == items[k]["title"]]
    out = []
    if here:
        out = [f"  targets and actions: {share(sum(promises), len(here))}",
               *without_soft(here, [firm(a) for a, promise in zip(here, promises, strict=True)
                                    if WORDING in a or not promise]),
               f"  with broad goals: {share(sum(with_goals), len(here))}"]
    if fit:
        out.append(f"  title fits the quote: {share(sum(fit), len(fit))}")
    if gone := len(judged) - len(here):
        out.append(f"  {gone} labelled entries are no longer on the site, not counted")
    return out


def pages_read(people: list[dict]) -> tuple[set[int], list[dict]]:
    """the finished pages and the promises on them, each page from the first who finished it"""
    reader: dict[int, dict] = {}
    for person in people:
        for page in person["finished"]:
            reader.setdefault(page, person)
    return set(reader), [l for page, person in sorted(reader.items()) for l in person["lines"]
                         if l[ON_PAGE] == page]


def score_missed(people: list[dict], app: dict) -> tuple[list[str], list[str]]:
    """how many of the strategy's promises the app has, then the details"""
    pages, lines = pages_read(people)
    details = [f"Pages finished: {len(pages)}"] if pages else []
    if incomplete := sum(p["incomplete"] for p in people):
        details.append(f"{incomplete} lines without a page, words or kind aren't counted")
    if unfinished := {l[ON_PAGE] for p in people for l in p["lines"]} - pages:
        details.append("Lines on pages nobody marked as finished aren't counted: "
                       + ", ".join(map(str, sorted(unfinished))))
    if not lines:
        return [], details
    found = [(l, bool(matching(l, app))) for l in lines]
    promises = [(l, f) for l, f in found if l[KIND] in guide.CHECKABLE]
    missed = [f"  page {l[ON_PAGE]}, {l[KIND].lower()}: {squash(str(l[WORDS]))}"
              for l, f in found if not f]
    return [
        f"  targets and actions: {share(sum(f for _, f in promises), len(promises))}",
        *without_soft(lines, [f for l, f in promises if WORDING in l and firm(l)]),
        f"  with broad goals: {share(sum(f for _, f in found), len(found))}",
    ], [
        *details, "Promises on one page aren't independent, so the real ranges are wider.",
        *(["Not matched. Please check by hand, the app may word it differently:", *missed]
          if missed else [])]


def score_model(people: list[dict], saved: dict) -> list[str]:
    """a model's saved items against the promises people wrote down on the finished pages"""
    app = saved_answers(saved)
    pages, lines = pages_read(people)
    here = [r for r in app["rows"] if r["group"][0]["source_page"] in pages]
    written = [r for r in here if any(r in matching(l, app) for l in lines)]
    promises = [r for r in here if any(r in matching(l, app) for l in lines
                                       if l[KIND] in guide.CHECKABLE)]
    listed, details = score_missed(people, app)
    return [
        f"{saved['model']} at {saved['revision'][:7]}, prompt “{saved['prompt']}”, "
        f"{saved['seconds'] / 60:.0f} minutes, no usable answer for {len(saved['unread'])} of "
        f"{saved['pages']} pages, {len(pages & set(saved['unread']))} of them finished by people",
        "Of the promises people wrote down, how many does it have?", *listed,
        "Of its items on these pages, how many did people write down?",
        f"  as targets or actions: {share(len(promises), len(here))}",
        f"  with broad goals: {share(len(written), len(here))}",
        *details,
        *(["Its items nobody wrote down. Please check by hand, people miss some too:"]
          if len(written) < len(here) else []),
        *(f"  page {r['group'][0]['source_page']}: {title_of(r)}: "
          f"{squash(r['group'][0]['source_excerpt'])}" for r in here if r not in written)]


def score_search(people: list[dict], sample: dict, app: dict) -> list[str]:
    """of the promises with proof, how many have its source or passage among all the app found"""
    proven = {k: a for k, a in first(people, "Evidence", OUTCOME).items()
              if a[OUTCOME] in guide.PROOF}
    items = {i["id"]: i for i in sample.get("Evidence", [])}
    has, missed = 0, []
    for key, a in proven.items():
        source, quote = str(a.get(SOURCE, "")), str(a.get(QUOTE, ""))
        row = row_now(items[key], app)
        if row and any((source and address(source) == address(l["evidence"]["url"]))
                       or (quote and same_words(quote, l["evidence"]["snippet"]))
                       for l in links_of(row, app)):
            has += 1
        elif source or quote:
            missed.append(f"  {key} {items[key]['title']}: {source or quote}"
                          + ("" if row else " [promise no longer listed]"))
    if not proven:
        return []
    named = has + len(missed)
    return [
        f"People found proof, and the app found the same source or passage: {share(has, named)}",
        *([f"  {len(proven) - named} with proof but no source or quote written down, not counted"]
          if len(proven) > named else []),
        *(["The app didn't find:", *missed] if missed else []),
        "All concrete promises were already used while the search was made. On a new strategy it "
        "may do worse."]


def score_gaps(people: list[dict], sample: dict, app: dict) -> list[str]:
    """whether the site is right where it says it found no evidence"""
    items = {i["id"]: i for i in sample.get("Evidence", [])}
    said = Counter(a[OUTCOME] for key, a in first(people, "Evidence", OUTCOME).items()
                   if (row_now(items[key], app) or {}).get("verdict") == "gap")
    if not said:
        return []
    wrong = sum(said[o] for o in guide.PROOF)
    return [f"False, a person found proof: {share(wrong, wrong + said[guide.NOTHING])}",
            *(f"  not counted: {said[o]} {o.lower()}" for o in guide.OUTCOMES
              if said[o] and o not in (*guide.PROOF, guide.NOTHING))]


def score_labels(people: list[dict], sample: dict, app: dict) -> list[str]:
    now = {(l["link"]["commitment_id"], l["evidence"]["url"], squash(l["evidence"]["snippet"])):
           label(l) for l in app["links"] if standing(l)}
    items = {i["id"]: i for i in sample.get("Passages", [])}
    answers = first(people, "Passages", RELATION)
    pairs = [(now.get((i["commitment"], i["url"], squash(i["passage"]))), a[RELATION])
             for i, a in ((items[key], a) for key, a in answers.items())]
    shown = [(app_label, person) for app_label, person in pairs if app_label]
    out = []
    for name in guide.RELATIONS.values():
        said = Counter(person for app_label, person in shown if app_label == name)
        if said:
            others = [f"{n} {other.lower()}" for other, n in said.most_common() if other != name]
            out.append(f"  {name}: {share(said[name], said.total())}"
                       + (f", otherwise {', '.join(others)}" if others else ""))
    if out:
        out = ["The person agrees when the app says:", *out,
               f"Kappa: {kappa_of(shown)}",
               "The sample takes about as many of each label, so there is no overall percentage: "
               "it wouldn't be the site's."]
    if gone := len(pairs) - len(shown):
        out.append(f"{gone} labelled passages the app no longer shows aren't counted")
    return out


def kappa_of(pairs: list[tuple]) -> str:
    k = kappa(*map(list, zip(*pairs, strict=True)))
    return "can't be computed, everybody gave one answer" if k is None else f"{k:.2f}"


def agreement(pairs: list[tuple]) -> str:
    return f"the same: {share(sum(x == y for x, y in pairs), len(pairs))}, kappa {kappa_of(pairs)}"


def score_people(people: list[dict], sample: dict) -> list[str]:
    """how often two people gave the same answer on the items marked Both, then every conflict"""
    out, conflicts = [], []
    for a, b in combinations(people, 2):
        names = f"{a['name']} and {b['name']}"
        for tab, column in (("Promises", KIND), ("Promises", WORDING), ("Promises", FITS),
                            ("Evidence", OUTCOME), ("Passages", RELATION)):
            both = {i["id"] for i in sample.get(tab, []) if i["who"] == "Both"}
            answers = [(key, a[tab][key][column], b[tab][key][column]) for key in a[tab]
                       if column in a[tab][key] and column in b[tab].get(key, {})]
            conflicts += [f"  {key}: {a['name']} says {x}, {b['name']} says {y}"
                          for key, x, y in answers if x != y]
            pairs = [(x, y) for key, x, y in answers if key in both]
            if pairs and column == KIND:
                real = [(x in guide.CHECKABLE, y in guide.CHECKABLE) for x, y in pairs]
                out += [f"{names}, {tab}, a promise or not {agreement(real)}",
                        "  For comparison: trained coders agreed about 74% of the time on what is "
                        "a pledge (Thomson et al. 2017)."]
            if pairs:
                out.append(f"{names}, {tab}, {column} {agreement(pairs)}")
        # the lines on the pages both read, with whether the other one has the same words there
        pages = {p["page"] for p in sample.get("pages", []) if p["who"] == "Both"
                 } & set(a["finished"]) & set(b["finished"])
        shared = [(l, any(l[ON_PAGE] == o[ON_PAGE] and same_words(l[WORDS], o[WORDS])
                          for o in other["lines"]))
                  for one, other in ((a, b), (b, a)) for l in one["lines"] if l[ON_PAGE] in pages]
        if shared:
            out.append(f"{names}, {guide.MISSED}, lines the other one wrote too: "
                       + share(sum(found for _, found in shared), len(shared)))
        conflicts += [f"  page {l[ON_PAGE]}, only one wrote: {squash(str(l[WORDS]))}"
                      for l, found in shared if not found]
    if conflicts:
        out += ["They differ here. The answer in the first file counts:", *conflicts]
    return out


def score(args) -> None:
    sample: dict = {}
    for path in args.sample:
        sample |= json.loads(path.read_text(encoding="utf-8"))
    people = [read_labels(path, sample) for path in args.labels]
    if args.answers:
        if not (pages := pages_read(people)[0]):
            raise SystemExit("nobody marked a page as finished yet")
        files = [json.loads(path.read_text(encoding="utf-8")) for path in args.answers]
        for saved in files:
            print(*score_model(people, saved), sep="\n", end="\n\n")
        print(f"{len(pages)} pages can show a big difference between models, not a small one.",
              *dict.fromkeys(saved["note"] for saved in files), sep="\n")
        return
    app = app_answers(args.app)
    listed, about_pages = score_missed(people, app)
    parts = [(title, lines) for title, lines in (
        ("Of the entries on the site now, how many are real promises?",
         score_promises(people, sample, app)),
        ("Of the real promises in the strategy, how many are on our list?", listed),
        ("More about the strategy pages", about_pages),
        ("Search: did we find the right source?", score_search(people, sample, app)),
        ("Judging: did we read the source right?", score_labels(people, sample, app)),
        ("Where the site says “No evidence found yet”, is that true?",
         score_gaps(people, sample, app)),
        ("Do people agree with each other?", score_people(people, sample))) if lines]
    if not parts:
        raise SystemExit("nothing labelled yet")
    for title, lines in parts:
        print(f"\n{title}", *lines, sep="\n")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    commands = ap.add_subparsers(required=True)
    p = commands.add_parser("draw-promises", help="round 1: write promises.xlsx")
    p.add_argument("--pdf", type=Path, required=True, help="the strategy")
    e = commands.add_parser("draw-evidence", help="round 2: write evidence.xlsx")
    e.add_argument("labels", type=Path, nargs="+", help="filled workbooks of round 1")
    e.add_argument("--sample", type=Path, required=True, help="round 1's sample.json")
    for command, run in ((p, draw_promises), (e, draw_evidence)):
        command.add_argument("--out", type=Path, required=True, help="a folder for this round")
        command.add_argument("--seed", type=int, required=True)
        command.set_defaults(run=run)
    s = commands.add_parser("score", help="compare filled workbooks with the site as it is now")
    s.add_argument("labels", type=Path, nargs="+", help="where people differ, the first counts")
    s.add_argument("--sample", type=Path, nargs="+", required=True,
                   help="the sample.json of each round")
    s.set_defaults(run=score)
    against = s.add_mutually_exclusive_group(required=True)
    against.add_argument("--answers", type=Path, nargs="+", help="files of compare_models.py read")
    for command, required in ((p, True), (e, True), (against, False)):
        command.add_argument("--app", required=required, help="address of the site")
    args = ap.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
