"""Finds titles for a wish. No single source is good at everything, so four are asked at once and their ranks added up:
search by meaning (plots and themes), TMDB's keywords and genres (facts), TMDB's recommendations ("like X"), and titles
the model remembers itself (moods, where plots say little), which only count once TMDB knows them."""

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor

from matinee import catalog
from matinee.library import View, complete
from matinee.net import ServiceError
from matinee.plugins.services import tmdb

LOADED = 36  # titles whose length and services are looked up
FOUND = 14


def _quality(d: dict) -> float:
    """0 to 1; few votes count as average"""
    votes = d.get("votes") or 0
    return min(1, max(0, ((votes * (d.get("score") or 0) + 300 * 6.3) / (votes + 300) - 5) / 3))


def _lookup(name: str, lang: str, kind: str) -> dict | None:
    found = [d for d in tmdb.search(name, lang) if not kind or d["kind"] == kind]
    return next((d for d in found if d.get("votes", 0) >= 20), None)


def _ideas(names: list[str], lang: str, kind: str) -> list[dict]:
    with ThreadPoolExecutor(6) as pool:
        return [d for d in pool.map(lambda n: _lookup(n, lang, kind), names) if d]


def _similar(name: str, lang: str, kind: str) -> list[dict]:
    source = _lookup(name, lang, "")
    if not source:
        return []
    return [d for d in tmdb.title(source["id"], lang)["similar"] if not kind or d["kind"] == kind]


def _facts(lang: str, kind: str, *facts) -> list[dict]:
    both = [tmdb.discover(lang, k, *facts) for k in ([kind] if kind else ["movie", "tv"])]
    return (
        [d for pair in zip(*both, strict=False) for d in pair]
        if len(both) == 2 and all(both)
        else sum(both, [])
    )


def find(view: View, description: str = "", ideas: list[str] = (), keywords: list[str] = (), genres: list[str] = (), like: str = "", kind: str = "", from_year: int | None = None, to_year: int | None = None, max_minutes: int | None = None, include_seen: bool = False, only_available: bool = False) -> list[tuple[dict, dict]]:  # fmt: skip
    """[(card, what TMDB says)], best first"""
    lang = view.lang
    jobs: list[tuple[float, Callable[[], list[dict]]]] = []
    if description.strip():
        jobs.append((1, lambda: catalog.search(description, lang, kind)))
    if ideas:
        jobs.append((1.3, lambda: _ideas(list(ideas)[:10], lang, kind)))
    if keywords or genres:
        jobs.append((1, lambda: _facts(lang, kind, list(keywords)[:5], list(genres)[:3], from_year, to_year, max_minutes)))  # fmt: skip
    if like.strip():
        jobs.append((1.3, lambda: _similar(like, lang, kind)))
    if not jobs:
        raise ValueError("Say what to look for")
    points: dict[str, float] = {}
    known: dict[str, dict] = {}
    errors = []
    with ThreadPoolExecutor(4) as pool:
        for weight, job in [(w, pool.submit(f)) for w, f in jobs]:
            try:
                found = job.result()
            except (ServiceError, LookupError, ValueError) as e:
                errors.append(e)  # the others may still find something
                continue
            for rank, d in enumerate(found):
                points[d["id"]] = points.get(d["id"], 0) + weight / (15 + rank)
                known[d["id"]] = known.get(d["id"], {}) | d
    if len(errors) == len(jobs):
        raise errors[0]
    source = like.strip().casefold()
    fits = [
        d
        for d in known.values()
        if (not from_year or (d["year"] or 0) >= from_year)
        and (not to_year or (d["year"] or 9999) <= to_year)
        and source not in (d["title"].casefold(), d["original"].casefold())
    ]
    fits.sort(key=lambda d: -points[d["id"]] * (0.5 + _quality(d)))
    out = []
    for data in complete(fits[:LOADED], lang):
        card = view.card(data)
        too_long = max_minutes and not 0 < (card["runtime"] or 0) <= max_minutes
        if too_long or (card["seen"] and not include_seen):
            continue
        if only_available and not (card["watch"] and card["watch"]["mine"]):
            continue
        out.append((card, known[data["id"]] | {"overview": data.get("overview") or ""}))
    return out[:FOUND]
