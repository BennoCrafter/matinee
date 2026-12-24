"""JustWatch's own web API: unofficial and free, and the only one with links to the title at each service.
It may stop working any day; streaming.py then falls back to TMDB's data, which has no links."""

import re

from matinee import app
from matinee.net import ServiceError, request
from matinee.plugins.core import Plugin, register
from matinee.plugins.services import tmdb

QUERY = """query Find($filter: TitleFilter!, $country: Country!, $language: Language!) {
  popularTitles(country: $country, filter: $filter, first: 8) { edges { node {
    objectType content(country: $country, language: $language) { externalIds { tmdbId } }
    offers(country: $country, platform: WEB) { monetizationType standardWebURL package { packageId clearName } }
  } } }
}"""
TYPES = {"FLATRATE": "stream", "FREE": "free", "ADS": "free", "RENT": "rent", "BUY": "buy"}


@register
class JustWatch(Plugin):
    kind = "service"
    name = "justwatch"
    label = "JustWatch links"
    description = (
        "Opens a title directly at Netflix and others. Unofficial: without it matinee still knows where a "
        "title runs, but can't link to it."
    )

    def test(self) -> str:
        found = _ask("The Matrix", "movie-603")
        return f"JustWatch answered with {len(found)} offers"


def _ask(title: str, title_id: str) -> list[dict]:
    kind, _, number = title_id.partition("-")
    country = tmdb.region()
    variables = {"filter": {"searchQuery": title}, "country": country, "language": country.lower() if country == "DE" else "en"}  # fmt: skip
    answer = request(
        "https://apis.justwatch.com/graphql", {"query": QUERY, "variables": variables}, timeout=8
    )
    try:
        nodes = [e["node"] for e in answer["data"]["popularTitles"]["edges"]]
        wanted = "SHOW" if kind == "tv" else "MOVIE"
        node = next((n for n in nodes if n["objectType"] == wanted and n["content"]["externalIds"]["tmdbId"] == number), None)  # fmt: skip
        return [
            {"id": o["package"]["packageId"], "name": o["package"]["clearName"], "type": TYPES[o["monetizationType"]], "url": o["standardWebURL"]}
            for o in (node["offers"] if node else [])
            if o["monetizationType"] in TYPES and re.match(r"https?://", o["standardWebURL"] or "")
        ]  # fmt: skip
    except (KeyError, TypeError):
        raise ServiceError("JustWatch changed its answers") from None


def offers(data: dict) -> list[dict]:
    """[{id, name, type, url}], [] when JustWatch doesn't know the title."""
    key = f"justwatch:{tmdb.region()}:{data['id']}"
    return app.cache.get(key, tmdb.DAY, lambda: _ask(data["title"], data["id"]))
