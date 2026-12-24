"""magpie (https://github.com/BennoCrafter/magpie): a link that searches for the title there."""

import urllib.parse

from matinee.net import request
from matinee.plugins.core import Option, register
from matinee.plugins.sources.base import Source, offer


@register
class Magpie(Source):
    name = "magpie"
    label = "magpie"
    description = "Search for the title in magpie when it runs nowhere else."
    options = (
        Option("url", "Address", "As your phone and browser reach it, like http://minibob:8014.", env="MAGPIE_URL", required=True),
    )  # fmt: skip

    def test(self) -> str:
        if not self.ready():
            raise ValueError("magpie needs an address")
        return f"magpie {request(self.opt('url').rstrip('/') + '/api/version')['version']} answered"

    def find(self, data: dict, settings: dict, deep: bool) -> list[dict]:
        words = data.get("find") or data["title"]
        if data["kind"] == "movie" and data["year"]:
            words += f" {data['year']}"
        url = f"{self.opt('url').rstrip('/')}/?{urllib.parse.urlencode({'q': words})}"
        return [offer(self.name, "Search in magpie", "search", False, url, "/source_magpie.png")]
