"""Streaming services: TMDB knows which ones have a title, JustWatch adds the links."""

import re

from matinee import plugins
from matinee.net import ServiceError
from matinee.plugins.core import register
from matinee.plugins.services import justwatch, tmdb
from matinee.plugins.sources.base import Source, offer

TYPES = {"flatrate": "stream", "free": "free", "ads": "free", "rent": "rent", "buy": "buy"}
ORDER = ("stream", "free", "rent", "buy")


def base_name(name: str) -> str:
    """The cheaper plans with ads are listed as services of their own; for us they are the same service."""
    return re.sub(r"( Standard| Basic)? with Ads$", "", name)


def services() -> list[dict]:
    """What a person can pick in Settings."""
    out: dict[str, dict] = {}
    for p in tmdb.providers().values():
        if p["name"] == base_name(p["name"]):
            out.setdefault(p["name"], {k: p[k] for k in ("id", "name", "logo")})
    return list(out.values())


@register
class Streaming(Source):
    name = "streaming"
    label = "Streaming services"
    description = "The services you ticked, then free ones, then renting and buying."

    def find(self, data: dict, settings: dict, deep: bool) -> list[dict]:
        known = tmdb.providers()
        found = [
            {"id": i, "name": known[str(i)]["name"], "type": TYPES[t], "url": None}
            for t in TYPES
            for i in data.get("providers", {}).get(t, [])
            if str(i) in known
        ]
        if deep and plugins.get("service", "justwatch").enabled():
            try:
                found = justwatch.offers(data) or found
            except ServiceError:
                pass  # TMDB's answer is still right, only without links
        mine = {base_name(known[str(i)]["name"]) for i in settings["services"] if str(i) in known}
        logos = {base_name(p["name"]): p["logo"] for p in reversed(known.values())}
        out: dict[tuple, dict] = {}
        for f in found:
            name = base_name(f["name"])
            yours = f["type"] == "free" or (f["type"] == "stream" and name in mine)
            out.setdefault(
                (name, f["type"]), offer(self.name, name, f["type"], yours, f["url"], logos.get(name))
            )
        return sorted(out.values(), key=lambda o: (not o["mine"], ORDER.index(o["type"])))
