"""TMDB: search, titles, seasons and which streaming services exist. Everything else reads titles from here."""

import re
import urllib.parse
from typing import Any

from matinee import app, plugins
from matinee.net import ServiceError, request
from matinee.plugins.core import Option, Plugin, register

DAY = 86400
LANGS = {"en": "en-US", "de": "de-DE"}
UNNAMED = re.compile(r"(Episode|Folge) \d+")  # what TMDB calls an episode nobody has named in a language yet


@register
class Tmdb(Plugin):
    kind = "service"
    name = "tmdb"
    label = "TMDB"
    description = "Titles, posters and episodes. matinee doesn't work without it."
    switchable = False
    options = (
        Option("key", "API key", "Free at themoviedb.org under Settings, API.", env="TMDB_KEY", secret=True, required=True),
        Option("region", "Country", "Two letters, like DE or US: decides which streaming services are shown.", "DE", env="REGION"),
    )  # fmt: skip

    def test(self) -> str:
        _ask("configuration", key=self.opt("key"))
        return "TMDB answered: the key works"


def region() -> str:
    code = plugins.get("service", "tmdb").opt("region").upper()
    return code if re.fullmatch("[A-Z]{2}", code) else "DE"


def _ask(path: str, key: str = "", **params: object) -> Any:
    if not (key := key or plugins.get("service", "tmdb").opt("key")):
        raise ServiceError("matinee needs a TMDB key: Settings, Plugins, TMDB")
    headers = {}
    if len(key) > 40:  # TMDB hands out two kinds: a short key for the URL and a long token for the header
        headers["Authorization"] = f"Bearer {key}"
    else:
        params["api_key"] = key
    return request(f"https://api.themoviedb.org/3/{path}?{urllib.parse.urlencode(params)}", headers=headers)


def _brief(r: dict, kind: str, genres: dict[str, str]) -> dict:
    date = r.get("release_date") or r.get("first_air_date") or ""
    return {
        "id": f"{kind}-{r['id']}",
        "kind": kind,
        "title": r.get("title") or r.get("name") or "",
        "year": int(date[:4]) if date[:4].isdigit() else None,
        "poster": r.get("poster_path"),
        "runtime": None,
        "genres": [genres[str(g)] for g in r.get("genre_ids", []) if str(g) in genres],
        "original": r.get("original_title") or r.get("original_name") or "",
        "overview": r.get("overview") or "",
        "score": r.get("vote_average") or 0,
        "votes": r.get("vote_count") or 0,
    }


def _genres(lang: str, only: str = "") -> dict[str, str]:
    def fetch() -> dict[str, str]:
        found = [
            g
            for k in ([only] if only else ["movie", "tv"])
            for g in _ask(f"genre/{k}/list", language=LANGS[lang])["genres"]
        ]
        return {str(g["id"]): g["name"] for g in found}

    return app.cache.get(f"genres:{lang}:{only}", 30 * DAY, fetch)


def search(query: str, lang: str, kind: str = "multi", year: int | None = None) -> list[dict]:
    params = {"query": query, "language": LANGS[lang], "include_adult": "false"}
    if year:
        params["first_air_date_year" if kind == "tv" else "year"] = year
    genres = _genres(lang)
    found = _ask(f"search/{kind}", **params)["results"]
    return [
        _brief(r, r.get("media_type", kind), genres)
        for r in found
        if r.get("media_type", kind) in ("movie", "tv")
    ]


def _named(names: list[str], known: dict[str, str]) -> list[str]:
    return [
        i for i, name in known.items() if any(n.casefold() in name.casefold() for n in names if n.strip())
    ]


