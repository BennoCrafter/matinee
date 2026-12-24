"""Tells people about new episodes, new seasons and entries still without a rating. Each thing once."""

import logging
from datetime import date, datetime, timedelta

from matinee import app, plugins
from matinee.library import View
from matinee.net import ServiceError
from matinee.plugins.services import tmdb
from matinee.store import users

log = logging.getLogger(__name__)
TEXT = {
    "en": {
        "episode": "New today: {title}, season {s} episode {e}",
        "season": "{title} returns on {day} with season {s}",
        "rating": "How was {title}? Your rating is still missing",
    },
    "de": {
        "episode": "Heute neu: {title}, Staffel {s} Folge {e}",
        "season": "{title} geht am {day} mit Staffel {s} weiter",
        "rating": "Wie war {title}? Deine Bewertung fehlt noch",
    },
}


def due(me: dict, now: datetime) -> list[tuple[str, str]]:
    """(key, text) of everything worth telling right now, sent before or not."""
    view, on, text = View(me), me["settings"]["notify"], TEXT[me["settings"]["lang"]]
    out = []
    for title_id in view.episodes:
        data = tmdb.known(title_id, view.lang)
        if not (coming := data.get("coming")):
            continue
        s, e, day = coming
        if on["episode"] and day == now.date().isoformat():
            out.append((f"episode:{title_id}:{s}:{e}", text["episode"].format(title=data["title"], s=s, e=e)))
        elif on["season"] and e == 1 and day > now.date().isoformat():
            shown = f"{date.fromisoformat(day):%d.%m.%Y}" if view.lang == "de" else day
            out.append((f"season:{title_id}:{s}", text["season"].format(title=data["title"], s=s, day=shown)))
    if on["rating"]:
        # one reminder per title and day, the day after: right after the credits the app is better at asking
        days = [(now.date() - timedelta(days=n)).isoformat() for n in (1, 2)]
        rows = app.db.all("SELECT DISTINCT title, date FROM entries WHERE user_id = ? AND source = 'jellyfin' AND rating IS NULL AND date IN (?, ?)", me["id"], *days)  # fmt: skip
        for r in rows:
            title = tmdb.known(r["title"], view.lang)["title"]
            out.append((f"rating:{r['title']}:{r['date']}", text["rating"].format(title=title)))
    return out


def once(now: datetime | None = None) -> None:
    now = now or datetime.now()
    ready = [n for n in plugins.active("notifier") if n.ready()]
    if not ready or not 9 <= now.hour < 22:
        return
    for person in users.listing():
        me = users.get(person["id"])
        for key, text in due(me, now):
            if app.db.one("SELECT 1 FROM state WHERE user_id = ? AND key = ?", me["id"], key):
                continue
            try:
                for notifier in ready:
                    notifier.send(me["name"], text)
            except (ServiceError, LookupError) as e:
                log.warning("notification: %s", e)
                return
            app.db.run("INSERT INTO state VALUES (?, ?, ?)", me["id"], key, now.isoformat())
