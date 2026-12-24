"""SQLite: one connection per thread, and the schema."""

import sqlite3
import threading
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

# never edit a released step, only append: PRAGMA user_version counts the ones that ran
MIGRATIONS = (
    """
    CREATE TABLE users (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, password TEXT NOT NULL,
        admin INTEGER NOT NULL DEFAULT 0, settings TEXT NOT NULL DEFAULT '{}'
    );
    CREATE TABLE sessions (
        token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, expires INTEGER NOT NULL
    );
    CREATE TABLE entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
        title TEXT NOT NULL, season INTEGER, episode INTEGER, date TEXT, rating INTEGER,
        moods TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '[]',
        fields TEXT NOT NULL DEFAULT '{}', source TEXT NOT NULL DEFAULT 'manual'
    );
    CREATE INDEX entries_diary ON entries (user_id, date DESC, id DESC);
    CREATE INDEX entries_title ON entries (user_id, title);
    CREATE TABLE seen (
        user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, title TEXT NOT NULL,
        season INTEGER NOT NULL, episode INTEGER NOT NULL, PRIMARY KEY (user_id, title, season, episode)
    ) WITHOUT ROWID;
    CREATE TABLE ratings ( -- of whole shows (season -1) and seasons; films and episodes are rated in their entries
        user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, title TEXT NOT NULL,
        season INTEGER NOT NULL, rating INTEGER NOT NULL, PRIMARY KEY (user_id, title, season)
    ) WITHOUT ROWID;
    CREATE TABLE watchlist ( -- owner 0 is the household's shared list
        owner INTEGER NOT NULL, title TEXT NOT NULL, added TEXT NOT NULL, PRIMARY KEY (owner, title)
    ) WITHOUT ROWID;
    CREATE TABLE plugins (ref TEXT PRIMARY KEY, config TEXT NOT NULL);
    CREATE TABLE cache (key TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL);
    """,
    """
    CREATE TABLE tokens ( -- for Claude at /mcp
        id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL,
        token TEXT NOT NULL UNIQUE, created TEXT NOT NULL
    );
    CREATE TABLE state ( -- how far the Jellyfin sync got, and which notifications went out
        user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, key TEXT NOT NULL, value TEXT NOT NULL,
        PRIMARY KEY (user_id, key)
    ) WITHOUT ROWID;
    """,
    """
    CREATE TABLE vectors ( -- what the chat searches by meaning, see catalog.py
        title TEXT NOT NULL, lang TEXT NOT NULL, model TEXT NOT NULL, text TEXT NOT NULL, data TEXT NOT NULL,
        vector BLOB NOT NULL, PRIMARY KEY (title, lang)
    );
    """,
    """
    UPDATE cache SET at = 0 WHERE key LIKE 'title:%'; -- they come back with a trailer
    """,
)


class DB:
    def __init__(self, file: Path) -> None:
        self.file = file
        self._local = threading.local()
        version = self.one("PRAGMA user_version")[0]
        for n, script in enumerate(MIGRATIONS[version:], version + 1):
            self.con.executescript(f"BEGIN IMMEDIATE; {script}; PRAGMA user_version = {n}; COMMIT;")

    @property
    def con(self) -> sqlite3.Connection:
        if not hasattr(self._local, "con"):
            con = sqlite3.connect(self.file, timeout=10, isolation_level=None)
            con.row_factory = sqlite3.Row
            con.execute("PRAGMA journal_mode = WAL")
            con.execute("PRAGMA foreign_keys = ON")
            self._local.con = con
        return self._local.con

    def all(self, sql: str, *args: object) -> list[sqlite3.Row]:
        return self.con.execute(sql, args).fetchall()

    def one(self, sql: str, *args: object) -> sqlite3.Row | None:
        return self.con.execute(sql, args).fetchone()

    def run(self, sql: str, *args: object) -> sqlite3.Cursor:
        return self.con.execute(sql, args)

    @contextmanager
    def tx(self) -> Iterator[None]:
        self.con.execute("BEGIN IMMEDIATE")
        try:
            yield
        except BaseException:
            self.con.execute("ROLLBACK")
            raise
        self.con.execute("COMMIT")
