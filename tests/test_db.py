"""Databases of older versions come along with an update."""

import json
import sqlite3
from pathlib import Path

import pytest

from matinee.store import db

ADD = "ALTER TABLE entries ADD COLUMN place TEXT NOT NULL DEFAULT '';"
REBUILD = """CREATE TABLE new (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, password TEXT NOT NULL,
    admin INTEGER NOT NULL DEFAULT 0, settings TEXT NOT NULL DEFAULT '{}'
);
INSERT INTO new SELECT * FROM users; DROP TABLE users; ALTER TABLE new RENAME TO users;"""


@pytest.fixture
def old(tmp_path) -> Path:
    file = tmp_path / "matinee.db"
    con = sqlite3.connect(file)
    con.executescript(Path(__file__).with_name("schema_0.sql").read_text())
    con.execute("INSERT INTO users (name, password) VALUES ('Ben', 'x')")
    con.execute("INSERT INTO entries (user_id, title, note) VALUES (1, 'movie-1', 'Lovely')")
    con.commit()
    con.close()
    return file


def shape(d: db.DB) -> dict:
    tables = [r["name"] for r in d.all("SELECT name FROM sqlite_master WHERE type = 'table'")]
    columns = {t: {tuple(c)[1:] for c in d.all(f"PRAGMA table_info({t})")} for t in tables}
    return columns | {
        "indexes": {r["name"] for r in d.all("SELECT name FROM sqlite_master WHERE type = 'index'")}
    }


def test_an_old_database_ends_up_like_a_new_one(old, tmp_path):
    """Fails when SCHEMA was changed without a migration."""
    assert shape(db.DB(old)) == shape(db.DB(tmp_path / "new.db"))


def test_the_shared_watchlist_becomes_a_list(old):
    con = sqlite3.connect(old)
    con.execute("INSERT INTO users (name, password, admin) VALUES ('Jo', 'x', 1)")
    con.executemany("INSERT INTO watchlist VALUES (?, ?, 'today')", [(0, "movie-1"), (1, "movie-2")])
    con.execute("""INSERT INTO cache VALUES ('tonight:1', '{"reason": {"type": "shared"}}', 0)""")
    con.commit()
    con.close()
    d = db.DB(old)
    assert tuple(d.one("SELECT name, creator FROM lists")) == ("Together", 2)
    assert [r["user_id"] for r in d.all("SELECT user_id FROM list_members")] == [1, 2]
    assert [tuple(r) for r in d.all("SELECT title, added FROM list_titles")] == [("movie-1", "today")]
    assert [r["title"] for r in d.all("SELECT title FROM watchlist")] == ["movie-2"]
    assert d.one("SELECT data FROM cache")["data"] == '{"reason": {"type": "list", "name": "Together"}}'


@pytest.mark.parametrize(
    ("before", "providers", "jobs"),
    [
        (
            {"url": "http://a", "key": "k", "model": "m", "embed_model": "e", "enabled": False},
            {"1": {"url": "http://a", "key": "k"}},
            {"chat": {"provider": "1", "model": "m"}, "embed": {"provider": "1", "model": "e"}},
        ),
        (
            {"url": "http://a", "model": "m", "embed_url": "http://b", "embed_model": "e"},
            {"1": {"url": "http://a", "key": ""}, "2": {"url": "http://b", "key": ""}},
            {"chat": {"provider": "1", "model": "m"}, "embed": {"provider": "2", "model": "e"}},
        ),
        ({"model": "m"}, {}, {"chat": {"provider": "env", "model": "m"}}),
    ],
)
def test_the_language_model_becomes_a_provider_with_jobs(old, before, providers, jobs):
    con = sqlite3.connect(old)
    con.execute("INSERT INTO plugins VALUES ('service.llm', ?)", (json.dumps(before),))
    con.commit()
    con.close()
    after = json.loads(db.DB(old).one("SELECT config FROM plugins")["config"])
    assert after == {"enabled": before.get("enabled", True), "providers": providers, "jobs": jobs}


def test_migrations_run_once_and_keep_everything(old, tmp_path, monkeypatch):
    monkeypatch.setattr(db, "MIGRATIONS", [ADD, REBUILD])
    for _ in range(2):  # the second start has nothing to do
        d = db.DB(old)
        assert tuple(d.one("SELECT note, place FROM entries")) == ("Lovely", "")
        assert d.one("PRAGMA user_version")[0] == 2 and d.one("PRAGMA foreign_keys")[0] == 1
    copy = sqlite3.connect(tmp_path / "matinee-before-2.db")
    assert copy.execute("SELECT note FROM entries").fetchall() == [("Lovely",)]
    assert copy.execute("PRAGMA user_version").fetchone() == (0,)


def test_a_new_database_needs_no_migration(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "MIGRATIONS", ["this would fail;"])
    assert db.DB(tmp_path / "matinee.db").one("PRAGMA user_version")[0] == 1
    assert not list(tmp_path.glob("*before*"))


def test_a_failed_migration_changes_nothing(old, monkeypatch):
    monkeypatch.setattr(db, "MIGRATIONS", [ADD, "this fails;"])
    with pytest.raises(sqlite3.Error):
        db.DB(old)
    monkeypatch.setattr(db, "MIGRATIONS", [ADD])
    assert db.DB(old).one("SELECT place FROM entries")["place"] == ""


def test_a_newer_database_is_left_alone(old, monkeypatch):
    monkeypatch.setattr(db, "MIGRATIONS", [ADD])
    db.DB(old)
    monkeypatch.setattr(db, "MIGRATIONS", [])
    with pytest.raises(RuntimeError, match="newer matinee"):
        db.DB(old)
