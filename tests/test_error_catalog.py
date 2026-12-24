"""Every error a visitor can meet has an entry in `client/src/lib/errors/errorCatalog.ts`, where the
product team writes the words. Two small programs add what a developer forgot, before anything else
runs on GitHub. This file checks that they do.

It builds a tiny project with a few files, makes the mistakes a developer could make, and looks at
what comes out. The real project stays out of it, so rewording a message never breaks a test here.
"""

import importlib.util
import re
import shutil
import subprocess
from pathlib import Path

import pytest

# The folder of the whole project.
ROOT = Path(__file__).resolve().parents[1]
# The catalog, seen from there.
CATALOG = "client/src/lib/errors/errorCatalog.ts"
# The tiny project: a catalog with two entries, two pages, one rule, and one route.
TINY = {
    CATALOG: """export const ERROR_CATALOG = {
  /** When: the lamp does not light. */
  LAMP_BROKEN: {
    code: 'LOAD_001',
    title: 'No light',
    message: 'The lamp is broken.',
    nextStep: 'retry',
    httpStatus: 0,
  },
  /** When: nobody knows the lamp. */
  LAMP_UNKNOWN: {
    code: 'DOM_001',
    message: 'We do not know this lamp.',
    nextStep: 'fix',
    httpStatus: 404,
  },
} as const satisfies Record<string, ErrorDefinition>;
""",
    "client/src/pages/lamp.tsx": """import { useState } from 'react';

export function Lamp({ name }: { name: string }) {
  const [problem, setProblem] = useState<ErrorDefinition | null>(null);
  return <p role="alert">{problem?.message}</p>;
}
""",
    "server/src/api/refusals.py": """from fastapi import status
from lamps.rules import UnknownLamp

REFUSALS: dict[type[Exception], tuple[int, str]] = {
    UnknownLamp: (status.HTTP_404_NOT_FOUND, "DOM_001"),
}
""",
    "server/src/api/routes.py": """from fastapi import APIRouter, HTTPException, status


def switch_on():
    pass
""",
    "server/src/lamps/rules.py": """class UnknownLamp(Exception):
    pass
""",
}


def server_editor():
    """Loads the program for the server. It is a script, so it cannot be imported by name."""
    path = ROOT / "server/scripts/complete_refusals.py"
    spec = importlib.util.spec_from_file_location("complete_refusals", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def complete_pages(project):
    """Runs the program for the pages. It needs Node and the installed packages, which the machine
    for the Python tests on GitHub does not have.
    """
    if not shutil.which("node") or not (ROOT / "node_modules/typescript").exists():
        pytest.skip("Node or its packages are not installed.")
    script = (ROOT / "client/scripts/complete-error-catalog.mjs").as_uri()
    code = f"import {{ completeCatalog }} from {script!r}; console.log(completeCatalog(process.argv[1]).join('\\n'))"
    done = subprocess.run(
        ["node", "--input-type=module", "-e", code, str(project / "client")],
        capture_output=True, text=True, check=True,
    )
    return done.stdout.split("\n")[:-1] if done.stdout.strip() else []


@pytest.fixture
def project(tmp_path):
    """Writes the tiny project to a folder of its own."""
    for path, text in TINY.items():
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / path).write_text(text)
    return tmp_path


def write(project, path, old, new):
    """Makes one mistake, and gives back a way to read the file later."""
    text = (project / path).read_text()
    assert old in text
    (project / path).write_text(text.replace(old, new, 1))
    return (project / path).read_text


def entry(project, name):
    """Reads one entry, together with the line above it."""
    found = re.search(rf"/\*\*[^\n]*\n  {name}: \{{.*?\n  \}},", (project / CATALOG).read_text(), re.DOTALL)
    return found[0] if found else None


def test_nothing_is_missing_in_the_real_project(tmp_path):
    """The programs change nothing here. On GitHub they have already run at this point."""
    for folder in ["client/src", "server/src"]:
        shutil.copytree(ROOT / folder, tmp_path / folder, ignore=shutil.ignore_patterns("__pycache__"))
    assert server_editor().complete(tmp_path) == []
    # A machine without Node only checks the server.
    if (ROOT / "node_modules/typescript").exists():
        assert complete_pages(tmp_path) == []


def test_every_code_is_used_once():
    """Two errors with one code would look the same in a log."""
    codes = re.findall(r"code: '(\w+)'", (ROOT / CATALOG).read_text())
    assert codes and sorted(codes) == sorted(set(codes))


def test_a_rule_without_a_code_gets_one(project):
    """A developer adds a rule and forgets the list in `refusals.py`."""
    write(project, "server/src/lamps/rules.py", "class UnknownLamp", '''class LampTooHot(Exception):
    """The lamp needs a rest."""

    def __init__(self):
        super().__init__("Let the lamp cool down first.")


class UnknownLamp''')
    assert len(server_editor().complete(project)) == 1
    refusals = (project / "server/src/api/refusals.py").read_text()
    assert "from lamps.rules import LampTooHot\n" in refusals
    assert '    LampTooHot: (status.HTTP_422_UNPROCESSABLE_CONTENT, "DOM_002"),\n}' in refusals
    assert entry(project, "LAMP_TOO_HOT") == """/** When: The lamp needs a rest. Words: draft. */
  LAMP_TOO_HOT: {
    code: 'DOM_002',
    message: 'Let the lamp cool down first.',
    nextStep: 'fix',
    httpStatus: 422,
  },"""
    # The second time there is nothing left to do.
    assert server_editor().complete(project) == []


