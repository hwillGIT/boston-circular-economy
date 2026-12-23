"""Think of this file as a friendly proofreader. It reads every Python file in the project and
points at any part that has no explanation, so nobody has to guess what a piece of code is
for.

It only sees that an explanation is there. Whether it is any good is up to the people who
review it. CONTRIBUTING.md says how to write one.
"""

import ast
import subprocess
from pathlib import Path

import pytest

# The folder of the whole project.
ROOT = Path(__file__).resolve().parents[1]

# Every Python file that is part of the project. Empty files have nothing to explain.
FILES = [
    path
    for path in subprocess.run(
        ["git", "ls-files", "*.py"], cwd=ROOT, capture_output=True, text=True, check=True
    ).stdout.splitlines()
    if (ROOT / path).exists() and (ROOT / path).read_text().strip()
]


def unexplained(code: str) -> list[str]:
    """Lists every part of a file that has no explanation, with its line number.

    - The file itself, each class, and each function need a docstring.
    - Each value at the top of the file needs a comment right above it.
    """
    tree = ast.parse(code)
    lines = code.splitlines()
    missing = [] if ast.get_docstring(tree) else ["line 1: the file"]
    for part in ast.walk(tree):
        if isinstance(part, (ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)):
            if not ast.get_docstring(part):
                missing.append(f"line {part.lineno}: {part.name}")
    for part in tree.body:
        if isinstance(part, (ast.Assign, ast.AnnAssign)):
            if not lines[part.lineno - 2].startswith("#"):
                name = part.targets[0] if isinstance(part, ast.Assign) else part.target
                missing.append(f"line {part.lineno}: {ast.unparse(name)}")
    return missing


def test_there_are_files_to_check():
    """The test below would happily pass on an empty list, so first make sure it is not."""
    assert "server/src/main.py" in FILES and "etl/src/etl/matching.py" in FILES


def test_a_missing_explanation_is_found():
    """Shows the proofreader a file with nothing in order, and expects it to notice."""
    code = "SIZE = 1\n\n\nclass Box:\n    def open(self):\n        pass\n"
    assert unexplained(code) == ["line 1: the file", "line 4: Box", "line 5: open", "line 1: SIZE"]


@pytest.mark.parametrize("path", FILES)
def test_every_part_explains_itself(path):
    """Fails with the list of parts that still need a sentence or two."""
    assert not (missing := unexplained((ROOT / path).read_text())), (
        f"\n\n{path} has parts without an explanation:\n  " + "\n  ".join(missing)
        + "\n\nSay what each one does and why it is there. CONTRIBUTING.md has an example.\n"
    )
