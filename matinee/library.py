"""What one person sees of a title: watched or not, on a list, where to watch, which episode is next."""

import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import date

from matinee import app, plugins
from matinee.net import ServiceError
from matinee.plugins.services import tmdb

log = logging.getLogger(__name__)
WEEK = 7 * tmdb.DAY


def reached(data: dict) -> tuple[int, int]:
    """Season and number of the newest aired episode; (0, 0) when none aired."""
    coming = data.get("coming")
    if coming and coming[2] <= date.today().isoformat():  # aired since the title was fetched
        return coming[0], coming[1]
    return tuple(data["last"]) if data.get("last") else (0, 0)


def aired(data: dict, season: dict) -> int:
    s, e = reached(data)
    if season["n"] == s:
        return min(e, season["episodes"])
    return season["episodes"] if season["n"] < s else 0


class View:
    """Loads a person's marks once, then answers for any number of titles."""

    def __init__(self, me: dict) -> None:
        self.me, self.settings, self.lang = me, me["settings"], me["settings"]["lang"]
        lists = app.db.all("SELECT owner, title FROM watchlist WHERE owner IN (0, ?)", me["id"])
        self.shared = {r["title"] for r in lists if r["owner"] == 0}
        self.listed = {r["title"] for r in lists if r["owner"] != 0}
        whole = app.db.all(
            "SELECT DISTINCT title FROM entries WHERE user_id = ? AND season IS NULL", me["id"]
        )
        self.logged = {r["title"] for r in whole}
        self.episodes: dict[str, set[tuple[int, int]]] = {}
        for r in app.db.all("SELECT title, season, episode FROM seen WHERE user_id = ?", me["id"]):
            self.episodes.setdefault(r["title"], set()).add((r["season"], r["episode"]))

    def count(self, title_id: str, season: int) -> int:
        return sum(s == season for s, _ in self.episodes.get(title_id, ()))

    def left(self, data: dict) -> int:
        """Aired episodes not seen yet, specials aside."""
        return sum(
            max(0, aired(data, s) - self.count(data["id"], s["n"])) for s in data.get("seasons", []) if s["n"]
        )

    def seen(self, data: dict) -> bool:
        if data["id"] in self.logged:
            return True
        return bool(self.episodes.get(data["id"])) and "seasons" in data and self.left(data) == 0

    def offers(self, data: dict, deep: bool = False) -> list[dict]:
        found = []
        for w in self.settings["watch"]:
            source = plugins.get("source", w["source"])
            if not (w["on"] and source.enabled() and source.ready()):
                continue
            try:
                found += source.find(data, self.settings, deep)
            except ServiceError as e:  # one broken service must not hide the title
                log.warning("%s: %s", w["source"], e)
        best = next((o for o in found if _good(o)), None)
        return sorted(found, key=lambda o: (o is not best, not o["mine"]))

    def card(self, data: dict, offers: list[dict] | None = None) -> dict:
        offers = self.offers(data) if offers is None else offers
        return {k: data[k] for k in ("id", "kind", "title", "year", "poster", "runtime", "genres")} | {
            "watch": next((o for o in offers if _good(o)), None),
            "listed": data["id"] in self.listed,
            "shared": data["id"] in self.shared,
            "seen": self.seen(data),
        }

    def next(self, data: dict) -> dict | None:
        """The episode after the furthest one seen, else the first gap."""
        seen = self.episodes.get(data["id"], set())
        gaps = self.unseen(data)
        furthest = max((x for x in seen if x[0]), default=(0, 0))
        found = next((g for g in gaps if g[:2] > furthest), gaps[0] if gaps else None)
        return {"season": found[0], "episode": found[1], "title": found[2]} if found else None

    def unseen(self, data: dict, before: tuple[int, int] | None = None) -> list[tuple[int, int, str]]:
        """Aired episodes not seen yet, optionally only those before one; specials aside."""
        seen, out, newest = self.episodes.get(data["id"], set()), [], reached(data)
        for s in data.get("seasons", []):
            if (
                s["n"] == 0
                or (before and s["n"] > before[0])
                or self.count(data["id"], s["n"]) >= aired(data, s)
            ):
                continue
            for e in tmdb.season(data["id"], s["n"], self.lang, WEEK):
                at = (s["n"], e["n"])
                if at not in seen and at <= newest and (not before or at < before):
                    out.append((*at, e["title"]))
        return out


def complete(found: list[dict], lang: str) -> list[dict]:
    """Search results as full titles, loaded side by side; one TMDB can't load stays as it is."""

    def load(data: dict) -> dict:
        try:
            return tmdb.title(data["id"], lang, WEEK)
        except (ServiceError, LookupError):
            return data

    with ThreadPoolExecutor(8) as pool:
        return list(pool.map(load, found))


def _good(offer: dict) -> bool:
    return offer["mine"] or offer["type"] == "search"


def detail(me: dict, title_id: str) -> dict:
    from matinee import diary

    view = View(me)
    data = tmdb.title(title_id, view.lang)
    offers = view.offers(data, deep=True)
    rated = {r["season"]: r["rating"] for r in app.db.all("SELECT season, rating FROM ratings WHERE user_id = ? AND title = ?", me["id"], title_id)}  # fmt: skip
    return (
        view.card(data, offers)
        | {k: data[k] for k in ("original", "tagline", "overview", "backdrop", "cast")}
        | {"trailer": data.get("trailer")}
        | {
            "rating": rated.get(-1),
            "seasons": [
                s
                | {"aired": aired(data, s), "seen": view.count(title_id, s["n"]), "rating": rated.get(s["n"])}
                for s in data["seasons"]
            ],
            "next": view.next(data),
            "offers": offers,
            "entries": diary.of_title(me, title_id, view),
        }
    )


def season(me: dict, title_id: str, number: int) -> list[dict]:
    view = View(me)
    data, seen = tmdb.title(title_id, view.lang), view.episodes.get(title_id, set())
    newest = reached(data)
    return [
        e | {"aired": number == 0 or (number, e["n"]) <= newest, "seen": (number, e["n"]) in seen}
        for e in tmdb.season(title_id, number, view.lang)
    ]


def rate(me: dict, title_id: str, rating: int | None, number: int | None) -> None:
    data = tmdb.known(title_id, me["settings"]["lang"])
    if data["kind"] != "tv":
        raise ValueError("A film is rated in its diary entry")
    if number is not None and all(s["n"] != number for s in data["seasons"]):
        raise ValueError("Unknown season")
    at = -1 if number is None else number
    if rating is None:
        app.db.run(
            "DELETE FROM ratings WHERE user_id = ? AND title = ? AND season = ?", me["id"], title_id, at
        )
    else:
        app.db.run("REPLACE INTO ratings VALUES (?, ?, ?, ?)", me["id"], title_id, at, rating)
