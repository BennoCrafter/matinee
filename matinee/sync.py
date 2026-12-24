"""Logs what people finish in Jellyfin."""

import logging
from datetime import datetime

from matinee import app, diary, plugins
from matinee.net import ServiceError
from matinee.store import users

log = logging.getLogger(__name__)


def once() -> None:
    jellyfin = plugins.get("source", "jellyfin")
    if not (jellyfin.enabled() and jellyfin.ready()):
        return
    for person in users.listing():
        me = users.get(person["id"])
        if not me["settings"]["jellyfin"]:
            continue
        try:
            _person(me, jellyfin.finished(me["settings"]["jellyfin"]))
        except (ServiceError, LookupError) as e:
            log.warning("Jellyfin sync: %s", e)


def _person(me: dict, finished: list[dict]) -> None:
    row = app.db.one("SELECT value FROM state WHERE user_id = ? AND key = 'jellyfin'", me["id"])
    if not row:
        return
    since = datetime.fromisoformat(row["value"])
    for f in reversed(finished):  # oldest first, so the diary keeps the order
        at = datetime.fromisoformat(f["at"])
        if at <= since:
            continue
        day = at.astimezone().date().isoformat()
        there = "SELECT 1 FROM entries WHERE user_id = ? AND title = ? AND season IS ? AND episode IS ? AND date = ?"
        if not app.db.one(there, me["id"], f["title"], f["season"], f["episode"], day):
            try:
                diary.add(me, f["title"], f["season"], f["episode"], day, source="jellyfin")
            except (ValueError, LookupError) as e:  # an episode TMDB doesn't have must not block the rest
                log.warning("Jellyfin sync skipped %s: %s", f["title"], e)
        app.db.run("REPLACE INTO state VALUES (?, 'jellyfin', ?)", me["id"], at.isoformat())
