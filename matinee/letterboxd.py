"""Import of Letterboxd's export zip (Settings, Data, Export your data)."""

import csv
import io
import json
import logging
import threading
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime

from matinee import app
from matinee.net import ServiceError
from matinee.plugins.services import tmdb

log = logging.getLogger(__name__)
FILES = ("diary.csv", "reviews.csv", "watched.csv", "ratings.csv", "watchlist.csv")
MAX_UNPACKED = 50_000_000
_status: dict[int, dict] = {}
_lock = threading.Lock()


def status(user_id: int) -> dict | None:
    return _status.get(user_id)


def _read(content: bytes) -> dict[str, list[dict]]:
    out: dict[str, list[dict]] = {name: [] for name in FILES}
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as z:
            for info in z.infolist():
                if (
                    info.filename in out
                ):  # top level only: deleted/ and orphaned/ hold files with the same names
                    if info.file_size > MAX_UNPACKED:
                        raise ValueError("The export is too big")
                    out[info.filename] = list(csv.DictReader(io.StringIO(z.read(info).decode("utf-8-sig"))))
    except (zipfile.BadZipFile, UnicodeDecodeError, csv.Error):
        raise ValueError("This is not a Letterboxd export") from None
    if not any(out.values()) or any("Name" not in row or "Year" not in row for rows in out.values() for row in rows):  # fmt: skip
        raise ValueError("This is not a Letterboxd export")
    return out


def _film(row: dict) -> tuple[str, str]:
    return row["Name"], row["Year"]


def _rating(text: str | None) -> int | None:
    try:
        return min(max(round(float(text or "") * 2), 1), 10)
    except ValueError:
        return None


def _day(text: str | None) -> str | None:
    try:
        return date.fromisoformat(text or "").isoformat()
    except ValueError:
        return None


def _entries(files: dict[str, list[dict]]) -> list[dict]:
    """One per viewing. Films marked as watched without a diary entry get one without a date."""
    reviews = {(*_film(r), r.get("Watched Date")): r.get("Review") or "" for r in files["reviews.csv"]}
    ratings = {_film(r): _rating(r.get("Rating")) for r in files["ratings.csv"]}
    out = []
    for r in files["diary.csv"]:
        out.append(
            {
                "film": _film(r),
                "date": _day(r.get("Watched Date")) or _day(r.get("Date")),
                "rating": _rating(r.get("Rating")),
                "note": reviews.pop((*_film(r), r.get("Watched Date")), ""),
                "tags": [t.strip() for t in (r.get("Tags") or "").split(",") if t.strip()],
            }
        )
    for (name, year, day), text in reviews.items():  # reviewed without a diary entry
        out.append({"film": (name, year), "date": _day(day), "rating": ratings.get((name, year)), "note": text, "tags": []})  # fmt: skip
    have = {e["film"] for e in out}
    for film in dict.fromkeys(_film(r) for r in files["watched.csv"] + files["ratings.csv"]):
        if film not in have:
            out.append({"film": film, "date": None, "rating": ratings.get(film), "note": "", "tags": []})
    return out


def _match(name: str, year_text: str) -> str | None:
    """The TMDB title. Letterboxd takes its films from there, so name and year nearly always fit exactly."""
    year = int(year_text) if year_text.isdigit() else None
    for kind in ("movie", "tv"):  # it also lists some mini-series
        found = tmdb.search(name, "en", kind, year) or (tmdb.search(name, "en", kind) if year else [])
        close = [f for f in found if not year or (f["year"] and abs(f["year"] - year) <= 1)]
        exact = [f for f in close if name.casefold() in (f["title"].casefold(), f["original"].casefold())]
        if exact or (close and kind == "movie"):
            return (exact or close)[0]["id"]
    return None


def start(me: dict, content: bytes) -> dict:
    files = _read(content)
    entries = _entries(files)
    listed = [(_film(r), _day(r.get("Date")) or date.today().isoformat()) for r in files["watchlist.csv"]]
    films = list(dict.fromkeys([e["film"] for e in entries] + [film for film, _ in listed]))
    with _lock:
        if (_status.get(me["id"]) or {}).get("running"):
            raise ValueError("An import is already running")
        state = {"running": True, "done": 0, "total": len(films), "added": 0, "skipped": 0, "listed": 0, "missing": [], "error": None}  # fmt: skip
        _status[me["id"]] = state
    threading.Thread(target=_run, args=(me, state, entries, listed, films), daemon=True).start()
    return state


def _run(me: dict, state: dict, entries: list[dict], listed: list, films: list) -> None:
    try:
        ids: dict[tuple, str | None] = {}

        def find(film: tuple[str, str]) -> None:
            ids[film] = _match(*film)
            if ids[film]:
                tmdb.title(ids[film], me["settings"]["lang"], 30 * tmdb.DAY)
            with _lock:
                state["done"] += 1

        with ThreadPoolExecutor(8) as pool:
            list(pool.map(find, films))
        state["missing"] = [f"{name} ({year})" if year else name for (name, year), found in ids.items() if not found]  # fmt: skip
        _save(me["id"], state, entries, listed, ids)
    except ServiceError as e:
        state["error"] = str(e)
    except Exception:
        log.exception("import failed")
        state["error"] = "The import failed"
    finally:
        state["running"] = False


def _save(user_id: int, state: dict, entries: list[dict], listed: list, ids: dict) -> None:
    """All or nothing. Compared with what is there, so a second import only adds what is new."""
    with app.db.tx():
        have = {(r["title"], r["date"]) for r in app.db.all("SELECT title, date FROM entries WHERE user_id = ?", user_id)}  # fmt: skip
        known = {title for title, _ in have}
        for e in sorted(entries, key=lambda e: e["date"] or ""):
            if not (title := ids[e["film"]]):
                continue
            # an undated film adds nothing once there is any entry for it
            if (title, e["date"]) in have or (e["date"] is None and title in known):
                state["skipped"] += 1
                continue
            app.db.run(
                "INSERT INTO entries (user_id, title, date, rating, note, tags, source) VALUES (?, ?, ?, ?, ?, ?, 'letterboxd')",
                user_id, title, e["date"], e["rating"], e["note"], json.dumps(e["tags"]),
            )  # fmt: skip
            have.add((title, e["date"]))
            state["added"] += 1
        watched = {r["title"] for r in app.db.all("SELECT title FROM entries WHERE user_id = ?", user_id)}
        for n, (film, day) in enumerate(listed):
            if ids[film] and ids[film] not in watched:
                added = datetime.fromisoformat(day).replace(tzinfo=UTC, microsecond=n % 1_000_000).isoformat()
                state["listed"] += app.db.run("INSERT OR IGNORE INTO watchlist VALUES (?, ?, ?)", user_id, ids[film], added).rowcount  # fmt: skip
