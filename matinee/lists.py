"""Named lists. The members put titles on and take them off; the creator names the list and picks the members."""

from datetime import UTC, datetime
from typing import Any

from matinee import app
from matinee.library import View
from matinee.plugins.services import tmdb


def _row(me: dict, list_id: int) -> Any:
    """The list if this person may see it."""
    row = app.db.one(
        "SELECT *, EXISTS (SELECT 1 FROM list_members WHERE list = id AND user_id = ?) AS member FROM lists WHERE id = ?",
        me["id"], list_id,
    )  # fmt: skip
    if not row or not (row["member"] or row["public"]):
        raise LookupError("This list is gone")
    return row


def _own(me: dict, list_id: int) -> None:
    if _row(me, list_id)["creator"] != me["id"]:
        raise PermissionError("Only the person who made this list can change it")


def _brief(me: dict, row: Any) -> dict:
    people = app.db.all("SELECT u.id, u.name FROM list_members m JOIN users u ON u.id = m.user_id WHERE m.list = ? ORDER BY u.id != ?, u.id", row["id"], row["creator"])  # fmt: skip
    titles = app.db.all("SELECT title FROM list_titles WHERE list = ? ORDER BY added DESC, title", row["id"])
    newest = (tmdb.known(r["title"], me["settings"]["lang"])["poster"] for r in titles[:6])
    return {
        "id": row["id"],
        "name": row["name"],
        "public": bool(row["public"]),
        "mine": row["creator"] == me["id"],
        "member": bool(row["member"]),
        "people": [dict(p) for p in people],
        "count": len(titles),
        "posters": [p for p in newest if p][:3],
    }


def visible(me: dict) -> list[dict]:
    """My lists by name, then those others show to everyone."""
    rows = app.db.all(
        "SELECT *, EXISTS (SELECT 1 FROM list_members WHERE list = id AND user_id = ?) AS member FROM lists WHERE member OR public ORDER BY member DESC, name COLLATE NOCASE, id",
        me["id"],
    )  # fmt: skip
    return [_brief(me, r) for r in rows]


def read(me: dict, list_id: int) -> dict:
    row, view = _row(me, list_id), View(me)
    titles = app.db.all("SELECT title, added FROM list_titles WHERE list = ? ORDER BY added DESC, title", list_id)  # fmt: skip
    return _brief(me, row) | {
        "titles": [
            {"title": view.card(tmdb.known(r["title"], view.lang)), "added": r["added"][:10]} for r in titles
        ]
    }


def save(me: dict, list_id: int | None, changes: dict) -> dict:
    """Makes a list, or changes one of mine: its name, who is on it, whether everyone may look at it."""
    clean: dict[str, Any] = {}
    if "name" in changes or list_id is None:
        clean["name"] = str(changes.get("name") or "").strip()
        if not 1 <= len(clean["name"]) <= 60:
            raise ValueError("The name needs 1 to 60 characters")
    if "public" in changes:
        clean["public"] = changes["public"] is True
    members = changes.get("members")
    if members is not None:
        known = {r["id"] for r in app.db.all("SELECT id FROM users")}
        if not isinstance(members, list) or not all(type(m) is int and m in known for m in members):
            raise ValueError("Unknown person")
    with app.db.tx():
        if list_id is None:
            list_id = app.db.run("INSERT INTO lists (name, creator) VALUES (?, ?)", clean["name"], me["id"]).lastrowid  # fmt: skip
            app.db.run("INSERT INTO list_members VALUES (?, ?)", list_id, me["id"])
        else:
            _own(me, list_id)
        for key, value in clean.items():
            app.db.run(f"UPDATE lists SET {key} = ? WHERE id = ?", value, list_id)
        if members is not None:
            app.db.run("DELETE FROM list_members WHERE list = ? AND user_id != ?", list_id, me["id"])
            for m in {*members} - {me["id"]}:
                app.db.run("INSERT INTO list_members VALUES (?, ?)", list_id, m)
    return _brief(me, _row(me, list_id))


def delete(me: dict, list_id: int) -> None:
    _own(me, list_id)
    app.db.run("DELETE FROM lists WHERE id = ?", list_id)


def put(me: dict, list_id: int, title_id: str, on: bool) -> None:
    if not _row(me, list_id)["member"]:
        raise PermissionError("Only its members can change what is on this list")
    if on:
        tmdb.title(title_id, me["settings"]["lang"], 30 * tmdb.DAY)
        app.db.run("INSERT OR IGNORE INTO list_titles VALUES (?, ?, ?)", list_id, title_id, datetime.now(UTC).isoformat())  # fmt: skip
    else:
        app.db.run("DELETE FROM list_titles WHERE list = ? AND title = ?", list_id, title_id)
