"""What a language model can do with matinee: Claude over MCP, and the chat. Nothing here deletes."""

import json
import logging
from collections.abc import Callable
from typing import Any

from matinee import diary, finder, home, library, lists, plugins
from matinee.net import ServiceError
from matinee.plugins.services import tmdb

log = logging.getLogger(__name__)
TOOLS: dict[str, tuple[dict, Callable[..., Any]]] = {}

ID = {"type": "string", "description": "Title id from search_titles, like movie-603 or tv-95396"}
NUMBER, TEXT, FLAG = {"type": "integer"}, {"type": "string"}, {"type": "boolean"}
DAY = {"type": "string", "description": "YYYY-MM-DD"}
RATING = {
    "type": "integer",
    "minimum": 1,
    "maximum": 10,
    "description": "1 to 10; four and a half stars are 9",
}


def tool(description: str, required: tuple[str, ...] = (), read_only: bool = True, /, **properties: dict):
    def add(f: Callable[..., Any]):
        schema = {"type": "object", "properties": properties, "required": list(required), "additionalProperties": False}  # fmt: skip
        hints = {"readOnlyHint": read_only, "destructiveHint": False}
        TOOLS[f.__name__] = ({"name": f.__name__, "description": description, "inputSchema": schema, "annotations": hints}, f)  # fmt: skip
        return f

    return add


def _brief(card: dict) -> dict:
    out = {k: card[k] for k in ("id", "title", "year", "runtime", "genres", "seen")}
    return out | {
        "watch": card["watch"] and card["watch"]["label"],
        "on_watchlist": card["listed"],
    }


def _entry(e: dict) -> dict:
    return {k: v for k, v in e.items() if v not in (None, "", [], {})} | {"title": e["title"]["title"], "title_id": e["title"]["id"]}  # fmt: skip


@tool("Find films and shows by name.", ("query",), query=TEXT)
def search_titles(me: dict, query: str) -> Any:
    view = library.View(me)
    return [_brief(view.card(d)) for d in tmdb.search(query, view.lang)[:8]] if query.strip() else []


KIND = {"type": "string", "enum": ["movie", "tv"]}
WORDS = {"type": "array", "items": TEXT}
MINUTES = {"type": "integer", "description": "Longest running time in minutes"}


@tool(
    "Find films and shows for any wish: a mood, theme, genre, or something like another title. Fill in as much as you can, the results of all parts are combined. Always give `ideas`.",
    ("ideas",),
    ideas={"type": "array", "items": TEXT, "description": "6 to 10 titles you know that fit the wish best. They are checked, so be bold"},
    description={"type": "string", "description": "One sentence about plot, theme and feeling, like \"a grieving father slowly finds hope, sad and moving\""},
    keywords={"type": "array", "items": TEXT, "description": "1 to 4 short ENGLISH keywords as used on TMDB: christmas, time travel, tearjerker, plot twist, feel good, heist"},
    genres={"type": "array", "items": TEXT, "description": "English genre names like Comedy, only when asked for"},
    like={"type": "string", "description": "A title they want something similar to"},
    kind=KIND, from_year=NUMBER, to_year=NUMBER, max_minutes=MINUTES, include_seen=FLAG,
    only_available={"type": "boolean", "description": "Only what the person can watch right now with their services"},
)  # fmt: skip
def find_titles(me: dict, **wish) -> Any:
    out = []
    for card, data in finder.find(library.View(me), **wish):
        more = {"score": round(data.get("score") or 0, 1), "keywords": data.get("keywords", [])[:6]}
        out.append(_brief(card) | more | {"plot": data["overview"][:140]})
    return out


@tool("Everything about one title: plot, where to watch it, progress and the person's own entries.", ("title",), title=ID)  # fmt: skip
def get_title(me: dict, title: str) -> Any:
    t = library.detail(me, title)
    keep = ("overview", "rating", "seasons", "next")
    offers = [{"at": o["label"], "type": o["type"], "available_to_me": o["mine"], "url": o["url"]} for o in t["offers"]]  # fmt: skip
    cast = [c["name"] for c in t["cast"][:6]]
    return _brief(t) | {k: t[k] for k in keep} | {"cast": cast, "offers": offers, "entries": [_entry(e) for e in t["entries"]]}  # fmt: skip


@tool("The next unseen episodes of shows in progress, and suggestions for tonight with the reason.")
def whats_next(me: dict) -> Any:
    h = home.home(me)
    return {
        "next": [
            {k: v for k, v in n.items() if k != "left"}
            | {"title": _brief(n["title"]), "unseen_episodes": n["left"]}
            for n in h["next"]
        ],  # fmt: skip
        "tonight": [t | {"title": _brief(t["title"])} for t in h["tonight"]],
    }


