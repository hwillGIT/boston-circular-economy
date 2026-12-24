"""What is this for? Every time the server says no, the website looks up the words for it in a catalog
of errors. That only works when the "no" has a code and the catalog has an entry. People forget.
Think of this file as a helpful editor: it fixes the mistake, leaves a note, and lets the work go on.

How this file works:

1. `list_rules` finds new rules that can say no and have no code. Each gets a code and an entry.
2. `give_routes_a_code` finds routes that say no without a code, and gives them one.
3. `add_unknown_codes` finds codes that the catalog does not know, and adds an entry.
4. `complete` does all three, and lists what it changed.

The words of a new entry are the developer's own sentence, marked as a draft. The product team can
reword it later.

It runs on GitHub before the tests. You can run it yourself with
`uv run python server/scripts/complete_refusals.py`. `client/scripts/complete-error-catalog.mjs` does
the same for the pages.
"""

import ast
import json
import os
import re
from pathlib import Path

# Where the catalog is, seen from the folder of the whole project.
CATALOG = Path("client/src/lib/errors/errorCatalog.ts")
# Where the server keeps its list of refusals.
REFUSALS = Path("server/src/api/refusals.py")
# Errors that only show in a terminal, to someone who loads places. No visitor meets them. Add yours
# when that is true for it as well.
ONLY_IN_A_TERMINAL = {"NotLoaded"}
# The group at the end of the catalog where new entries wait for the product team.
DRAFTS = "  // New. These words come from a developer, and the product team has not seen them yet."
# What we show when nobody wrote a sentence.
NO_WORDS = "Something went wrong. Try again."


class Catalog:
    """The catalog, and everything this run adds to it."""

    def __init__(self, path: Path) -> None:
        """Reads the catalog. Every entry has its code and its number on lines of their own."""
        self.path = path
        self.text = path.read_text()
        self.added: list[str] = []

    def numbers(self) -> dict[str, int]:
        """Gives every code, with the number the server answers with."""
        pairs = re.findall(r"code: '(\w+)'(?:(?!\n  \},).)*?httpStatus: (\d+)", self.text, re.DOTALL)
        return {code: int(number) for code, number in pairs}

    def next_code(self) -> str:
        """Gives the next free code for a rule."""
        used = [int(number) for number in re.findall(r"code: 'DOM_(\d+)'", self.text)]
        return f"DOM_{max(used, default=0) + 1:03}"

    def add(self, name: str, code: str, when: str, message: str, number: int) -> None:
        """Adds an entry at the end, marked as a draft."""
        words = f"'{message}'" if "'" not in message else json.dumps(message, ensure_ascii=False)
        entry = (
            f"  /** When: {when.rstrip('.')}. Words: draft. */\n"
            f"  {name}: {{\n    code: '{code}',\n    message: {words},\n"
            f"    nextStep: 'fix',\n    httpStatus: {number},\n  }},\n"
        )
        end = self.text.index("} as const satisfies Record<string, ErrorDefinition>;")
        heading = "" if DRAFTS in self.text else f"\n{DRAFTS}\n\n"
        self.text = self.text[:end] + heading + entry + self.text[end:]
        self.added.append(f"drafted {name} ({code}): “{message}”")

    def correct(self, code: str, number: int) -> None:
        """Writes down the number the server really answers with."""
        self.text = re.sub(
            rf"(code: '{code}'(?:(?!\n  \}},).)*?httpStatus: )\d+", rf"\g<1>{number}", self.text, flags=re.DOTALL
        )
        self.added.append(f"{code} is answered with {number}")


def one_line(text: str) -> str:
    """Puts text on one line."""
    return " ".join(text.split())


def upper_name(name: str) -> str:
    """Turns `ClinicIsFull` into `CLINIC_IS_FULL`."""
    return re.sub(r"(?<!^)(?=[A-Z])", "_", name).upper()


def number_in(part: ast.AST) -> int | None:
    """Reads the number out of `status.HTTP_404_NOT_FOUND`."""
    if isinstance(part, ast.Attribute) and part.attr.startswith("HTTP_"):
        return int(part.attr.split("_")[1])
    return None


def text_in(part: ast.AST | None) -> str | None:
    """Reads a plain piece of text, and gives nothing for anything else."""
    return part.value if isinstance(part, ast.Constant) and isinstance(part.value, str) else None


def rules_without_a_code(server: Path, listed: str) -> list[tuple[str, ast.ClassDef]]:
    """Finds the errors in the business folders that `refusals.py` does not know, each with the name
    to import it by. An error that only stands for a group of others needs no code.
    """
    found = []
    classes = {}
    for path in sorted(server.rglob("*.py")):
        inside = path.relative_to(server)
        if inside.parts[0] in {"api", "persistence"}:
            continue
        for part in ast.walk(ast.parse(path.read_text())):
            if isinstance(part, ast.ClassDef):
                classes[part.name] = (".".join(inside.with_suffix("").parts), part)
    parents = {base.id for _, part in classes.values() for base in part.bases if isinstance(base, ast.Name)}
    for name, (module, part) in classes.items():
        bases = {base.id for base in part.bases if isinstance(base, ast.Name)}
        is_error = bool(bases & {"Exception", "StageChangeRefused"})
        if is_error and name not in parents | ONLY_IN_A_TERMINAL and f"    {name}: (" not in listed:
            found.append((module, part))
    return found


