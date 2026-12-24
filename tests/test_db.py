"""Databases of older versions come along with an update."""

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
