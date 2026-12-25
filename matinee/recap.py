"""A year in someone's diary: how much on which day, and what it all adds up to."""

import json
from collections import Counter
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from matinee import app
from matinee.library import View
from matinee.net import ServiceError
from matinee.plugins.services import tmdb

MUSIC = Path(__file__).parent / "music" / "projector-screen.m4a"
KINDS = {".m4a": "audio/mp4", ".mp3": "audio/mpeg"}
QUOTE = range(15, 221)  # letters that fill a screen without crowding it


def _rows(owner: int, year: str) -> list[Any]:
    return app.db.all("SELECT * FROM entries WHERE user_id = ? AND date >= ? AND date <= ? ORDER BY date, id", owner, f"{year}-01-01", f"{year}-12-31")  # fmt: skip


def overview(owner: int, year: str) -> dict:
    days = Counter(r["date"] for r in _rows(owner, year))
    years = app.db.all("SELECT DISTINCT substr(date, 1, 4) AS y FROM entries WHERE user_id = ? AND date IS NOT NULL ORDER BY y DESC", owner)  # fmt: skip
    return {"year": int(year), "days": days, "years": [int(r["y"]) for r in years]}


def music() -> list[Path]:
    """What someone put into the recap folder in the data folder, else the track that comes along."""
    own = sorted(f for f in (app.data / "recap").glob("[!.]*") if f.suffix.lower() in KINDS and f.is_file())
    return own or [MUSIC]


def track(n: int) -> tuple[bytes, str]:
    tracks = music()
    if n >= len(tracks):
        raise LookupError("Not found")
    return tracks[n].read_bytes(), KINDS[tracks[n].suffix.lower()]


def recap(me: dict, year: str) -> dict:
    rows = _rows(me["id"], year)
    if not rows:
        raise LookupError("Your diary has nothing for this year")
    view = View(me)
    titles = {t: _known(t, view.lang) for t in dict.fromkeys(r["title"] for r in rows)}
    if not any(titles.values()):
        tmdb.known(rows[0]["title"], view.lang)  # says why
    card = lambda title_id: view.card(titles[title_id])  # noqa: E731
    rows = [r for r in rows if titles[r["title"]]]

    # An entry for a whole season or show may be nothing but a rating, so only films and episodes count as watching.
    watched = [r for r in rows if r["episode"] is not None or r["title"].startswith("movie-")]
    minutes = _Minutes(titles, view.lang)
    films = {r["title"] for r in rows if r["title"].startswith("movie-")}
    episodes = [r for r in watched if r["episode"] is not None]
    months = [0] * 12
    for r in watched:
        months[int(r["date"][5:7]) - 1] += 1

    return {
        "year": int(year),
        "so_far": int(year) >= date.today().year,
        "films": len(films),
        "shows": len({r["title"] for r in rows}) - len(films),
        "episodes": len(episodes),
        "minutes": sum(map(minutes, watched)),
        "months": months,
        "top": [{"title": card(t), "rating": n} for t, n in _top(rows)],
        "genres": [{"name": n, "count": c} for n, c in _genres(rows, titles).most_common(5)],
        "moods": [{"emoji": e, "count": c} for e, c in _moods(rows).most_common(5)],
        "change": _change(rows, titles),
        "busiest": _busiest(watched, card),
        "streak": _streak(sorted({r["date"] for r in watched})),
        "show": _show(episodes, minutes, card),
        "longest": max(
            ({"title": card(t), "minutes": titles[t]["runtime"]} for t in films if titles[t]["runtime"]),
            key=lambda x: (x["minutes"], x["title"]["id"]),
            default=None,
        ),
        "first": {"title": card(rows[0]["title"]), "date": rows[0]["date"]},
        "last": {"title": card(rows[-1]["title"]), "date": rows[-1]["date"]},
        "people": _people(titles),
        "quote": _quote(rows, card),
    }


def _known(title_id: str, lang: str) -> dict | None:
    try:
        return tmdb.known(title_id, lang)
    except (ServiceError, LookupError):
        return None  # one title that can't be loaded must not cost the whole recap


