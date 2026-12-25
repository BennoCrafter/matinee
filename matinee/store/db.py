"""SQLite: one connection per thread, the schema and its migrations."""

import logging
import sqlite3
import threading
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path

log = logging.getLogger(__name__)

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, password TEXT NOT NULL,
    admin INTEGER NOT NULL DEFAULT 0, settings TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS entries ( -- without an episode: a film, a whole show, or with a season that season
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
    title TEXT NOT NULL, season INTEGER, episode INTEGER, date TEXT, rating INTEGER,
    moods TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '', tags TEXT NOT NULL DEFAULT '[]',
    fields TEXT NOT NULL DEFAULT '{}', source TEXT NOT NULL DEFAULT 'manual'
);
CREATE INDEX IF NOT EXISTS entries_diary ON entries (user_id, date DESC, id DESC);
CREATE INDEX IF NOT EXISTS entries_title ON entries (user_id, title);
CREATE TABLE IF NOT EXISTS seen (
    user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, title TEXT NOT NULL,
    season INTEGER NOT NULL, episode INTEGER NOT NULL, PRIMARY KEY (user_id, title, season, episode)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS watchlist (
    owner INTEGER NOT NULL, title TEXT NOT NULL, added TEXT NOT NULL, PRIMARY KEY (owner, title)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS lists (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, creator INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
    public INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS list_members ( -- the creator is one too
    list INTEGER NOT NULL REFERENCES lists ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
    PRIMARY KEY (list, user_id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS list_titles (
    list INTEGER NOT NULL REFERENCES lists ON DELETE CASCADE, title TEXT NOT NULL, added TEXT NOT NULL,
    PRIMARY KEY (list, title)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS plugins (ref TEXT PRIMARY KEY, config TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tokens ( -- for Claude at /mcp
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL,
    token TEXT NOT NULL UNIQUE, created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS state ( -- how far the Jellyfin sync got, and which notifications went out
    user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, key TEXT NOT NULL, value TEXT NOT NULL,
    PRIMARY KEY (user_id, key)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS vectors ( -- what the chat searches by meaning, see catalog.py
    title TEXT NOT NULL, lang TEXT NOT NULL, model TEXT NOT NULL, text TEXT NOT NULL, data TEXT NOT NULL,
    vector BLOB NOT NULL, PRIMARY KEY (title, lang)
);
CREATE TABLE IF NOT EXISTS pictures ( -- of people; the name is their public address
    user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL UNIQUE, data BLOB NOT NULL
);
"""

# SQL that brings an existing database to SCHEMA, oldest first; its place in the list is the version it starts from.
# Change SCHEMA and append here in the same commit. Never edit or remove one that was released.
MIGRATIONS: list[str] = [
    # the household's shared watchlist, owner 0, becomes a list with everyone on it
    """CREATE TABLE lists (
    id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, creator INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
    public INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE list_members ( -- the creator is one too
    list INTEGER NOT NULL REFERENCES lists ON DELETE CASCADE, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE,
    PRIMARY KEY (list, user_id)
) WITHOUT ROWID;
CREATE TABLE list_titles (
    list INTEGER NOT NULL REFERENCES lists ON DELETE CASCADE, title TEXT NOT NULL, added TEXT NOT NULL,
    PRIMARY KEY (list, title)
) WITHOUT ROWID;
INSERT INTO lists (name, creator)
    SELECT 'Together', id FROM users WHERE EXISTS (SELECT 1 FROM watchlist WHERE owner = 0) ORDER BY admin DESC, id LIMIT 1;
INSERT INTO list_members SELECT lists.id, users.id FROM lists, users;
INSERT INTO list_titles SELECT lists.id, title, added FROM lists, watchlist WHERE owner = 0;
DELETE FROM watchlist WHERE owner = 0;
UPDATE cache SET data = replace(data, '{"type": "shared"}', '{"type": "list", "name": "Together"}')
    WHERE key LIKE 'tonight:%';""",
    # one language model with fixed fields becomes a set of providers and a model for each job; "env" is the provider
    # from the environment, used by whatever was saved without an address
    """UPDATE plugins SET config = (
    SELECT json_object(
        'enabled', json(iif(enabled, 'true', 'false')),
        'providers', json_patch(
            iif(url != '', json_object('1', json_object('url', url, 'key', key)), '{}'),
            iif(embed_url != '', json_object('2', json_object('url', embed_url, 'key', embed_key)), '{}')
        ),
        'jobs', json_patch(
            iif(model != '', json_object('chat', json_object('provider', iif(url != '', '1', 'env'), 'model', model)), '{}'),
            iif(embed_model != '', json_object('embed', json_object(
                'provider', CASE WHEN embed_url != '' THEN '2' WHEN url != '' THEN '1' ELSE 'env' END, 'model', embed_model
            )), '{}')
        )
    ) FROM (SELECT
        coalesce(config ->> 'enabled', 1) AS enabled,
        coalesce(config ->> 'url', '') AS url, coalesce(config ->> 'key', '') AS key, coalesce(config ->> 'model', '') AS model,
        coalesce(config ->> 'embed_url', '') AS embed_url, coalesce(config ->> 'embed_key', '') AS embed_key,
        coalesce(config ->> 'embed_model', '') AS embed_model
    )
) WHERE ref = 'service.llm';""",
    # people can have a picture
    """CREATE TABLE pictures ( -- of people; the name is their public address
    user_id INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL UNIQUE, data BLOB NOT NULL
);""",
    # shows know the dates of all coming episodes; the refresher asks TMDB for them again
    "UPDATE cache SET at = 0 WHERE key LIKE 'title:%:tv-%' OR key LIKE 'season:%';",
]


class DB:
    def __init__(self, file: Path) -> None:
        self.file = file
        self._local = threading.local()
        self._prepare()

    def _prepare(self) -> None:
        """Creates the tables, or brings those of an older version up to date after saving a copy of the file."""
        con = self.con
        version, newest = con.execute("PRAGMA user_version").fetchone()[0], len(MIGRATIONS)
        if version > newest:
            raise RuntimeError(
                f"{self.file} is from a newer matinee (version {version}, this one knows {newest})"
            )
        fresh = not con.execute("SELECT 1 FROM sqlite_master").fetchone()
        steps = [] if fresh else MIGRATIONS[version:]
        if steps:
            with closing(
                sqlite3.connect(self.file.with_name(f"{self.file.stem}-before-{newest}.db"))
            ) as copy:
                con.backup(copy)
            log.info("database: version %s to %s, the old one is kept next to it", version, newest)
        con.execute("PRAGMA foreign_keys = OFF")  # or rebuilding a table would delete what refers to it
        try:
            con.executescript(
                "\n".join(["BEGIN IMMEDIATE;", *steps, SCHEMA, f"PRAGMA user_version = {newest};", "COMMIT;"])
            )
        except sqlite3.Error:
            if con.in_transaction:
                con.execute("ROLLBACK")
            raise
        finally:
            con.execute("PRAGMA foreign_keys = ON")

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
