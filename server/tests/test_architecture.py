"""Checks the rules in ARCHITECTURE.md, so a pull request that breaks one fails."""

import ast
import re
from pathlib import Path

import pytest

SOURCE = Path(__file__).resolve().parents[1] / "src"
FILES = [path.relative_to(SOURCE) for path in SOURCE.rglob("*.py")]

# A new folder in src/ is a business folder unless it is added here.
OUTER_FOLDERS = {"api", "persistence"}
BUSINESS_FILES = [path for path in FILES if len(path.parts) > 1 and path.parts[0] not in OUTER_FOLDERS]
API_FILES = [path for path in FILES if path.parts[0] == "api"]
SQL = re.compile(r"\b(SELECT .+ FROM|INSERT INTO|UPDATE \w+ SET|DELETE FROM)\b", re.DOTALL)


def imports(path):
    """Gives the first name of every import: `from repairs.stages import Stage` gives `repairs`."""
    found = set()
    for node in ast.walk(ast.parse((SOURCE / path).read_text())):
        if isinstance(node, ast.Import):
            found |= {name.name.split(".")[0] for name in node.names}
        elif isinstance(node, ast.ImportFrom) and node.level == 0:
            found.add(node.module.split(".")[0])
    return found


def test_there_are_files_to_check():
    assert {path.parts[0] for path in BUSINESS_FILES} >= {"places", "repairs", "personas", "impact"}


@pytest.mark.parametrize("path", BUSINESS_FILES, ids=str)
def test_business_rules_do_not_depend_on_the_web_or_the_database(path):
    assert not imports(path) & {"api", "persistence", "fastapi", "psycopg", "data_store", "config"}


@pytest.mark.parametrize("path", API_FILES, ids=str)
def test_only_dependencies_py_chooses_where_data_comes_from(path):
    if path != Path("api/dependencies.py"):
        assert not imports(path) & {"persistence", "psycopg", "data_store", "config"}


@pytest.mark.parametrize("path", API_FILES, ids=str)
def test_routes_call_an_action_and_never_a_repository(path):
    assert not re.search(r"\bdatabase\.\w+\.\w+\(", (SOURCE / path).read_text())


@pytest.mark.parametrize("path", [path for path in FILES if path.parts[0] == "persistence"], ids=str)
def test_the_database_code_does_not_know_about_the_web(path):
    assert not imports(path) & {"api", "fastapi"}


@pytest.mark.parametrize("path", [path for path in FILES if path.parts[0] != "persistence"], ids=str)
def test_only_the_persistence_folder_contains_sql(path):
    assert not SQL.search((SOURCE / path).read_text())
