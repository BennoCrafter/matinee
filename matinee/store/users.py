"""People in the household: accounts, sessions and each person's settings."""

import hashlib
import json
import re
import secrets
import time
from datetime import UTC, date, datetime
from typing import Any

from matinee import app, plugins, themes

SESSION_DAYS = 180
MAX_PICTURE = 1024 * 1024
MOODS = [
    ("😂", "Funny"), ("😭", "Sad"), ("🥰", "Heartwarming"), ("😱", "Thrilling"), ("🤯", "Mind-blowing"),
    ("🤔", "Thoughtful"), ("😌", "Calm"), ("🍿", "Fun"), ("😴", "Boring"), ("😡", "Annoying"),
]  # fmt: skip
DEFAULTS = {
    "lang": "en",
    "scale": "stars",
    "detail": "poster",
    "theme": {"name": None, "mode": "auto", "color": None},
    "services": [],
    "watch": [],
    "moods": [{"emoji": e, "label": label} for e, label in MOODS],
    "public": False,
    "jellyfin": None,
    "ai": True,
    "ai_at": "17:00",
    "chat": True,
    "chat_diary": True,
    "chat_available": False,
    "chat_seen": False,
    "chat_count": 5,
    "chat_note": "",
    "notify": {"episode": True, "season": True, "rating": True},
}


def _hash(password: str, salt: str) -> str:
    return hashlib.scrypt(password.encode(), salt=salt.encode(), n=2**14, r=8, p=1).hex()


def _stored(password: Any) -> str:
    if not isinstance(password, str) or not 8 <= len(password) <= 200:
        raise ValueError("The password needs at least 8 characters")
    salt = secrets.token_hex(8)
    return f"{salt}${_hash(password, salt)}"


def _matches(password: Any, stored: str) -> bool:
    salt, digest = stored.split("$", 1)
    return secrets.compare_digest(_hash(str(password)[:200], salt), digest)


def me(row: Any) -> dict:
    saved = {**DEFAULTS, **json.loads(row["settings"])}
    saved["theme"] = DEFAULTS["theme"] | saved["theme"]
    known = [s["source"] for s in saved["watch"]]
    names = plugins.registry()["source"]
    # sources added by an update appear at the end; removed ones disappear
    saved["watch"] = [s for s in saved["watch"] if s["source"] in names]
    saved["watch"] += [{"source": n, "on": True} for n in names if n not in known]
    picture = app.db.one("SELECT name FROM pictures WHERE user_id = ?", row["id"])
    return {
        "id": row["id"],
        "name": row["name"],
        "picture": f"/img/people/{picture['name']}.jpg" if picture else None,
        "admin": bool(row["admin"]),
        "settings": saved,
    }


def get(user_id: int) -> dict | None:
    row = app.db.one("SELECT * FROM users WHERE id = ?", user_id)
    return me(row) if row else None


def setup_needed() -> bool:
    return app.db.one("SELECT 1 FROM users") is None


def listing() -> list[dict]:
    people = [me(r) for r in app.db.all("SELECT * FROM users ORDER BY id")]
    return [
        {k: p[k] for k in ("id", "name", "picture", "admin")} | {"public": p["settings"]["public"]}
        for p in people
    ]


def create(name: Any, password: Any, first: bool = False) -> dict:
    name = str(name or "").strip()
    if not 1 <= len(name) <= 40:
        raise ValueError("The name needs 1 to 40 characters")
    stored = _stored(password)
    with app.db.tx():
        if first and not setup_needed():
            raise PermissionError("matinee is already set up")
        if app.db.one("SELECT 1 FROM users WHERE name = ?", name):
            raise ValueError("This name is taken")
        new = app.db.run("INSERT INTO users (name, password, admin) VALUES (?, ?, ?)", name, stored, first)
    return get(new.lastrowid)


def delete(user_id: int) -> None:
    with app.db.tx():
        app.db.run("DELETE FROM watchlist WHERE owner = ?", user_id)
        # a list others are on stays theirs, the rest goes with the person
        app.db.run("UPDATE lists SET creator = (SELECT MIN(user_id) FROM list_members WHERE list = lists.id AND user_id != creator) WHERE creator = ? AND EXISTS (SELECT 1 FROM list_members WHERE list = lists.id AND user_id != creator)", user_id)  # fmt: skip
        app.db.run("DELETE FROM users WHERE id = ?", user_id)


def login(name: Any, password: Any) -> dict | None:
    row = app.db.one("SELECT * FROM users WHERE name = ?", str(name or "").strip())
    if row and _matches(password, row["password"]):
        return me(row)
    time.sleep(1)  # slows down password guessing
    return None


def change_password(user_id: int, old: Any, new: Any, keep_token: str) -> None:
    row = app.db.one("SELECT password FROM users WHERE id = ?", user_id)
    if not _matches(old, row["password"]):
        time.sleep(1)
        raise ValueError("The old password is wrong")
    stored = _stored(new)
    with app.db.tx():
        app.db.run("UPDATE users SET password = ? WHERE id = ?", stored, user_id)
        app.db.run("DELETE FROM sessions WHERE user_id = ? AND token != ?", user_id, _digest(keep_token))


def save_picture(user_id: int, content: Any) -> dict:
    if not isinstance(content, bytes) or not content.startswith(b"\xff\xd8\xff"):
        raise ValueError("The picture must be a JPEG")
    if len(content) > MAX_PICTURE:
        raise ValueError("This picture is too big")
    # images are served without signing in, so the name has to be one nobody can guess; a new one also gets past caches
    app.db.run("REPLACE INTO pictures VALUES (?, ?, ?)", user_id, secrets.token_hex(16), content)
    return get(user_id)


