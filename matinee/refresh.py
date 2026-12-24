"""Keeps titles fresh in the background, so lists never wait for TMDB."""

import logging
import threading
import time
from collections.abc import Callable

from matinee import app, plugins
from matinee.net import ServiceError
from matinee.plugins.services import tmdb

log = logging.getLogger(__name__)


def once() -> None:
    langs = {r[0] or "en" for r in app.db.all("SELECT DISTINCT json_extract(settings, '$.lang') FROM users")}
    # shows someone follows and everything on a list change; films already seen hardly do
    daily = {
        r[0]
        for r in app.db.all(
            "SELECT title FROM watchlist UNION SELECT title FROM list_titles UNION SELECT title FROM seen"
        )
    }
    rest = {r[0] for r in app.db.all("SELECT title FROM entries")} - daily
    for title_id, age in [(t, tmdb.DAY) for t in sorted(daily)] + [(t, 90 * tmdb.DAY) for t in sorted(rest)]:
        for lang in langs:
            try:
                data = tmdb.title(title_id, lang, age)
                if title_id in daily and data["kind"] == "tv" and data["seasons"]:
                    tmdb.season(title_id, data["seasons"][-1]["n"], lang, tmdb.DAY)
            except (ServiceError, LookupError) as e:
                log.warning("refreshing %s: %s", title_id, e)


def repeat(job: Callable[[], None], seconds: int) -> None:
    """Runs a job in its own thread for as long as matinee runs."""

    def loop() -> None:
        while True:
            try:
                job()
            except Exception:
                log.exception("%s failed", job.__module__)
            due, before = time.monotonic() + seconds, plugins.changes()
            while (
                time.monotonic() < due and plugins.changes() == before
            ):  # new settings take effect right away
                time.sleep(3)

    threading.Thread(target=loop, daemon=True).start()