def discover(lang: str, kind: str, keywords: list[str], genres: list[str], from_year: int | None = None, to_year: int | None = None, max_minutes: int | None = None) -> list[dict]:  # fmt: skip
    """Popular titles by facts. A keyword stands for every TMDB keyword that contains it."""
    params: dict[str, object] = {"language": LANGS[lang], "sort_by": "vote_count.desc", "vote_count.gte": 50, "include_adult": "false"}  # fmt: skip
    ids = []
    for word in keywords:
        hits = _ask("search/keyword", query=word)["results"]
        ids += [str(k["id"]) for k in hits if word.casefold() in k["name"].casefold()][:8]
    if keywords and not ids:
        return []
    if ids:
        params["with_keywords"] = "|".join(ids)
    if picked := _named(genres, _genres("en", kind)):
        params["with_genres"] = "|".join(picked)
    date = "first_air_date" if kind == "tv" else "primary_release_date"
    if from_year:
        params[f"{date}.gte"] = f"{from_year}-01-01"
    if to_year:
        params[f"{date}.lte"] = f"{to_year}-12-31"
    if max_minutes:
        params |= {"with_runtime.lte": max_minutes, "with_runtime.gte": 1}
    names = _genres(lang)
    return [
        _brief(x, kind, names)
        for page in (1, 2)
        for x in _ask(f"discover/{kind}", page=page, **params)["results"]
    ]


def keywords(title_id: str) -> list[str]:
    """What TMDB's users tagged it with, in English: themes, and often how it feels."""
    kind, _, number = title_id.partition("-")
    found = _ask(f"{kind}/{number}/keywords")
    return [k["name"] for k in found.get("keywords") or found.get("results") or []]


def popular(kind: str, page: int, lang: str) -> list[dict]:
    """The most voted titles, 20 a page."""
    params = {"language": LANGS[lang], "sort_by": "vote_count.desc", "include_adult": "false"}
    return [_brief(x, kind, _genres(lang)) for x in _ask(f"discover/{kind}", page=page, **params)["results"]]


def _trailer(videos: list[dict], lang: str) -> dict | None:
    """The best trailer on YouTube: in the person's language, then English; a teaser only if there is nothing better."""
    fits = [v for v in videos if v.get("site") == "YouTube" and v.get("type") in ("Trailer", "Teaser") and re.fullmatch(r"[\w-]{6,20}", v.get("key") or "")]  # fmt: skip
    if not fits:
        return None
    best = max(fits, key=lambda v: (v["type"] == "Trailer", v.get("iso_639_1") == lang, bool(v.get("official")), v.get("published_at") or ""))  # fmt: skip
    return {"youtube": best["key"], "name": best.get("name") or "", "lang": best.get("iso_639_1") or ""}


def _schedule(title_id: str, last: dict, coming: dict, lang: str) -> list[list]:
    """[season, number, air date] of the episodes after the last aired one. TMDB names only the next one itself, but
    several can come out on one day."""
    if not coming.get("air_date"):
        return []
    n, done = coming["season_number"], (last.get("season_number", 0), last.get("episode_number", 0))
    try:
        found = season(title_id, n, lang)
    except (ServiceError, LookupError):
        found = []
    dates = {coming["episode_number"]: coming["air_date"]} | {e["n"]: e["air"] for e in found if e["air"]}
    return [[n, e, day] for e, day in sorted(dates.items()) if (n, e) > done]


