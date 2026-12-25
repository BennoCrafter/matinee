"""Diary entries and episode progress."""

import json
import re
from datetime import date, timedelta
from typing import Any

from matinee import app, plugins
from matinee.library import View, reached
from matinee.plugins.services import tmdb


class Loses(Exception):
    """Marking unseen would delete entries with something the person wrote or rated."""

    def __init__(self, count: int) -> None:
        self.count = count


def _touched(r: Any) -> bool:
    return bool(r["rating"] or r["note"] or json.loads(r["moods"]) or json.loads(r["tags"]) or any(json.loads(r["fields"]).values()))  # fmt: skip


def _entry(r: Any, view: View) -> dict:
    episode_title = None
    if r["episode"] is not None:
        eps = next((e for lang in (view.lang, *tmdb.LANGS) if (e := app.cache.peek(f"season:{lang}:{r['title']}:{r['season']}"))), [])  # fmt: skip
        episode_title = next((e["title"] for e in eps if e["n"] == r["episode"]), None)
    return {
        "id": r["id"],
        "title": view.card(tmdb.known(r["title"], view.lang)),
        "season": r["season"],
        "episode": r["episode"],
        "episode_title": episode_title,
        "date": r["date"],
        "rating": r["rating"],
        "moods": json.loads(r["moods"]),
        "note": r["note"],
        "tags": json.loads(r["tags"]),
        "fields": json.loads(r["fields"]),
        "source": r["source"],
    }


def of_title(me: dict, title_id: str, view: View) -> list[dict]:
    rows = app.db.all("SELECT * FROM entries WHERE user_id = ? AND title = ? ORDER BY COALESCE(date, '') DESC, id DESC", me["id"], title_id)  # fmt: skip
    return [_entry(r, view) for r in rows]


def page(me: dict, owner: int, before: str = "", limit: int = 50, month: str = "") -> dict:
    """Titles are shown the way `me` sees them, also in someone else's diary."""
    view = View(me)
    if month:
        if not re.fullmatch(r"\d{4}-\d\d", month):
            raise ValueError("The month must look like 2026-12")
        rows = app.db.all("SELECT * FROM entries WHERE user_id = ? AND date >= ? AND date <= ? ORDER BY date DESC, id DESC", owner, f"{month}-01", f"{month}-31")  # fmt: skip
        return {"entries": [_entry(r, view) for r in rows], "next": None}
    day, _, last = before.partition("|")
    if before and not last.isdigit():
        raise ValueError("Unknown page")
    limit = min(max(limit, 1), 200)
    rows = app.db.all(
        "SELECT * FROM entries WHERE user_id = ? AND (? = '' OR (COALESCE(date, ''), id) < (?, ?)) ORDER BY COALESCE(date, '') DESC, id DESC LIMIT ?",
        owner, before, day, int(last or 0), limit + 1,
    )  # fmt: skip
    more = rows[limit - 1] if len(rows) > limit else None
    return {
        "entries": [_entry(r, view) for r in rows[:limit]],
        "next": f"{more['date'] or ''}|{more['id']}" if more else None,
    }


def _date(value: Any) -> str:
    try:
        day = date.fromisoformat(value)
    except (TypeError, ValueError):
        raise ValueError("The date must look like 2026-12-24") from None
    if day > date.today() + timedelta(days=1):  # a phone in another time zone may be a day ahead
        raise ValueError("The date is in the future")
    return day.isoformat()


def add(me: dict, title_id: str, season: int | None = None, episode: int | None = None, day: str | None = "", previous: bool = False, source: str = "manual", details: dict | None = None) -> dict:  # fmt: skip
    """Without a day it was today; None means nobody knows when. `details` are what `edit` takes."""
    lang = me["settings"]["lang"]
    data = tmdb.title(title_id, lang, 30 * tmdb.DAY)
    if day is not None:
        day = _date(day or date.today().isoformat())
    show = data["kind"] == "tv"
    if (episode is not None and season is None) or (season is not None and not show):
        raise ValueError("An episode needs a show, a season and a number")
    earlier = []
    if episode is None and show:
        if season is not None and all(s["n"] != season for s in data["seasons"]):
            raise ValueError("Unknown season")
        earlier = [e for e in View(me).unseen(data) if season in (None, e[0])]
    elif episode is not None:
        if all(e["n"] != episode for e in tmdb.season(title_id, season, lang)):
            raise ValueError("Unknown episode")
        if season:
            earlier = View(me).unseen(data, before=(season, episode))
    with app.db.tx():
        new = app.db.run("INSERT INTO entries (user_id, title, season, episode, date, source) VALUES (?, ?, ?, ?, ?, ?)", me["id"], title_id, season, episode, day, source).lastrowid  # fmt: skip
        marks = [] if episode is None else [(season, episode)]
        for s, n in marks + ([e[:2] for e in earlier] if previous else []):
            app.db.run("INSERT OR IGNORE INTO seen VALUES (?, ?, ?, ?)", me["id"], title_id, s, n)
        app.db.run("DELETE FROM watchlist WHERE owner = ? AND title = ?", me["id"], title_id)
        edit(me, new, details or {})
    return {"entry": get(me, new), "missed": 0 if previous else len(earlier)}


