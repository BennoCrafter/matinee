"""Films and shows in the household's own Jellyfin library."""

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