@tool(
    "The diary, newest first: what was watched when, with ratings (1 to 10), moods and notes. Pass `next` back as `before` for older entries, or a month.",
    before=TEXT, month={"type": "string", "description": "YYYY-MM"}, limit=NUMBER,
)  # fmt: skip
def read_diary(me: dict, before: str = "", month: str = "", limit: int = 50) -> Any:
    page = diary.page(me, me["id"], before, limit, month)
    return {"entries": [_entry(e) for e in page["entries"]], "next": page["next"]}


def _titles(rows: list[dict]) -> list[dict]:
    return [r | {"title": _brief(r["title"])} for r in rows]


@tool("The person's watchlist, and the named lists they share with others.")
def read_watchlist(me: dict) -> Any:
    named = [lists.read(me, x["id"]) for x in lists.visible(me) if x["member"]]
    return {
        "watchlist": _titles(home.watchlist(me)),
        "lists": [
            {"id": x["id"], "name": x["name"], "members": [p["name"] for p in x["people"]], "titles": _titles(x["titles"])}
            for x in named
        ],
    }  # fmt: skip


@tool("The moods and extra fields this person uses in diary entries.")
def entry_options(me: dict) -> Any:
    fields = [{"key": f.name, "label": f.label} for f in plugins.active("field")]
    return {"moods": me["settings"]["moods"], "fields": fields}


DETAILS = {
    "rating": RATING, "note": TEXT, "moods": {"type": "array", "items": TEXT, "description": "Emojis from entry_options"},
    "tags": {"type": "array", "items": TEXT}, "fields": {"type": "object", "additionalProperties": TEXT, "description": "By key from entry_options"},
}  # fmt: skip


@tool(
    "Log a film, an episode, a whole season (no episode) or a whole show (neither) as watched. If they just say they watched a show, ask which episode, season or all of it. `missed` in the answer counts episodes that belong to it or come before it and aren't marked as seen: ask before calling mark_seen for them.",
    ("title",), False, title=ID, season=NUMBER, episode=NUMBER, date=DAY, **DETAILS,
)  # fmt: skip
def log_watched(me: dict, title: str, season=None, episode=None, date=None, **details) -> Any:
    done = diary.add(me, title, season, episode, date, source="claude")
    try:
        entry = diary.edit(me, done["entry"]["id"], details) if details else done["entry"]
    except ValueError:
        diary.delete(me, done["entry"]["id"])  # or a second try would log it twice
        raise
    return {"entry": _entry(entry), "missed": done["missed"]}


@tool("Change an entry's rating, moods, note, tags, fields or date. Lists and notes replace the old ones.", ("entry",), False, entry=NUMBER, date=DAY, **DETAILS)  # fmt: skip
def edit_entry(me: dict, entry: int, **changes) -> Any:
    return _entry(diary.edit(me, entry, changes))


@tool("Mark a whole season, or one episode, as seen without diary entries.", ("title", "season"), False, title=ID, season=NUMBER, episode=NUMBER)  # fmt: skip
def mark_seen(me: dict, title: str, season: int, episode: int | None = None) -> Any:
    diary.mark(me, title, season, episode, True)
    return {"next": library.detail(me, title)["next"]}


@tool(
    "Rate a whole show, or one season: changes the rating of its newest diary entry, or adds an entry from today.",
    ("title", "rating"),
    False,
    title=ID,
    rating=RATING,
    season=NUMBER,
)
def rate_show(me: dict, title: str, rating: int, season: int | None = None) -> Any:
    return _entry(diary.rate(me, title, rating, season))


@tool("Put a title on the watchlist, or with `list` on one of the named lists from read_watchlist.", ("title",), False, title=ID, list=NUMBER)  # fmt: skip
def add_to_watchlist(me: dict, title: str, list: int | None = None) -> Any:
    if list is None:
        home.put_on_list(me, title, True)
    else:
        lists.put(me, list, title, True)
    return {"ok": True}


KINDS = {"string": str, "integer": int, "boolean": bool, "array": list, "object": dict}


def call(me: dict, name: str, given: dict | None) -> tuple[str, bool]:
    """(answer as JSON or what went wrong, whether it failed)"""
    description, f = TOOLS[name]
    schema, given = description["inputSchema"], given or {}
    try:
        for key, value in given.items():
            if key not in schema["properties"]:
                raise ValueError(f"Unknown argument {key}")
            if type(value) is not KINDS[schema["properties"][key]["type"]]:
                raise ValueError(f"{key} has the wrong type")
        if missing := [k for k in schema["required"] if k not in given]:
            raise ValueError(f"Missing: {', '.join(missing)}")
        return json.dumps(f(me, **given), ensure_ascii=False), False
    except (ValueError, LookupError, ServiceError) as e:
        return str(e), True
    except Exception:
        log.exception("tool %s", name)
        return "Something went wrong", True