def sentence_of(rule: ast.ClassDef) -> str:
    """Finds what an error says: the first sentence in its `__init__`, or else its explanation."""
    for part in ast.walk(rule):
        if isinstance(part, ast.Call) and getattr(part.func, "attr", "") == "__init__" and part.args:
            if said := text_in(part.args[0]):
                return one_line(said)
    return one_line(ast.get_docstring(rule) or NO_WORDS).split(". ")[0].rstrip(".") + "."


def list_rules(root: Path, catalog: Catalog) -> None:
    """Gives every rule without a code a line in `refusals.py` and an entry in the catalog."""
    path = root / REFUSALS
    text = path.read_text()
    for module, rule in rules_without_a_code(root / "server/src", text):
        code = catalog.next_code()
        # 422 means: we understood you, and the rules do not allow it.
        line = f'    {rule.name}: (status.HTTP_422_UNPROCESSABLE_CONTENT, "{code}"),\n'
        start = text.index("REFUSALS: dict")
        end = text.index("\n}\n", start) + 1
        text = text[:end] + line + text[end:]
        last = max(re.finditer(r"^(?:from \S+ import (?:\([^)]*\)|[^\n(]+)|import \S+)\n", text, re.M), key=re.Match.end)
        text = f"{text[: last.end()]}from {module} import {rule.name}\n{text[last.end() :]}"
        when = one_line(ast.get_docstring(rule) or "nobody has described this yet")
        catalog.add(upper_name(rule.name), code, when, sentence_of(rule), 422)
    path.write_text(text)


def give_routes_a_code(path: Path, catalog: Catalog) -> None:
    """Turns `raise HTTPException(...)` in a route into a `Refusal`, which has a code."""
    text = path.read_text()
    tree = ast.parse(text)
    changes = []
    for route in ast.walk(tree):
        if not isinstance(route, (ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        for part in ast.walk(route):
            if not (isinstance(part, ast.Call) and getattr(part.func, "id", "") == "HTTPException"):
                continue
            named = {word.arg: word.value for word in part.keywords}
            values = [*part.args, None, None]
            status, said = named.get("status_code", values[0]), named.get("detail", values[1])
            number = number_in(status)
            if number is None:
                continue
            code = catalog.next_code()
            message = one_line(text_in(said) or NO_WORDS)
            catalog.add(upper_name(route.name), code, f"the server refuses in `{route.name}`", message, number)
            rest = [f"{key}={ast.unparse(value)}" for key, value in named.items() if key == "headers"]
            new = ", ".join([ast.unparse(status), f'"{code}"', json.dumps(message, ensure_ascii=False), *rest])
            changes.append((ast.get_source_segment(text, part), f"Refusal({new})"))
    for old, new in changes:
        text = text.replace(old, new, 1)
    if changes:
        # `Refusal` takes the place of `HTTPException` in the imports.
        text = re.sub(r"(from fastapi import [^\n]*?)(?:, HTTPException|HTTPException, )", r"\1", text)
        if not re.search(r"import [^\n]*\bRefusal\b", text):
            text = re.sub(r"^from fastapi import", "from api.refusals import Refusal\nfrom fastapi import", text, count=1, flags=re.M)
        path.write_text(text)


def add_unknown_codes(path: Path, catalog: Catalog) -> None:
    """Adds the codes that the server uses and the catalog does not know. When both know a code and
    disagree about the number, the server is right.
    """
    for part in ast.walk(ast.parse(path.read_text())):
        values = part.args if isinstance(part, ast.Call) else getattr(part, "elts", [])
        if isinstance(part, ast.Dict):
            # A list such as `ERROR_CODES`, with a number in front of every code.
            values = [half for pair in zip(part.keys, part.values) for half in pair]
        for place, status in enumerate(values[:-1]):
            number, code = number_in(status), text_in(values[place + 1])
            if number is None or not re.fullmatch(r"[A-Z]+(?:_[A-Z\d]+)+", code or ""):
                continue
            known = catalog.numbers().get(code)
            if known is None:
                said = one_line(text_in(values[place + 2]) or NO_WORDS) if len(values) > place + 2 else NO_WORDS
                catalog.add(f"SERVER_{code}", code, f"the server refuses in `{path.name}`", said, number)
            elif known != number:
                catalog.correct(code, number)


def complete(root: Path) -> list[str]:
    """Completes the catalog for a copy of the project, and tells what it did."""
    catalog = Catalog(root / CATALOG)
    list_rules(root, catalog)
    for path in sorted((root / "server/src/api").rglob("*.py")):
        if path != root / REFUSALS:
            give_routes_a_code(path, catalog)
        add_unknown_codes(path, catalog)
    if catalog.added:
        catalog.path.write_text(catalog.text)
    return catalog.added


if __name__ == "__main__":
    done = complete(Path(__file__).resolve().parents[2])
    for line in done:
        # On GitHub, a line like this shows up as a note in the pull request.
        print(f"::notice title=Error catalog::{line}" if os.getenv("GITHUB_ACTIONS") else line)
    print(f"{len(done)} changes in the error catalog." if done else "The error catalog is complete.")