class _Minutes:
    """How long a film or an episode runs, 0 when nobody knows."""

    def __init__(self, titles: dict, lang: str) -> None:
        self.titles, self.lang = titles, lang
        self.seasons: dict[tuple[str, int], dict[int, int | None]] = {}

    def __call__(self, r: Any) -> int:
        usual = self.titles[r["title"]]["runtime"] or 0
        if r["episode"] is None:
            return usual
        at = (r["title"], r["season"])
        if at not in self.seasons:
            found = (app.cache.peek(f"season:{lang}:{at[0]}:{at[1]}") for lang in (self.lang, *tmdb.LANGS))
            self.seasons[at] = {e["n"]: e.get("runtime") for e in next(filter(None, found), [])}
        return self.seasons[at].get(r["episode"]) or usual


def _top(rows: list[Any]) -> list[tuple[str, int]]:
    """The newest rating of each film and show; what was rated later comes first among equals."""
    rated: dict[str, int] = {}
    for r in rows:
        if r["rating"] and r["episode"] is None:
            rated.pop(r["title"], None)
            rated[r["title"]] = r["rating"]
    return sorted(reversed(rated.items()), key=lambda x: -x[1])[:5]


def _genres(rows: list[Any], titles: dict) -> Counter:
    return Counter(g for t in dict.fromkeys(r["title"] for r in rows) for g in titles[t]["genres"])


def _moods(rows: list[Any]) -> Counter:
    return Counter(m for r in rows for m in json.loads(r["moods"]))


def _change(rows: list[Any], titles: dict) -> dict:
    """The favourite genre and mood of the first and of the second half of what was logged, where they differ."""
    halves = rows[: len(rows) // 2], rows[len(rows) // 2 :]
    out = {}
    for name, counters in {
        "genre": [_genres(h, titles) for h in halves],
        "mood": [_moods(h) for h in halves],
    }.items():
        best = [c.most_common(1)[0][0] if c else None for c in counters]
        out[name] = best if all(best) and best[0] != best[1] else None
    return out


def _busiest(watched: list[Any], card: Any) -> dict | None:
    days = Counter(r["date"] for r in watched)
    if not days or max(days.values()) < 2:
        return None
    day, count = days.most_common(1)[0]
    seen = dict.fromkeys(r["title"] for r in watched if r["date"] == day)
    return {"date": day, "count": count, "titles": [card(t) for t in list(seen)[:3]]}


def _streak(days: list[str]) -> dict | None:
    best, start = (0, "", ""), 0
    dates = [date.fromisoformat(d) for d in days]
    for i, day in enumerate(dates):
        if i and day - dates[i - 1] != timedelta(days=1):
            start = i
        best = max(best, (i - start + 1, days[start], days[i]), key=lambda x: x[0])
    return {"days": best[0], "from": best[1], "to": best[2]} if best[0] > 1 else None


def _show(episodes: list[Any], minutes: _Minutes, card: Any) -> dict | None:
    if not episodes:
        return None
    title, count = Counter(r["title"] for r in episodes).most_common(1)[0]
    return {
        "title": card(title),
        "episodes": count,
        "minutes": sum(minutes(r) for r in episodes if r["title"] == title),
    }


def _people(titles: dict) -> list[dict]:
    seen: dict[str, dict] = {}
    for data in filter(None, titles.values()):
        for p in {p["name"]: p for p in data.get("cast", [])}.values():
            person = seen.setdefault(p["name"], {"name": p["name"], "photo": None, "titles": []})
            person["photo"] = person["photo"] or p["photo"]
            person["titles"].append(data["title"])
    often = [p for p in seen.values() if len(p["titles"]) > 1]
    return sorted(often, key=lambda p: -len(p["titles"]))[:5]


def _quote(rows: list[Any], card: Any) -> dict | None:
    """The note on what they liked most."""
    notes = [r for r in rows if len(r["note"]) in QUOTE]
    if not notes:
        return None
    best = max(notes, key=lambda r: (r["rating"] or 0, len(r["note"])))
    return {"text": best["note"], "title": card(best["title"]), "date": best["date"]}
