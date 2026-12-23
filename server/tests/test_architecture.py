"""Guards the agreements in ARCHITECTURE.md. If someone breaks one without noticing, a test
says so. Nobody has to remember them all.
"""

import ast
import re
from pathlib import Path

import pytest

# The server's code.
SOURCE = Path(__file__).resolve().parents[1] / "src"
# Every Python file in it.
FILES = [path.relative_to(SOURCE) for path in SOURCE.rglob("*.py")]

# Folders that deal with the web or the database. Any other folder in src/ holds rules,
# unless you add it here.
OUTER_FOLDERS = {"api", "persistence"}
# The files with rules.
BUSINESS_FILES = [path for path in FILES if len(path.parts) > 1 and path.parts[0] not in OUTER_FOLDERS]
# The files with routes.
API_FILES = [path for path in FILES if path.parts[0] == "api"]
# What a question to the database looks like.
SQL = re.compile(r"\b(SELECT .+ FROM|INSERT INTO|UPDATE \w+ SET|DELETE FROM)\b", re.DOTALL)


def imports(path):
    """Lists what a file uses. `from repairs.stages import Stage` counts as `repairs`."""
    found = set()
    for node in ast.walk(ast.parse((SOURCE / path).read_text())):
        if isinstance(node, ast.Import):
            found |= {name.name.split(".")[0] for name in node.names}
        elif isinstance(node, ast.ImportFrom) and node.level == 0:
            found.add(node.module.split(".")[0])
    return found


def test_there_are_files_to_check():
    """The other tests would happily pass on an empty list, so first make sure there is
    something to check.
    """
    assert {path.parts[0] for path in BUSINESS_FILES} >= {
        "places", "repairs", "personas", "impact", "events"
    }


@pytest.mark.parametrize("path", BUSINESS_FILES, ids=str)
def test_business_rules_do_not_depend_on_the_web_or_the_database(path):
    """A rule stays true whether it is asked by a website, an app, or a test."""
    assert not imports(path) & {"api", "persistence", "fastapi", "psycopg", "data_store", "config"}


@pytest.mark.parametrize("path", API_FILES, ids=str)
def test_only_dependencies_py_chooses_where_data_comes_from(path):
    """One file makes that choice, so moving to another database means changing one file."""
    if path != Path("api/dependencies.py"):
        assert not imports(path) & {"persistence", "psycopg", "data_store", "config"}


@pytest.mark.parametrize("path", API_FILES, ids=str)
def test_routes_call_an_action_and_never_a_repository(path):
    """A route that goes straight to the database would skip the rules."""
    assert not re.search(r"\bdatabase\.\w+\.\w+\(", (SOURCE / path).read_text())


@pytest.mark.parametrize("path", [path for path in FILES if path.parts[0] == "persistence"], ids=str)
def test_the_database_code_does_not_know_about_the_web(path):
    """The database code would otherwise be useless for scripts and tests."""
    assert not imports(path) & {"api", "fastapi"}


@pytest.mark.parametrize("path", [path for path in FILES if path.parts[0] != "persistence"], ids=str)
def test_only_the_persistence_folder_contains_sql(path):
    """Someone who changes a table should only have to look in one folder."""
    assert not SQL.search((SOURCE / path).read_text())


def test_only_a_transaction_can_save():
    """`Database` hands out drawers for looking, and `Unit` hands out the same drawers for saving. A
    drawer for looking that changes something would open a way around the transaction.
    """
    tree = ast.parse((SOURCE / "persistence/database.py").read_text())
    classes = {node.name: ast.unparse(node) for node in tree.body if isinstance(node, ast.ClassDef)}
    drawers = re.findall(r"self\.\w+ = (\w+)\(", classes["Database"])
    assert drawers and all(name.endswith("Reader") for name in drawers)
    assert all(name.endswith("Repository") for name in re.findall(r"self\.\w+ = (\w+)\(", classes["Unit"]))

    readers = {
        node.name: ast.unparse(node)
        for path in (SOURCE / "persistence").glob("*.py")
        for node in ast.parse(path.read_text()).body
        if isinstance(node, ast.ClassDef) and node.name.endswith("Reader")
    }
    assert set(drawers) == set(readers)
    changing = re.compile(r"\b(INSERT INTO|UPDATE|DELETE FROM|LOCK TABLE)\b")
    assert [name for name, code in readers.items() if changing.search(code)] == []