def test_a_route_that_says_no_the_old_way_gets_a_code(project):
    """A developer uses the class from FastAPI, which knows no codes."""
    route = write(project, "server/src/api/routes.py", "    pass", '    raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="It is on.")')
    server_editor().complete(project)
    assert 'raise Refusal(status.HTTP_409_CONFLICT, "DOM_002", "It is on.")' in route()
    assert "HTTPException" not in route() and "from api.refusals import Refusal" in route()
    assert "httpStatus: 409" in entry(project, "SWITCH_ON")


def test_the_server_decides_about_codes_and_numbers(project):
    """A developer uses a code nobody wrote down, or changes the number of one."""
    write(project, "server/src/api/routes.py", "    pass", '    raise Refusal(status.HTTP_409_CONFLICT, "SYS_099", "It is on.")')
    write(project, "server/src/api/refusals.py", "HTTP_404_NOT_FOUND", "HTTP_410_GONE")
    server_editor().complete(project)
    assert "message: 'It is on.'" in entry(project, "SERVER_SYS_099")
    assert "httpStatus: 410" in entry(project, "LAMP_UNKNOWN")


def test_a_code_made_of_words_counts_as_well(project):
    """The most common problems have a name in place of a number, such as `INVALID_INPUT`."""
    write(project, "server/src/api/routes.py", "def switch_on", 'ERROR_CODES = {status.HTTP_429_TOO_MANY_REQUESTS: "TOO_MANY_LAMPS"}\n\n\ndef switch_on')
    server_editor().complete(project)
    assert "httpStatus: 429" in entry(project, "SERVER_TOO_MANY_LAMPS")
    assert server_editor().complete(project) == []


@pytest.mark.parametrize(
    ("mistake", "becomes", "name", "words"),
    [
        # Kept for later, in both halves of a choice.
        ("setProblem(name ? 'Buy a new lamp.' : 'The lamp is broken.');",
         "setProblem(name ? ERROR_CATALOG.LAMP_BUY_A_NEW_LAMP : ERROR_CATALOG.LAMP_BROKEN);",
         "LAMP_BUY_A_NEW_LAMP", "message: 'Buy a new lamp.'"),
        # With a value in it.
        ("setProblem(`We lost ${name}.`);",
         "setProblem(fillIn(ERROR_CATALOG.LAMP_WE_LOST_NAME, { name: name }));",
         "LAMP_WE_LOST_NAME", "message: 'We lost {name}.'"),
        # Straight into the page. The button keeps its label.
        ('<div role="alert"><b>Mind the glass.</b><button>Sweep it up</button></div>;',
         '<div role="alert"><b>{ERROR_CATALOG.LAMP_MIND_THE_GLASS.message}</b><button>Sweep it up</button></div>;',
         "LAMP_MIND_THE_GLASS", "message: 'Mind the glass.'"),
        # A headline with a paragraph.
        ('<DecisionEmptyState title="It is dark"><p>Light a\n candle.</p></DecisionEmptyState>;',
         "<DecisionEmptyState title={ERROR_CATALOG.LAMP_IT_IS_DARK.title}><p>{ERROR_CATALOG.LAMP_IT_IS_DARK.message}</p></DecisionEmptyState>;",
         "LAMP_IT_IS_DARK", "title: 'It is dark',\n    message: 'Light a candle.'"),
        # An entry nobody wrote.
        ("setProblem(ERROR_CATALOG.LAMP_STOLEN);", "setProblem(ERROR_CATALOG.LAMP_STOLEN);", "LAMP_STOLEN", "message:"),
    ],
)
def test_loose_words_move_into_the_catalog(project, mistake, becomes, name, words):
    """A developer writes a sentence straight into a page."""
    page = write(project, "client/src/pages/lamp.tsx", "  return", f"  {mistake}\n  return")
    complete_pages(project)
    assert becomes in page()
    assert "Words: draft." in entry(project, name) and words in entry(project, name)
    assert complete_pages(project) == []


def test_a_page_that_keeps_plain_text_still_gets_plain_text(project):
    """A new page may keep a sentence, where our own pages keep an entry."""
    page = write(project, "client/src/pages/lamp.tsx", "useState<ErrorDefinition | null>(null);", "useState('');\n  setProblem(\"Don't touch it.\");")
    complete_pages(project)
    assert "setProblem(ERROR_CATALOG.LAMP_DON_T_TOUCH_IT.message);" in page()
    assert "import { ERROR_CATALOG } from '../lib/errors/errorCatalog';" in page()
    assert 'message: "Don\'t touch it."' in entry(project, "LAMP_DON_T_TOUCH_IT")


def test_an_unfinished_entry_is_completed(project):
    """A developer leaves out the words, and does not say when it happens."""
    write(project, CATALOG, "    message: 'The lamp is broken.',\n", "")
    write(project, CATALOG, "  /** When: the lamp does not light. */\n", "")
    complete_pages(project)
    assert "message: 'No light'" in entry(project, "LAMP_BROKEN")
    assert "/** When: nobody has described this yet. Words: draft. */" in entry(project, "LAMP_BROKEN")
