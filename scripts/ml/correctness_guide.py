"""what people read in the correctness check's workbooks, and the answers they pick from"""

TARGET, ACTION, GOAL, NO_PROMISE = KINDS = (
    "Measurable target", "Concrete action", "Broad goal", "Not a promise")
CHECKABLE = (TARGET, ACTION)
FIRM, SOFT = WORDINGS = ("Firm", "Soft")
FULLY, PARTLY, NOT_DONE, NOTHING, VAGUE = OUTCOMES = (
    "Fully done", "Partly done", "Not done", "No evidence found", "Too vague to check")
PROOF = (FULLY, PARTLY)
# the app's relationships as the workbook words them
RELATIONS = {"direct_implementation": "Direct evidence", "supporting": "Supporting",
             "budget": "Budget", "related_but_indirect": "Related but indirect",
             "probably_unrelated": "Unrelated"}
MISSED = "Missed promises"

NAME = ("Your name", "")
HOW = [
    ("How to work", "Work alone and don't discuss answers until everybody has finished. Don't "
     "look at Paper Trail's website while you label. Don't use AI tools to decide the answers."),
    ("Who does what", "Agree who is Person 1 and who is Person 2. Do the rows with your number "
     "and all rows marked Both. If you are the only one, do every row."),
    ("If you are unsure", "Pick the closest answer and write why in the note. An empty answer "
     "counts as not done, never as wrong."),
    ("Saving", "Add your name to the file name. Please don't change the ID, title or quote "
     "columns. You may sort and filter."),
    ("The tabs", "The times are guesses for one person of two. Nobody has timed it yet."),
]
PROMISES_GUIDE = [
    ("What this is", "Paper Trail lists the promises in Józsefváros's climate strategy. Your "
     "answers will measure how many entries on its list are real promises, and how many "
     "promises it missed."),
    NAME,
    ("What a promise is", "A promise is something the city says it will do or reach, specific "
     "enough that people could later check whether it happened. Ask three questions: Is it about "
     "the future? Is it the city's own (not residents, the EU or the state)? Could you check it?"),
    ("In short", "What counts is whether you could check it, not how firmly it is worded."),
    ("“Javasolt”", "The strategy often says “javasolt” (recommended). Count it when it names a "
     "specific thing for the city to do."),
    ("", ""),
    ("Kinds", "The first two are promises. A broad goal is counted apart."),
    (TARGET, "The city's aim with a number, usually with a deadline. You check it by measuring."),
    (ACTION, "Something the city will do, build, fund or organise. You check whether it was done."),
    (GOAL, "A direction the city wants to go, too general to check."),
    (NO_PROMISE, "Anything else: a fact, a forecast, a survey answer, a wish, somebody else's aim "
     "or a heading."),
    ("", ""),
    ("Wording", "Only for targets and actions. If you can't tell, leave it empty."),
    (FIRM, "The city will or must do it."),
    (SOFT, "The city recommends it, supports it, plans to look into it or strives for it."),
    ("", ""),
    ("Examples", "Words in the strategy", "In English", "Page", "Why"),
    (TARGET, "Invented: „2031-re minden iskolában legyen 20 kerékpártároló.”",
     "By 2031 every school has 20 bicycle stands", "none", "A number and a year to check."),
    (ACTION, "„Önkormányzati energetikai adatbázis létrehozása”",
     "Create a council energy database", 39, "A named thing the city will set up."),
    (ACTION, "„Energiafogyasztás és ökológiai lábnyom csökkentését célzó versenyek szervezése "
     "önkormányzati épületek számára”", "Organise energy-saving contests for council buildings",
     96, "You can check whether a contest was held."),
    (ACTION, "„A zöldfelületek létesítésénél, a közterek megújításánál javasolt záportározók "
     "kialakítása.”", "Building stormwater basins is recommended when green areas are made and "
     "public spaces renewed", 56, "Only “javasolt”, but it names a specific thing to build."),
    (ACTION, "„a klímastratégia készítése során elindult #Zold8# tartalmak fenntartása a "
     "közösségi oldalakon”", "Keep up the #Zold8# content on social media that started while the "
     "strategy was written", 95, "Keeping something going counts too. You can check whether new "
     "posts still appeared."),
    (GOAL, "„a városi közterület- és közlekedésfejlesztést egy általánosabb célnak, az azokat "
     "használó emberek egészségi állapota és életminősége javításának kell alárendelni”",
     "Work on public spaces and transport must serve people's health and quality of life", 22,
     "A principle. Nothing says what will be done."),
    (NO_PROMISE, "„Az éves csapadékmennyiség 25-50 mm-rel csökkenhet 2050-re”",
     "Yearly rainfall may fall by 25 to 50 mm by 2050", 13,
     "A forecast. It has a number and a year, but the city doesn't do it."),
    (NO_PROMISE, "„85,6% örülne, ha lakóháza zöld belső udvarral rendelkezne”",
     "85.6% would be glad to have a green courtyard", 108, "A survey answer."),
    (NO_PROMISE, "„Célszerű lenne a parkolók egy részét felszámolni, helyettük zöldfelületeket "
     "kialakítani”", "It would be useful to replace some parking with green areas", 107,
     "A resident's wish, not the city's promise."),
    (NO_PROMISE, "„Az alkalmazkodást segítik a Józsefvárosban található jelentős egészségügyi "
     "intézmények”", "The large hospitals in Józsefváros help it adapt", 11,
     "A fact about today."),
    (NO_PROMISE, "„Az energetika (zöld átállás) komponens célja az energiaszektor "
     "dekarbonizálása”", "The energy component aims to decarbonise the energy sector", 126,
     "The aim of the national recovery plan, not the city's."),
    ("", ""),
    *HOW,
    (MISSED, "Do this tab first, and finish it before you open Promises, which quotes the same "
     "strategy. About 1 hour 20 minutes for your 10 pages. Read the listed pages in "
     "strategy-pages.pdf from top to bottom. Write one line for each promise or broad goal you "
     "find: the page, its exact words, its kind and its wording. Then mark the page as finished, "
     "also when it has none."),
    ("Promises", "About 1 hour 15 minutes. You both do all 50, so that we see how often two people "
     "agree. Read the title and the quote, pick the kind and the wording, and say whether the "
     "title fits the quote. The page number opens the strategy there."),
]
EVIDENCE_GUIDE = [
    ("What this is", "Paper Trail looks for evidence of what happened to the promises in "
     "Józsefváros's climate strategy. People confirmed the promises here in round 1. Your "
     "answers will measure how often the evidence is right."),
    NAME,
    *HOW,
    ("Evidence", "At most about 15 minutes each, so share it out. Search the web and the city's "
     "documents for what happened to the promise. Give the best source, its exact words and its "
     "date."),
    ("Passages", "About 2 minutes each. Read the promise and the passage, and pick what the "
     "passage is to that promise. Judge the passage as it stands; the address is there for "
     "context."),
    ("", ""),
    ("Outcomes", "What the sources you found show."),
    (FULLY, "All of it was carried out."),
    (PARTLY, "Part of it is finished, or work is running, contracted or formally decided."),
    (NOT_DONE, "A source shows it was dropped, replaced or missed its deadline."),
    (NOTHING, "You found nothing, or only plans and announcements. This says something about the "
     "search, not about the city."),
    (VAGUE, "You can't tell what would count as having done it."),
    ("", ""),
    ("Passages", "What a passage can be to a promise."),
    # the help texts of frontend/src/lib/labels.ts
    ("Direct evidence", "The source shows that this commitment, or part of it, was carried out, "
     "is running or was formally decided. A plan or a proposal is supporting evidence."),
    ("Supporting", "The source adds relevant context or supporting detail, but does not directly "
     "establish implementation."),
    ("Budget", "The source records an estimated cost, approved funding or reported spending. A "
     "money figure alone does not prove completion."),
    ("Related but indirect", "The source concerns related work, but its connection to this "
     "promise is indirect."),
    ("Unrelated", "The source does not establish a useful relationship to this promise."),
]