def rate(me: dict, title_id: str, value: Any, season: int | None) -> dict:
    """Rates a show or a season as a whole: in its newest entry, or in a new one from today. None takes away the rating
    that is shown, which may be in an older entry."""
    if tmdb.known(title_id, me["settings"]["lang"])["kind"] != "tv":
        raise ValueError("A film is rated in its diary entry")
    value = rating(value)
    row = app.db.one("SELECT id FROM entries WHERE user_id = ? AND title = ? AND season IS ? AND episode IS NULL AND (? OR rating IS NOT NULL) ORDER BY COALESCE(date, '') DESC, id DESC", me["id"], title_id, season, value is not None)  # fmt: skip
    if not row and value is None:
        raise ValueError("There is no rating to remove")
    entry = row["id"] if row else add(me, title_id, season)["entry"]["id"]
    return edit(me, entry, {"rating": value})


def _own(me: dict, entry_id: int) -> Any:
    row = app.db.one("SELECT * FROM entries WHERE id = ? AND user_id = ?", entry_id, me["id"])
    if not row:
        raise LookupError("This entry is gone")
    return row


def get(me: dict, entry_id: int) -> dict:
    return _entry(_own(me, entry_id), View(me))


def rating(value: Any) -> int | None:
    if value is None:
        return None
    if type(value) is not int or not 1 <= value <= 10:
        raise ValueError("A rating is a number from 1 to 10")
    return value


def _words(value: Any, limit: int) -> str:
    if not isinstance(value, list) or not all(isinstance(v, str) for v in value):
        raise ValueError("Moods and tags must be lists of words")
    return json.dumps(list(dict.fromkeys(v.strip()[:limit] for v in value if v.strip()))[:30])


def _fields(value: Any, old: str) -> str:
    if not isinstance(value, dict):
        raise ValueError("Unknown field")
    known = plugins.registry()["field"]
    if not value.keys() <= known.keys() | json.loads(old).keys():
        raise ValueError("Unknown field")
    merged = json.loads(old) | {k: str(v or "").strip()[:200] for k, v in value.items()}
    return json.dumps({k: v for k, v in merged.items() if v})


def edit(me: dict, entry_id: int, changes: dict) -> dict:
    row = _own(me, entry_id)
    clean = {
        "date": lambda v: None if v is None else _date(v),
        "rating": rating,
        "moods": lambda v: _words(v, 16),
        "note": lambda v: str(v or "").strip()[:10_000],
        "tags": lambda v: _words(v, 50),
        "fields": lambda v: _fields(v, row["fields"]),
    }
    if not changes.keys() <= clean.keys():
        raise ValueError("Unknown field")
    values = {k: clean[k](v) for k, v in changes.items()}
    if values:
        columns = ", ".join(f"{k} = ?" for k in values)  # names come from `clean`, never from the request
        app.db.run(f"UPDATE entries SET {columns} WHERE id = ?", *values.values(), entry_id)
    return get(me, entry_id)


def delete(me: dict, entry_id: int) -> None:
    with app.db.tx():
        row = _own(me, entry_id)
        app.db.run("DELETE FROM entries WHERE id = ?", entry_id)
        if row["episode"] is None:
            return
        at = (me["id"], row["title"], row["season"], row["episode"])
        if not app.db.one("SELECT 1 FROM entries WHERE user_id = ? AND title = ? AND season = ? AND episode = ?", *at):  # fmt: skip
            app.db.run("DELETE FROM seen WHERE user_id = ? AND title = ? AND season = ? AND episode = ?", *at)


def mark(me: dict, title_id: str, season: int, episode: int | None, seen: bool, force: bool = False) -> None:
    lang = me["settings"]["lang"]
    data = tmdb.title(title_id, lang, 30 * tmdb.DAY)
    if data["kind"] != "tv":
        raise ValueError("An episode needs a show, a season and a number")
    if seen:
        numbers = [e["n"] for e in tmdb.season(title_id, season, lang)]
        if episode is None:
            numbers = [n for n in numbers if season == 0 or (season, n) <= reached(data)]
        elif episode in numbers:
            numbers = [episode]
        else:
            raise ValueError("Unknown episode")
        with app.db.tx():
            for n in numbers:
                app.db.run("INSERT OR IGNORE INTO seen VALUES (?, ?, ?, ?)", me["id"], title_id, season, n)
        return
    where = "user_id = ? AND title = ? AND season = ?" + (
        " AND episode IS NOT NULL" if episode is None else " AND episode = ?"
    )
    at = (me["id"], title_id, season) + (() if episode is None else (episode,))
    with app.db.tx():
        lost = sum(_touched(r) for r in app.db.all(f"SELECT * FROM entries WHERE {where}", *at))
        if lost and not force:
            raise Loses(lost)
        app.db.run(f"DELETE FROM entries WHERE {where}", *at)
        app.db.run(f"DELETE FROM seen WHERE {where}", *at)


def suggestions(me: dict, field: str) -> list[str]:
    rows = app.db.all(
        "SELECT json_extract(fields, '$.' || ?) AS v FROM entries WHERE user_id = ? AND v IS NOT NULL GROUP BY v ORDER BY COUNT(*) DESC, MAX(id) DESC LIMIT 12",
        field, me["id"],
    )  # fmt: skip
    return [r["v"] for r in rows]
