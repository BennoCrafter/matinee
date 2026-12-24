"""Films and shows in the household's own Jellyfin library."""

import urllib.parse

from matinee import app
from matinee.net import ServiceError, request
from matinee.plugins.core import Option, register
from matinee.plugins.sources.base import Source, offer


@register
class Jellyfin(Source):
    name = "jellyfin"
    label = "Jellyfin"
    description = "What is already in your own library."
    options = (
        Option("url", "Address", "As the matinee server reaches it, like http://host.docker.internal:8096.", env="JELLYFIN_URL", required=True),
        Option("public_url", "Address for links", "As your phone and browser reach it. Empty: the same address.", env="JELLYFIN_PUBLIC_URL"),
        Option("key", "API key", "Jellyfin: Dashboard, API Keys.", env="JELLYFIN_KEY", secret=True, required=True),
    )  # fmt: skip

    def _ask(self, path: str) -> dict:
        headers = {"Authorization": f'MediaBrowser Token="{self.opt("key")}"'}
        try:
            return request(f"{self.opt('url').rstrip('/')}/{path}", headers=headers, timeout=6)
        except LookupError:
            raise ServiceError("This address doesn't answer like Jellyfin") from None

    def _library(self) -> dict[str, str]:
        """{title id: Jellyfin's item id}"""
        query = "Items?Recursive=true&IncludeItemTypes=Movie,Series&Fields=ProviderIds&EnableImages=false"
        out = {}
        for item in self._ask(query)["Items"]:
            ids = {k.lower(): v for k, v in (item.get("ProviderIds") or {}).items()}
            if "tmdb" in ids:
                out[f"{'tv' if item['Type'] == 'Series' else 'movie'}-{ids['tmdb']}"] = item["Id"]
        return out

    def accounts(self) -> list[dict]:
        return [{"id": u["Id"], "name": u["Name"]} for u in self._ask("Users")]

    def finished(self, account: str) -> list[dict]:
        """The last films and episodes an account played to the end, newest first: {title, season, episode, at}"""
        query = urllib.parse.urlencode({
            "userId": account, "recursive": "true", "includeItemTypes": "Movie,Episode", "isPlayed": "true",
            "sortBy": "DatePlayed", "sortOrder": "Descending", "limit": 100, "fields": "ProviderIds",
        })  # fmt: skip
        items = self._ask(f"Items?{query}")["Items"]
        shows = (
            {v: k for k, v in self._library().items()} if any(i["Type"] == "Episode" for i in items) else {}
        )
        out = []
        for i in items:
            at = i.get("UserData", {}).get("LastPlayedDate")
            if i["Type"] == "Episode":
                title, season, first = (
                    shows.get(i.get("SeriesId")),
                    i.get("ParentIndexNumber"),
                    i.get("IndexNumber"),
                )
                if not (at and title) or season is None or first is None:
                    continue
                for n in range(
                    first, (i.get("IndexNumberEnd") or first) + 1
                ):  # one file can hold two episodes
                    out.append({"title": title, "season": season, "episode": n, "at": at})
            elif at and (
                number := {k.lower(): v for k, v in (i.get("ProviderIds") or {}).items()}.get("tmdb")
            ):
                out.append({"title": f"movie-{number}", "season": None, "episode": None, "at": at})
        return out

    def test(self) -> str:
        if not self.ready():
            raise ValueError("Jellyfin needs an address and an API key")
        return f"Jellyfin answered: {len(self._library())} films and shows"

    def find(self, data: dict, settings: dict, deep: bool) -> list[dict]:
        item = app.cache.get("jellyfin", 600, self._library).get(data["id"])
        base = (self.opt("public_url") or self.opt("url")).rstrip("/")
        return (
            [offer(self.name, self.label, "library", True, f"{base}/web/#/details?id={item}")] if item else []
        )
