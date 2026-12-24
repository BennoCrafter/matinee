"""What a language model can do with matinee: Claude over MCP, and the chat. Nothing here deletes."""

import json
import logging
from collections.abc import Callable
from typing import Any

from matinee import catalog, diary, home, library, plugins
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
        "on_watchlist": card["listed"] or card["shared"],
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


def _suggest(me: dict, found: list[dict], max_minutes: int | None, include_seen: bool, only_available: bool) -> list:  # fmt: skip
    """Loads length and services, which search results lack, then filters. A model can't be trusted to."""
    view = library.View(me)
    out = []
    for data in library.complete(found[:40], view.lang):
        card = view.card(data)
        if (
            card["seen"]
            and not include_seen
            or (max_minutes and not 0 < (card["runtime"] or 0) <= max_minutes)
        ):
            continue
        if only_available and not (card["watch"] and card["watch"]["mine"]):
            continue
        out.append(_brief(card) | {"plot": data.get("overview", "")[:130]})
    return out[:10]


@tool(
    "Find films and shows by what they are about or feel like, in any language: \"a cosy film in the snow\", \"heist that goes wrong\". The best tool for a mood, a theme or a vague memory.",
    ("description",), description=TEXT, kind=KIND, max_minutes=MINUTES, include_seen=FLAG,
    only_available={"type": "boolean", "description": "Only what the person can watch right now with their services"},
)  # fmt: skip
def find_by_description(me: dict, description: str, kind: str = "", max_minutes: int | None = None, include_seen: bool = False, only_available: bool = False) -> Any:  # fmt: skip
    return _suggest(me, catalog.search(description, me["settings"]["lang"], kind), max_minutes, include_seen, only_available)  # fmt: skip


@tool(
    "Find popular films or shows by facts: theme keywords, genres, years, length. Use short ENGLISH keywords, like [\"christmas\"] or [\"time travel\"].",
    ("kind",), kind=KIND, keywords=WORDS, genres={"type": "array", "items": TEXT, "description": "English genre names, like Comedy"},
    from_year=NUMBER, to_year=NUMBER, max_minutes=MINUTES, include_seen=FLAG,
    only_available={"type": "boolean", "description": "Only what the person can watch right now with their services"},
)  # fmt: skip
def discover(me: dict, kind: str, keywords=(), genres=(), from_year=None, to_year=None, max_minutes=None, include_seen=False, only_available=False) -> Any:  # fmt: skip
    if kind not in ("movie", "tv"):
        raise ValueError("kind must be movie or tv")
    found = tmdb.discover(me["settings"]["lang"], kind, list(keywords)[:4], list(genres)[:3], from_year, to_year, max_minutes)  # fmt: skip
    return _suggest(me, found, max_minutes, include_seen, only_available)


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
        "next": [n | {"title": _brief(n["title"])} for n in h["next"]],
        "tonight": [t | {"title": _brief(t["title"])} for t in h["tonight"]],
    }


@tool(
    "The diary, newest first: what was watched when, with ratings (1 to 10), moods and notes. Pass `next` back as `before` for older entries, or a month.",
    before=TEXT, month={"type": "string", "description": "YYYY-MM"}, limit=NUMBER,
)  # fmt: skip
def read_diary(me: dict, before: str = "", month: str = "", limit: int = 50) -> Any:
    page = diary.page(me, me["id"], before, limit, month)
    return {"entries": [_entry(e) for e in page["entries"]], "next": page["next"]}


@tool("The person's own and the household's shared watchlist.")
def read_watchlist(me: dict) -> Any:
    return [w | {"title": _brief(w["title"])} for w in home.watchlist(me)]


@tool("The moods and extra fields this person uses in diary entries.")
def entry_options(me: dict) -> Any:
    fields = [{"key": f.name, "label": f.label} for f in plugins.active("field")]
    return {"moods": me["settings"]["moods"], "fields": fields}


DETAILS = {
    "rating": RATING, "note": TEXT, "moods": {"type": "array", "items": TEXT, "description": "Emojis from entry_options"},
    "tags": {"type": "array", "items": TEXT}, "fields": {"type": "object", "additionalProperties": TEXT, "description": "By key from entry_options"},
}  # fmt: skip


@tool(
    "Log a film or an episode as watched. Shows need season and episode. `missed` in the answer counts earlier episodes not marked as seen: ask before calling mark_seen for them.",
    ("title",), False, title=ID, season=NUMBER, episode=NUMBER, date=DAY, **DETAILS,
)  # fmt: skip
def log_watched(me: dict, title: str, season=None, episode=None, date=None, **details) -> Any:
    if title.startswith("tv-") and episode is None:
        raise ValueError("A show needs a season and an episode")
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


@tool("Rate a whole show, or one season.", ("title", "rating"), False, title=ID, rating=RATING, season=NUMBER)
def rate_show(me: dict, title: str, rating: int, season: int | None = None) -> Any:
    library.rate(me, title, diary.rating(rating), season)
    return {"ok": True}


@tool("Put a title on the watchlist; shared means the whole household's.", ("title",), False, title=ID, shared=FLAG)  # fmt: skip
def add_to_watchlist(me: dict, title: str, shared: bool = False) -> Any:
    home.put_on_list(me, title, True, shared is True)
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
