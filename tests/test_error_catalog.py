"""Think of this file as the keeper of the phrase book. Every error a visitor can meet has an entry
in `client/src/lib/errors/errorCatalog.ts`, where the product team writes the words. This file
makes sure that nobody leaves the book out.

It checks both ends:

- The server may only say no with a code that is in the book.
- The website may not bring words of its own. The compiler catches most of that already, because a
  page can only keep an entry from the book. This file catches words written straight into a page.
"""

import ast
import re
from pathlib import Path

import pytest

# The folder of the whole project.
ROOT = Path(__file__).resolve().parents[1]
# The phrase book.
CATALOG = ROOT / "client/src/lib/errors/errorCatalog.ts"
# The server's code.
SERVER = ROOT / "server/src"
# The code of the website. Tests may write down what they expect to read, and `dev` holds
# experiments that no visitor sees.
PAGES = [
    path
    for path in sorted((ROOT / "client/src").rglob("*.ts*"))
    if ".test." not in path.name and path != CATALOG and "dev" not in path.parts
]

# One entry: the line that says when it happens, its name, and what is in it.
ENTRY = re.compile(r"(?P<note>/\*\*[^\n]*\*/)?\n  (?P<name>[A-Z_]+): \{\n(?P<body>.*?)\n  \},", re.DOTALL)
# Refusals that only show in a terminal, to someone who loads places. No visitor meets them.
ONLY_IN_A_TERMINAL = {"NotLoaded"}
# Errors that stand for a whole group, or that another file turns into a refusal with a code.
NOT_A_REFUSAL_ITSELF = {"StageChangeRefused"}

# Words written straight into a page, and where to look for them:
# - the headline of a message that takes the place of a page
# - the first words of a box that a screen reader announces
# - a sentence that is put away to be shown later
LOOSE_WORDS = {
    "a headline": re.compile(r"<DecisionEmptyState[^>]*?\btitle=(\"|\{['\"`])", re.DOTALL),
    "an announcement": re.compile(r"role=\"alert\"[^>]*>\s*(?:<[^/][^>]*>\s*)*(?=[A-Za-z])"),
    "a kept sentence": re.compile(
        r"(?:\bset\w*(?:Error|Problem)\(|\bproblems\.push\(|\berrors\.\w+ = )\s*['\"`](?!['\"`])"
    ),
}


def entries() -> dict[str, tuple[str, int]]:
    """Reads the book: every code, with its name and the number the server answers with."""
    found = {}
    for entry in ENTRY.finditer(CATALOG.read_text()):
        code = re.search(r"code: '([A-Z]+_\d+)'", entry["body"])
        number = re.search(r"httpStatus: (\d+)", entry["body"])
        assert code and number, f"{entry['name']} has no code or no httpStatus"
        found[code[1]] = (entry["name"], int(number[1]))
    return found


def refusals(code: str) -> list[tuple[int, str]]:
    """Finds every "no" in a file of the server, as its number and its code.

    Both ways of writing one look the same from here: a number that starts with `status.HTTP_`,
    followed by the code.
    """
    found = []
    for part in ast.walk(ast.parse(code)):
        values = part.args if isinstance(part, ast.Call) else getattr(part, "elts", [])
        for number, name in zip(values, values[1:]):
            if isinstance(number, ast.Attribute) and number.attr.startswith("HTTP_"):
                if isinstance(name, ast.Constant) and isinstance(name.value, str):
                    found.append((int(number.attr.split("_")[1]), name.value))
    return found


def loose_words(code: str) -> list[str]:
    """Lists the words a page brings itself, with their line numbers."""
    return [
        f"line {code.count(chr(10), 0, match.start()) + 1}: {kind}"
        for kind, pattern in LOOSE_WORDS.items()
        for match in pattern.finditer(code)
    ]


def test_every_entry_says_when_it_happens():
    """The product team cannot write good words for a situation nobody described."""
    book = list(ENTRY.finditer(CATALOG.read_text()))
    assert len(book) > 90, "the book could not be read"
    assert [entry["name"] for entry in book if not (entry["note"] or "").startswith("/** When: ")] == []


def test_every_code_is_used_once():
    """Two errors with one code would look the same in a log."""
    codes = re.findall(r"code: '(\w+)'", CATALOG.read_text())
    assert sorted(codes) == sorted(set(codes)) and set(codes) == set(entries())


def test_every_refusal_of_the_server_is_in_the_book():
    """Compares the code and the number of every refusal with the book."""
    book = {code: number for code, (_, number) in entries().items()}
    said = [refusal for path in (SERVER / "api").rglob("*.py") for refusal in refusals(path.read_text())]
    assert len(said) >= 11, "the refusals could not be read"
    assert [refusal for refusal in said if book.get(refusal[1]) != refusal[0]] == []
    # The answer for a failure nobody expected.
    assert 'code: str = "SYS_500"' in (SERVER / "api/failures.py").read_text() and "SYS_500" in book


def test_every_rule_that_can_say_no_has_a_code():
    """Finds the errors that the business folders define, and looks for them in the list in
    `refusals.py`. One that is missing there would reach a visitor as "something went wrong".
    """
    listed = (SERVER / "api/refusals.py").read_text()
    defined = {
        part.name
        for path in SERVER.rglob("*.py")
        if path.relative_to(SERVER).parts[0] not in {"api", "persistence"}
        for part in ast.walk(ast.parse(path.read_text()))
        if isinstance(part, ast.ClassDef)
        and any(getattr(base, "id", "") in {"Exception", "StageChangeRefused"} for base in part.bases)
    }
    assert len(defined) >= 8, "the errors could not be found"
    missing = {name for name in defined if f"    {name}: (" not in listed}
    assert missing == ONLY_IN_A_TERMINAL | NOT_A_REFUSAL_ITSELF


def test_a_route_cannot_say_no_without_a_code():
    """`Refusal` asks for a code. The class from FastAPI does not, so only `refusals.py` uses it."""
    users = {path.name for path in (SERVER / "api").rglob("*.py") if "HTTPException" in path.read_text()}
    assert users == {"refusals.py"}


def test_loose_words_are_found():
    """Shows the keeper one example of each kind, and expects it to notice."""
    assert loose_words('<DecisionEmptyState\n  title="It did not load"\n>') == ["line 1: a headline"]
    assert loose_words('<p className="x" role="alert">\n  <b>\n  Oh no') == ["line 1: an announcement"]
    assert loose_words("setSendError('Try again.')") == ["line 1: a kept sentence"]
    assert loose_words("setSendError(null); <p role=\"alert\">{problem.message}</p>") == []


@pytest.mark.parametrize("path", PAGES, ids=lambda path: str(path.relative_to(ROOT)))
def test_pages_bring_no_words_of_their_own(path):
    """A message goes into the book, and the page uses it from there."""
    assert loose_words(path.read_text()) == []
