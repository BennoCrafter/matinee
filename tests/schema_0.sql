-- The tables of version 0, the first that gets migrated. Never change this file.
CREATE TABLE users (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, password TEXT NOT NULL,
    admin INTEGER NOT NULL DEFAULT 0, settings TEXT NOT NULL DEFAULT '{}'
);
CREATE TABLE sessions (
    token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE TABLE entries ( -- without an episode: a film, a whole show, or with a season that season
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
CREATE TABLE watchlist ( -- owner 0 is the household's shared list
    owner INTEGER NOT NULL, title TEXT NOT NULL, added TEXT NOT NULL, PRIMARY KEY (owner, title)
) WITHOUT ROWID;
CREATE TABLE plugins (ref TEXT PRIMARY KEY, config TEXT NOT NULL);
CREATE TABLE cache (key TEXT PRIMARY KEY, data TEXT NOT NULL, at INTEGER NOT NULL);
CREATE TABLE tokens ( -- for Claude at /mcp
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL,
    token TEXT NOT NULL UNIQUE, created TEXT NOT NULL
);
CREATE TABLE state ( -- how far the Jellyfin sync got, and which notifications went out
    user_id INTEGER NOT NULL REFERENCES users ON DELETE CASCADE, key TEXT NOT NULL, value TEXT NOT NULL,
    PRIMARY KEY (user_id, key)
) WITHOUT ROWID;
CREATE TABLE vectors ( -- what the chat searches by meaning, see catalog.py
    title TEXT NOT NULL, lang TEXT NOT NULL, model TEXT NOT NULL, text TEXT NOT NULL, data TEXT NOT NULL,
    vector BLOB NOT NULL, PRIMARY KEY (title, lang)
);