def delete_picture(user_id: int) -> dict:
    app.db.run("DELETE FROM pictures WHERE user_id = ?", user_id)
    return get(user_id)


# ---------- sessions: only the token's hash is stored, a leaked database signs nobody in ----------


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def open_session(user_id: int) -> str:
    token, now = secrets.token_urlsafe(32), int(time.time())
    app.db.run("DELETE FROM sessions WHERE expires < ?", now)
    app.db.run("INSERT INTO sessions VALUES (?, ?, ?)", _digest(token), user_id, now + SESSION_DAYS * 86400)
    return token


def by_token(token: str) -> dict | None:
    row = app.db.one(
        "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires > ?",
        _digest(token),
        int(time.time()),
    )
    return me(row) if row else None


def close_session(token: str) -> None:
    app.db.run("DELETE FROM sessions WHERE token = ?", _digest(token))


# ---------- access tokens for Claude: they open /mcp and nothing else ----------


def tokens(user_id: int) -> list[dict]:
    return [
        dict(r)
        for r in app.db.all("SELECT id, name, created FROM tokens WHERE user_id = ? ORDER BY id", user_id)
    ]


def create_token(user_id: int, name: Any) -> str:
    token = "mat_" + secrets.token_urlsafe(32)
    name = str(name or "").strip()[:40] or "Claude"
    app.db.run("INSERT INTO tokens (user_id, name, token, created) VALUES (?, ?, ?, ?)", user_id, name, _digest(token), date.today().isoformat())  # fmt: skip
    return token


def revoke_token(user_id: int, token_id: int) -> None:
    app.db.run("DELETE FROM tokens WHERE id = ? AND user_id = ?", token_id, user_id)


def by_access_token(token: str) -> dict | None:
    row = app.db.one(
        "SELECT u.* FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.token = ?", _digest(token)
    )
    return me(row) if row else None


# ---------- settings ----------


def _choice(*allowed: str):
    def clean(value: Any) -> str:
        if value not in allowed:
            raise ValueError("must be one of " + ", ".join(map(str, allowed)))
        return value

    return clean


def _theme(value: Any) -> dict:
    color = value["color"]
    if color is not None and not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
        raise ValueError("needs a colour like #a3243b")
    name, mode = value.get("name"), value.get("mode", "auto")
    if name is not None and name not in themes.NAMES:
        raise ValueError("unknown theme")
    if mode not in ("auto", "light", "dark"):
        raise ValueError("needs auto, light or dark")
    return {"name": name, "mode": mode, "color": color}


def _moods(value: Any) -> list[dict]:
    moods = [{"emoji": str(m["emoji"]).strip()[:16], "label": str(m["label"]).strip()[:30]} for m in value]
    if not 1 <= len(moods) <= 24 or not all(m["emoji"] for m in moods):
        raise ValueError("needs 1 to 24 emojis")
    if len({m["emoji"] for m in moods}) < len(moods):
        raise ValueError("has the same emoji twice")
    return moods


def _watch(value: Any) -> list[dict]:
    names = plugins.registry()["source"]
    out = {s["source"]: bool(s["on"]) for s in value if s["source"] in names}
    return [{"source": k, "on": v} for k, v in out.items()]


def _jellyfin(value: Any) -> str | None:
    if value is not None and not re.fullmatch(r"[0-9a-fA-F-]{32,36}", value):
        raise ValueError("is not a Jellyfin account")
    return value


def _clock(value: Any) -> str:
    if not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", value):
        raise ValueError("is not a time like 17:00")
    return value


CLEAN = {
    "lang": _choice("en", "de"),
    "scale": _choice("stars", "ten"),
    "detail": _choice("poster", "stage", "compact"),
    "theme": _theme,
    "services": lambda v: sorted({int(i) for i in v}),
    "watch": _watch,
    "moods": _moods,
    "public": bool,
    "jellyfin": _jellyfin,
    "ai": bool,
    "ai_at": _clock,
    "chat": bool,
    "chat_diary": bool,
    "chat_available": bool,
    "chat_seen": bool,
    "chat_count": _choice(3, 5, 8),
    "chat_note": lambda v: str(v).strip()[:500],
    "notify": lambda v: {k: bool(v[k]) for k in DEFAULTS["notify"]},
}


def jellyfin_accounts(but: int) -> set[str]:
    rows = app.db.all("SELECT json_extract(settings, '$.jellyfin') FROM users WHERE id != ?", but)
    return {r[0] for r in rows if r[0]}


def save_settings(user_id: int, changes: dict) -> dict:
    clean = {}
    for key, value in changes.items():
        if key not in CLEAN:
            raise ValueError(f"Unknown setting {key}")
        try:
            clean[key] = CLEAN[key](value)
        except (TypeError, KeyError, AttributeError):
            raise ValueError(f"{key} has the wrong form") from None
        except ValueError as e:
            raise ValueError(f"{key} {e}") from None
    with app.db.tx():
        saved = json.loads(app.db.one("SELECT settings FROM users WHERE id = ?", user_id)["settings"])
        if (account := clean.get("jellyfin")) and account != saved.get("jellyfin"):
            if account in jellyfin_accounts(but=user_id):
                raise ValueError("Someone else uses this Jellyfin account")
            # only what is finished from now on gets logged, not years of history
            app.db.run("REPLACE INTO state VALUES (?, 'jellyfin', ?)", user_id, datetime.now(UTC).isoformat())
        app.db.run("UPDATE users SET settings = ? WHERE id = ?", json.dumps(saved | clean), user_id)
    return get(user_id)
