from matinee.plugins.core import Plugin


class Source(Plugin):
    """Somewhere a title can be watched or found."""

    kind = "source"

    def find(self, data: dict, settings: dict, deep: bool) -> list[dict]:
        """Offers (docs/api.md) for a title from tmdb.title(), best first. deep=False is asked for every poster in a
        list: answer from what is cached."""
        raise NotImplementedError


def offer(
    source: str, label: str, type: str, mine: bool, url: str | None = None, logo: str | None = None
) -> dict:
    return {"source": source, "label": label, "url": url, "logo": logo, "mine": mine, "type": type}
