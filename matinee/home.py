"""The start page and the watchlists."""

import random
import threading
from datetime import UTC, date, datetime

from matinee import advisor, app, diary
from matinee.library import View
from matinee.plugins.services import tmdb
from matinee.store import users

SHOWN = 6  # suggestions on the start page


def up_next(view: View) -> list[dict]:
    order = {r["title"]: r["n"] for r in app.db.all("SELECT title, MAX(id) AS n FROM entries WHERE user_id = ? GROUP BY title", view.me["id"])}  # fmt: skip
    out = []
    for title_id in sorted(view.episodes, key=lambda t: -order.get(t, 0)):
        data = tmdb.known(title_id, view.lang)
        if (left := view.left(data)) and (n := view.next(data)):
            out.append({"title": view.card(data), "season": n["season"], "episode": n["episode"], "episode_title": n["title"], "left": left})  # fmt: skip
    return out[:20]


def ranked(view: View, seed: object) -> list[dict]:
    """What to start: from the lists and from what TMDB finds similar to titles rated 8 or better. Things that can
    be watched right away come first; a shuffle keeps it from showing the same six every evening."""
    found: dict[str, tuple[dict, dict, float]] = {}
    liked = app.db.all(
        "SELECT title, MAX(id) AS n FROM entries WHERE user_id = ? AND rating >= 8 AND episode IS NULL GROUP BY title ORDER BY n DESC LIMIT 12",
        view.me["id"],
    )  # fmt: skip
    for r in liked:
        source = tmdb.known(r["title"], view.lang)
        for s in source.get("similar", [])[:4]:
            full = app.cache.peek(f"title:{view.lang}:{s['id']}") or s
            found[s["id"]] = (full, {"type": "liked", "title": source["title"]}, 1)
    for title_id in view.shared | view.listed:
        reason = "shared" if title_id in view.shared else "listed"
        found[title_id] = (
            tmdb.known(title_id, view.lang),
            {"type": reason},
            2 if reason == "shared" else 1.5,
        )
    luck = random.Random(f"{seed} {view.me['id']}")
    scored, used = [], {}
    for title_id, (data, reason, score) in sorted(found.items()):
        chance = luck.random() * 2
        if not view.started(title_id):
            card = view.card(data)
            scored.append(
                (score + chance + (3 if card["watch"] and card["watch"]["mine"] else 0), card, reason)
            )
    out = []
    for _, card, reason in sorted(scored, key=lambda x: -x[0]):
        because = reason.get("title")
        used[because] = used.get(because, 0) + 1
        if because is None or used[because] <= 2:
            out.append({"title": card, "reason": reason})
    return out


def home(me: dict) -> dict:
    view = View(me)
    options = ranked(view, date.today())
    if options and advisor.usable(view) and advisor.due(view, datetime.now()):
        # the clock may have been missed, or these are the first ones
        threading.Thread(target=advisor.choose_if_due, args=(view, options), daemon=True).start()
    return {
        "next": up_next(view),
        "tonight": advisor.picked(view) or options[:SHOWN],
        "can_choose": advisor.usable(view),
        "recent": diary.page(me, me["id"], limit=12)["entries"],
    }


def choose_on_time() -> None:
    """Has the model pick for everyone whose time has come."""
    for person in users.listing():
        view = View(users.get(person["id"]))
        if advisor.usable(view) and advisor.due(view, datetime.now()):
            advisor.choose_if_due(view, ranked(view, date.today()))


def choose_again(me: dict) -> dict:
    """New picks right now, if possible others than the ones on the page."""
    view = View(me)
    if not advisor.usable(view):
        raise ValueError("The language model is switched off")
    asked = datetime.now()
    with advisor.locks[me["id"]]:
        if not advisor.chosen_since(view, asked):
            shown = {p["title"]["id"] for p in advisor.picked(view)}
            options = ranked(view, asked)
            fresh = [o for o in options if o["title"]["id"] not in shown]
            if not options:
                raise ValueError("Put something on your watchlist or rate a few titles first")
            advisor.choose(view, fresh if len(fresh) >= SHOWN else options)
    return home(me)


def watchlist(me: dict) -> list[dict]:
    view = View(me)
    rows = app.db.all("SELECT title, MAX(added) AS added FROM watchlist WHERE owner IN (0, ?) GROUP BY title ORDER BY MAX(added) DESC, title", me["id"])  # fmt: skip
    return [
        {
            "title": view.card(tmdb.known(r["title"], view.lang)),
            "mine": r["title"] in view.listed,
            "shared": r["title"] in view.shared,
            "added": r["added"][:10],
        }
        for r in rows
    ]


def put_on_list(me: dict, title_id: str, on: bool, shared: bool = False) -> None:
    tmdb.title(title_id, me["settings"]["lang"], 30 * tmdb.DAY)
    owner = 0 if shared else me["id"]
    if on:
        app.db.run(
            "INSERT OR IGNORE INTO watchlist VALUES (?, ?, ?)", owner, title_id, datetime.now(UTC).isoformat()
        )
    else:
        app.db.run("DELETE FROM watchlist WHERE owner = ? AND title = ?", owner, title_id)
