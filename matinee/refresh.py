"""Keeps titles fresh in the background, so lists never wait for TMDB."""

import logging
import threading
import time

from matinee import app
from matinee.net import ServiceError
from matinee.plugins.services import tmdb

log = logging.getLogger(__name__)


def once() -> None:
    langs = {r[0] or "en" for r in app.db.all("SELECT DISTINCT json_extract(settings, '$.lang') FROM users")}
    # shows someone follows and everything on a list change; films already seen hardly do
    daily = {r[0] for r in app.db.all("SELECT title FROM watchlist UNION SELECT title FROM seen")}
    rest = {r[0] for r in app.db.all("SELECT title FROM entries")} - daily
    for title_id, age in [(t, tmdb.DAY) for t in sorted(daily)] + [(t, 90 * tmdb.DAY) for t in sorted(rest)]:
        for lang in langs:
            try:
                data = tmdb.title(title_id, lang, age)
                if title_id in daily and data["kind"] == "tv" and data["seasons"]:
                    tmdb.season(title_id, data["seasons"][-1]["n"], lang, tmdb.DAY)
            except (ServiceError, LookupError) as e:
                log.warning("refreshing %s: %s", title_id, e)


def start() -> None:
    def loop() -> None:
        while True:
            try:
                once()
            except Exception:
                log.exception("refresh failed")
            time.sleep(1800)

    threading.Thread(target=loop, daemon=True).start()