def _fetch_title(title_id: str, lang: str) -> dict:
    kind, _, number = title_id.partition("-")
    r = _ask(
        f"{kind}/{number}",
        language=LANGS[lang],
        append_to_response="credits,watch/providers,recommendations,videos",
        include_video_language=f"{lang},en,null",
    )
    genres = _genres(lang)
    show = kind == "tv"
    last, coming = r.get("last_episode_to_air") or {}, r.get("next_episode_to_air") or {}
    where = r.get("watch/providers", {}).get("results", {}).get(region(), {})
    english = r.get("original_language") == "en"
    if not r.get("overview") and lang != "en":
        r["overview"] = _ask(f"{kind}/{number}", language=LANGS["en"]).get("overview")
    return _brief(r, kind, genres) | {
        "genres": [g["name"] for g in r.get("genres", [])],
        "runtime": (r.get("episode_run_time") or [None])[0] if show else r.get("runtime") or None,
        "tagline": r.get("tagline") or "",
        "trailer": _trailer(r.get("videos", {}).get("results", []), lang),
        "overview": r.get("overview") or "",
        "backdrop": r.get("backdrop_path"),
        "cast": [
            {"name": c["name"], "role": c.get("character") or "", "photo": c.get("profile_path")}
            for c in r.get("credits", {}).get("cast", [])[:12]
        ],
        "seasons": [
            {"n": s["season_number"], "name": s["name"], "episodes": s["episode_count"]}
            for s in r.get("seasons", [])
            if s["episode_count"]
        ],
        "last": [last["season_number"], last["episode_number"]] if last else None,
        "coming": [coming["season_number"], coming["episode_number"], coming["air_date"]]
        if coming.get("air_date")
        else None,
        "schedule": _schedule(title_id, last, coming, lang) if show else [],
        "providers": {t: [p["provider_id"] for p in where.get(t, [])] for t in ("flatrate", "free", "ads", "rent", "buy")},
        "similar": [_brief(x, kind, genres) for x in r.get("recommendations", {}).get("results", [])[:12]],
        "find": (r.get("original_title") or r.get("original_name")) if english else r.get("title") or r.get("name"),
    }  # fmt: skip


def title(title_id: str, lang: str, max_age: float = DAY) -> dict:
    if not re.fullmatch(r"(movie|tv)-\d{1,9}", str(title_id)):
        raise ValueError("Unknown title")
    return app.cache.get(f"title:{lang}:{title_id}", max_age, lambda: _fetch_title(title_id, lang))


def known(title_id: str, lang: str) -> dict:
    """For lists: any age, and the other language rather than a wait. The refresher (refresh.py) catches up."""
    for code in (lang, *LANGS):
        if data := app.cache.peek(f"title:{code}:{title_id}"):
            return data
    return title(title_id, lang)


def season(title_id: str, number: int, lang: str, max_age: float = DAY) -> list[dict]:
    def fetch() -> list[dict]:
        tv = title_id.removeprefix("tv-")
        found = _ask(f"tv/{tv}/season/{number}", language=LANGS[lang])["episodes"]
        if lang != "en" and any(
            not e.get("overview") or UNNAMED.fullmatch(e.get("name") or "") for e in found
        ):
            english = {e["n"]: e for e in season(title_id, number, "en", max_age)}
            for e in found:
                other = english.get(e["episode_number"], {"title": "", "overview": ""})
                e["overview"] = e.get("overview") or other["overview"]
                if (
                    other["title"]
                    and not UNNAMED.fullmatch(other["title"])
                    and UNNAMED.fullmatch(e.get("name") or "")
                ):
                    e["name"] = other["title"]
        return [
            {
                "n": e["episode_number"],
                "title": e.get("name") or "",
                "overview": e.get("overview") or "",
                "air": e.get("air_date"),
                "runtime": e.get("runtime"),
                "still": e.get("still_path"),
            }
            for e in found
        ]

    return app.cache.get(f"season:{lang}:{title_id}:{number}", max_age, fetch)


def providers() -> dict[str, dict]:
    """Streaming services of the country by id, most used first."""
    code = region()

    def fetch() -> dict[str, dict]:
        out: dict[str, dict] = {}
        for kind in ("movie", "tv"):
            for p in _ask(f"watch/providers/{kind}", watch_region=code)["results"]:
                rank = p.get("display_priorities", {}).get(code, 999)
                out.setdefault(str(p["provider_id"]), {"id": p["provider_id"], "name": p["provider_name"], "logo": p["logo_path"], "rank": rank})  # fmt: skip
        return dict(sorted(out.items(), key=lambda kv: kv[1]["rank"]))

    return app.cache.get(f"providers:{code}", 7 * DAY, fetch)
