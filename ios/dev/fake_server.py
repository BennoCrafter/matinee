"""A small stand-in for the matinee server with invented titles, for working on the app: everything lives in memory.

    python3 ios/dev/fake_server.py [port] [--setup]      sign in as Mia / popcorn12

POSTERS=<folder of jpg files> uses pictures of your own instead of drawn ones.
SETTINGS='{"lang": "de", "detail": "stage"}' starts with other settings.
"""

import json
import math
import os
import re
import struct
import sys
import time
import zlib
from colorsys import hls_to_rgb
from datetime import date, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import RLock
from urllib.parse import parse_qsl, urlparse

LOCK = RLock()
TODAY = date.today()
POSTERS = sorted(Path(os.environ["POSTERS"]).glob("*[0-9].jpg")) if os.environ.get("POSTERS") else []


def ago(n):
    return (TODAY - timedelta(days=n)).isoformat()


def offer(label, kind="stream", mine=False, source="streaming", url="https://example.com/watch"):
    return {"source": source, "label": label, "url": url, "logo": None, "mine": mine, "type": kind}


ORBIT, SOFA = offer("Orbit+", mine=True), offer("Jellyfin", "library", True, "jellyfin")
MAGPIE = offer("Search in magpie", "search", False, "magpie", "http://minibob:8014/?q=x")
PAID = [offer("Kinokiste 100% %@", "rent", url="https://example.com/a b/ü?q=100%&x=[1]"), offer("Kinokiste", "buy"), offer("Lumen"), offer("Filmbude", "free"), offer("Flimmer", "rent")]
MOVIES = [
    ("The Quiet Harbour", 2021, 104, ["Drama", "Mystery"], [ORBIT, *PAID, MAGPIE]),
    ("Paper Moons Over Lisbon", 2018, 96, ["Comedy", "Romance"], [SOFA, MAGPIE]),
    ("Eleven Minutes to Midnight", 2024, 131, ["Thriller"], [PAID[0], MAGPIE]),
    ("Grandmother's Submarine", 2016, 88, ["Family", "Adventure"], [ORBIT, MAGPIE]),
    ("A Field Guide to Leaving", 2023, 117, ["Drama"], [MAGPIE]),
    ("Sundays at the Laundromat", 2019, 101, ["Comedy"], []),
]
SHOWS = [
    ("Night Shift at the Observatory", 2022, ["Drama", "Science Fiction"], [2, 9, 10], [SOFA, ORBIT, *PAID, MAGPIE]),
    ("The Bakers of Hill Street", 2020, ["Comedy"], [0, 8], [ORBIT, MAGPIE]),
    ("Undertow", 2017, ["Crime", "Mystery"], [0, 6, 6, 8], [PAID[2], MAGPIE]),
]
CAST = [("Ada Winter", "Captain Rook"), ("Jonas Feld", "The Lighthouse Keeper"), ("Priya Lund", "Nell"), ("Theo Marsh", "Uncle Bo")]
T, EPISODES, SEEN = {}, {}, set()
for i, (name, year, runtime, genres, offers) in enumerate(MOVIES):
    T[f"movie-{i + 1}"] = {"kind": "movie", "title": name, "year": year, "runtime": runtime, "genres": genres, "offers": offers}
for i, (name, year, genres, seasons, offers) in enumerate(SHOWS):
    T[f"tv-{i + 1}"] = {"kind": "tv", "title": name, "year": year, "runtime": None, "genres": genres, "offers": offers}
    EPISODES[f"tv-{i + 1}"] = {n: count for n, count in enumerate(seasons) if count}
for i, (key, t) in enumerate(T.items()):
    t |= {"id": key, "poster": None if key == "movie-6" else f"/poster{i:06d}.png"}
AIRED = lambda key, s, e: not (key == "tv-1" and s == 2 and e > 6)
WORDS = ["First Light", "The Long Way Round", "Salt", "What the Fog Kept", "Two Spoons", "A Door Ajar", "Low Tide", "Static", "Homeward", "Encore"]
LISTED = ["movie-1", "movie-3", "tv-3", "movie-4", "movie-6"]
LISTS = [{"id": 1, "name": "Together", "creator": 1, "public": False, "members": [1, 2], "titles": ["tv-3", "movie-1"]},
         {"id": 2, "name": "Worth crying over", "creator": 2, "public": True, "members": [2], "titles": ["movie-4", "movie-5"]}]
MOODS = [("😂", "Funny"), ("😭", "Sad"), ("🥰", "Heartwarming"), ("😱", "Thrilling"), ("🤯", "Mind-blowing"), ("🤔", "Thoughtful"), ("😌", "Calm"), ("🍿", "Fun"), ("😴", "Boring"), ("😡", "Annoying")]
ME = {"id": 1, "name": "Mia", "picture": None, "admin": True, "settings": {
    "lang": "en", "scale": "stars", "detail": "poster", "theme": {"name": None, "mode": "auto", "color": None}, "services": [1],
    "watch": [{"source": s, "on": True} for s in ("jellyfin", "streaming", "magpie")],
    "moods": [{"emoji": e, "label": w} for e, w in MOODS], "public": False, "jellyfin": None, "ai": True, "ai_at": "17:00", "chat": True, "chat_diary": True, "chat_available": False, "chat_seen": False, "chat_count": 5, "chat_note": "",
    "notify": {"episode": True, "season": True, "rating": False}}}
ME["settings"] |= json.loads(os.environ.get("SETTINGS", "{}"))
USERS = [{"id": 1, "name": "Mia", "picture": None, "admin": True, "public": False}, {"id": 2, "name": "Ben", "picture": None, "admin": False, "public": True}]
COLORS = ("bg", "card", "fg", "muted", "line", "control", "accent", "on_accent")
THEMES = [{"name": n, "label": label, "light": dict(zip(COLORS, light.split())), "dark": dict(zip(COLORS, dark.split()))} for n, label, light, dark in [
    ("catppuccin", "Catppuccin", "#eff1f5 #ffffff #4c4f69 #5c5f77 #ccd0da #7c7f93 #8839ef #ffffff", "#1e1e2e #313244 #cdd6f4 #a6adc8 #45475a #7f849c #cba6f7 #11111b"),
    ("gruvbox", "Gruvbox", "#fbf1c7 #fffbe6 #3c3836 #665c54 #e0d1a5 #857a6b #af3a03 #ffffff", "#282828 #3c3836 #ebdbb2 #bdae93 #504945 #928374 #fe8019 #1d2021"),
    ("nord", "Nord", "#eceff4 #ffffff #2e3440 #4c566a #d8dee9 #77839a #4a6c94 #ffffff", "#2e3440 #3b4252 #eceff4 #c3cbd9 #4c566a #8f9bb0 #88c0d0 #2e3440"),
]]
NOBODY = {"provider": "", "model": ""}
AI = {"enabled": True, "timeout": 120, "presets": [
    {"name": n, "label": label, "url": url, "needs_key": not local, "key_url": None if local else url, "local": local}
    for n, label, url, local in (("kettle", "Kettle", "http://localhost:9", True), ("nimbus", "Nimbus AI", "https://nimbus.invalid/v1", False))],
    "providers": [{"id": "env", "url": "http://localhost:9", "has_key": False, "removable": False}],
    "jobs": {"chat": {"provider": "env", "model": "popcorn:9b"}, "picks": NOBODY, "embed": {"provider": "env", "model": "salt"}},
    "search": {"known": 640, "total": 2000, "building": True}}
PLUGINS = [
    {"ref": "service.llm", "label": "Language model", "description": "Has its own page.", "switchable": True, "enabled": True, "options": []},
    {"ref": "service.tmdb", "label": "TMDB", "description": "Titles, posters and episodes. matinee doesn't work without it.", "switchable": False, "enabled": True, "options": [
        {"key": "key", "label": "API key", "hint": "Free at themoviedb.org under Settings, API.", "secret": True, "value": "", "set": True},
        {"key": "region", "label": "Country", "hint": "Two letters, like DE or US: decides which streaming services are shown.", "secret": False, "value": "DE", "set": True}]},
    {"ref": "field.who", "label": "Watched with", "description": "A field for the people you watched with.", "switchable": True, "enabled": True, "options": []},
]
TOKENS, IMPORT, ENTRIES, STATE = [], {"value": None, "polls": 0}, [], {"setup": "--setup" in sys.argv}


def add(title, day, season=None, episode=None, **more):
    entry = {"id": len(ENTRIES) + 1, "owner": 1, "title": title, "season": season, "episode": episode, "date": day, "rating": None,
             "moods": [], "note": "", "tags": [], "fields": {}, "source": "manual"} | more
    ENTRIES.append(entry)
    if episode:
        SEEN.add((title, season, episode))
    return entry


for e in range(1, 4):
    SEEN.add(("tv-3", 1, e))
add("movie-2", None, source="letterboxd", rating=6)
for n in range(1, 10):
    add("tv-1", ago(30 - n), 1, n, rating=8 if n == 9 else None)
add("tv-2", ago(8), 1, 1)
add("tv-2", ago(8), 1, 2, rating=7, moods=["😂"])
add("movie-4", ago(5), rating=9, moods=["🥰", "😌"], note="The periscope scene. Everyone in the room was crying a bit.", fields={"who": "Ben", "where": "Sofa"}, tags=["rewatch"])
add("tv-1", ago(1), 2, 1, moods=["🤯"])
add("tv-1", ago(1), 2, 2)
add("tv-1", ago(1), 2, 3, rating=9)
add("movie-5", ago(3), owner=2, rating=8, note="Slow, in a good way.")


def seen_count(key, s):
    return sum(1 for t, a, _ in SEEN if t == key and a == s)


def aired_count(key, s):
    return sum(AIRED(key, s, e) for e in range(1, EPISODES[key][s] + 1))


def unseen(key, before=(99, 0)):
    return [(s, e) for s, n in EPISODES[key].items() if s for e in range(1, n + 1) if AIRED(key, s, e) and (key, s, e) not in SEEN and (s, e) < before]


def put(titles, b):
    titles[:] = [b["title"]] * b["on"] + [k for k in titles if k != b["title"]]


def rows(titles):
    return [{"title": card(k), "added": ago(i)} for i, k in enumerate(titles)]


def brief(x):
    people = sorted((u for u in USERS if u["id"] in x["members"]), key=lambda u: u["id"] != x["creator"])
    return {"id": x["id"], "name": x["name"], "public": x["public"], "mine": x["creator"] == 1, "member": 1 in x["members"], "count": len(x["titles"]),
            "people": [{"id": u["id"], "name": u["name"]} for u in people], "posters": [T[k]["poster"] for k in x["titles"] if T[k]["poster"]][:3]}


def card(key):
    t = T[key]
    seen = any(e["title"] == key and e["owner"] == 1 for e in ENTRIES) if t["kind"] == "movie" else not unseen(key)
    first = t["offers"][0] if t["offers"] else None
    return {k: t[k] for k in ("id", "kind", "title", "year", "poster", "runtime", "genres")} | {
        "watch": first, "listed": key in LISTED, "lists": [x["id"] for x in LISTS if 1 in x["members"] and key in x["titles"]], "seen": seen}


def entry_json(e):
    name = WORDS[(e["episode"] - 1) % len(WORDS)] if e["episode"] else None
    return {k: v for k, v in e.items() if k != "owner"} | {"title": card(e["title"]), "episode_title": name}


def mine(owner=1):
    return sorted((e for e in ENTRIES if e["owner"] == owner), key=lambda e: (e["date"] or "", e["id"]), reverse=True)


def whole(key, season):
    """My entries for a whole season, or the whole show without one."""
    return [e for e in mine() if e["title"] == key and e["season"] == season and not e["episode"]]


def rating(key, season=None):
    return next((e["rating"] for e in whole(key, season) if e["rating"]), None)


def detail(key):
    seasons = [{"n": n, "name": f"Season {n}" if n else "Specials", "episodes": c, "aired": aired_count(key, n), "seen": seen_count(key, n), "rating": rating(key, n)}
               for n, c in EPISODES.get(key, {}).items()]
    left = unseen(key) if seasons else []
    return card(key) | {
        "original": T[key]["title"], "tagline": "Some lights stay on for you.", "backdrop": None,
        "trailer": {"youtube": "invented-id", "name": "Official trailer", "lang": "en"} if key != "movie-6" else None,
        "overview": "On the edge of a small town, somebody keeps a promise longer than anyone asked them to. When a stranger arrives with a suitcase full of maps, the winter gets a good deal louder.",
        "cast": [{"name": n, "role": r, "photo": None} for n, r in CAST], "rating": rating(key) if seasons else None, "seasons": seasons,
        "next": {"season": left[0][0], "episode": left[0][1], "title": WORDS[(left[0][1] - 1) % len(WORDS)]} if left else None,
        "offers": T[key]["offers"], "entries": [entry_json(e) for e in mine() if e["title"] == key]}


def recap(y):
    """Made up as a whole: the sums are the real server's work."""
    dated = lambda key, day: {"title": card(key), "date": f"{y}-{day}"}
    return {
        "year": int(y), "so_far": int(y) == TODAY.year, "films": 84, "shows": 6, "episodes": 52, "minutes": 11940, "months": [6, 9, 12, 5, 8, 3, 2, 7, 11, 34, 21, 18],
        "top": [{"title": card(k), "rating": n} for k, n in (("movie-4", 10), ("tv-1", 9), ("movie-1", 9), ("movie-3", 8), ("movie-2", 8))],
        "genres": [{"name": n, "count": c} for n, c in (("Drama", 31), ("Science Fiction", 22), ("Comedy", 14), ("Mystery", 9), ("Romance", 4))],
        "moods": [{"emoji": e, "count": c} for e, c in (("🥰", 19), ("😂", 14), ("🤔", 8), ("😭", 5), ("🤯", 2))],
        "change": {"genre": ["Comedy", "Drama"], "mood": ["😂", "🥰"]},
        "busiest": {"date": f"{y}-10-18", "count": 7, "titles": [card(k) for k in ("tv-1", "movie-3", "movie-2")]},
        "streak": {"days": 16, "from": f"{y}-10-09", "to": f"{y}-10-24"},
        "show": {"title": card("tv-1"), "episodes": 31, "minutes": 1488}, "longest": {"title": card("movie-3"), "minutes": 191},
        "first": dated("movie-5", "01-02"), "last": dated("movie-2", "12-20"),
        "people": [{"name": n, "photo": None, "titles": [t["title"] for t in list(T.values())[: 4 - i]]} for i, (n, _) in enumerate(CAST[:3])],
        "quote": dated("movie-4", "11-06") | {"text": "The periscope scene. Everyone in the room was crying a bit."},
    }


def png(name):
    """An abstract poster: a sky, a sun and hills in colours that come from the name."""
    seed = zlib.crc32(name.encode())
    hue, w, h = (seed % 360) / 360, 200, 300
    rgb = lambda dh, l, s: bytes(round(255 * v) for v in hls_to_rgb((hue + dh) % 1, l, s))
    sun, cx, cy, r = rgb(0.45, 0.72, 0.85), 50 + seed % 100, 70 + seed // 7 % 70, 26 + seed // 11 % 22
    hills = [(170 + 22 * i, 14 + seed // (i + 3) % 14, 30 + seed // (i + 5) % 30, rgb(0.05 * i, 0.38 - 0.1 * i, 0.55)) for i in range(4)]
    raw = bytearray()
    for y in range(h):
        sky = rgb(0.12 * y / h, 0.28 + 0.5 * y / h, 0.6)
        raw.append(0)
        for x in range(w):
            pixel = sun if (x - cx) ** 2 + (y - cy) ** 2 < r * r else sky
            for base, amp, wave, color in hills:
                if y > base + amp * math.sin(x / wave + base):
                    pixel = color
            raw += pixel
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(bytes(raw))) + chunk(b"IEND", b"")


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.handle_any()

    do_POST = do_DELETE = do_GET

    def log_message(self, *args):
        pass

    def answer(self, body, status=200, kind="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def handle_any(self):
        url = urlparse(self.path)
        raw = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if m := re.fullmatch(r"/img/w\d+/poster(\d+)\.png", url.path):
            n = int(m[1])
            return self.answer(POSTERS[n % len(POSTERS)].read_bytes() if POSTERS else png(m[1]), kind="image/jpeg" if POSTERS else "image/png")
        body = json.loads(raw) if raw and self.headers.get("Content-Type") == "application/json" else {}
        if url.path == "/api/chat":
            return self.chat(body["messages"][-1]["text"])
        with LOCK:
            result = self.route(self.command, url.path.removeprefix("/api/"), dict(parse_qsl(url.query)), body)
        self.answer(*(result if isinstance(result, tuple) else (result,)))

    def chat(self, question):
        """Ask for "fail" to see an error."""
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson")
        self.end_headers()
        picks = [{"title": card(k), "reason": "Short, warm and a little odd, like the ones you rated highest."} for k in ("movie-2", "movie-3", "tv-2")]
        seen = [{k: c[k] for k in ("id", "title", "year", "poster")} for c in map(card, T)]
        steps = [("diary", "Reads your diary", "Your taste: warm, short, a little odd", 14, []),
                 ("discover", "Searches for something odd", "Mood: whimsical · Under 100 minutes", 23, seen[:6]),
                 ("write", "Picks the best ones", "", None, [])]
        lines = []
        for n, (tool, text, detail, found, titles) in enumerate(steps):
            step = {"type": "step", "id": n, "tool": tool, "text": text, "detail": detail}
            lines += [step | {"state": "running", "found": None, "titles": [], "seconds": 0}, step | {"state": "done", "found": found, "titles": titles, "seconds": 1.5}]
        lines.append({"type": "error", "error": "The language model gave no usable answer"} if "fail" in question else {
            "type": "answer", "text": "You liked Grandmother's Submarine a lot, so here are three with the same warm oddness. The first is the shortest.",
            "titles": picks, "model": "popcorn:9b", "seconds": 7.4})
        try:
            for line in lines:
                self.wfile.write(json.dumps(line).encode() + b"\n")
                self.wfile.flush()
                time.sleep(1.2)
        except OSError:
            pass  # stopped

    def route(self, method, path, query, b):
        signed_in = self.headers.get("Authorization") == "Bearer fake"
        if path == "status":
            return {"version": "fake", "setup": STATE["setup"], "me": ME if signed_in else None}
        if path == "setup":
            STATE["setup"], ME["name"] = False, b["name"]
            return {"token": "fake", "me": ME}
        if path == "login":
            ok = b.get("name") == ME["name"] and len(b.get("password", "")) >= 8
            return {"token": "fake", "me": ME} if ok else ({"error": "Wrong name or password"}, 401)
        if not signed_in:
            return {"error": "Sign in first"}, 401
        parts = path.split("/")
        match (method, *parts):
            case ("POST", "logout") | ("POST", "me", "password"):
                return {}
            case ("POST" | "DELETE" as method, "me", "picture"):
                ME["picture"] = USERS[0]["picture"] = "/img/w500/poster1.png" if method == "POST" else None
                return ME
            case ("POST", "me", "settings"):
                ME["settings"] |= b
                return ME
            case ("GET", "search"):
                return [card(k) for k, t in T.items() if query["q"].lower() in t["title"].lower()]
            case ("GET", "titles", key):
                return detail(key)
            case ("GET", "titles", key, "season", n):
                n = int(n)
                return [{"n": e, "title": WORDS[(e - 1) % len(WORDS)], "overview": "A quiet night turns out to be anything but, and somebody finally answers the phone.",
                         "air": ago(60 - 7 * e) if AIRED(key, n, e) else (TODAY + timedelta(days=7 * (e - 6))).isoformat(), "runtime": 48, "still": None,
                         "aired": AIRED(key, n, e), "seen": (key, n, e) in SEEN} for e in range(1, EPISODES[key][n] + 1)]
            case ("POST", "titles", key, "rating"):
                entry = next(iter(whole(key, b.get("season"))), None) or add(key, ago(0), b.get("season"))
                entry["rating"] = b["rating"]
                return {"entry": entry_json(entry)}
            case ("GET", "diary"):
                found = mine(int(query.get("user", 1)))
                if "month" in query:
                    return {"entries": [entry_json(e) for e in found if (e["date"] or "").startswith(query["month"])], "next": None}
                start, limit = int(query.get("before", 0)), int(query.get("limit", 50))
                return {"entries": [entry_json(e) for e in found[start : start + limit]], "next": str(start + limit) if len(found) > start + limit else None}
            case ("GET", "diary", y):
                dated = [e["date"] for e in mine(int(query.get("user", 1))) if e["date"]]
                return {"year": int(y), "days": {d: dated.count(d) for d in dated if d.startswith(y)}, "years": sorted({int(d[:4]) for d in dated}, reverse=True)}
            case ("GET", "recap", "music"):
                return {"tracks": 1}
            case ("GET", "recap", "music", "0"):
                return (Path(__file__).parents[2] / "matinee/music/projector-screen.m4a").read_bytes(), 200, "audio/mp4"
            case ("GET", "recap", y):
                return recap(y)
            case ("POST", "log"):
                key, at = b["title"], (b.get("season"), b.get("episode"))
                earlier = unseen(key, at) if at[1] else [x for x in unseen(key) if at[0] in (None, x[0])] if key in EPISODES else []
                if b.get("previous"):
                    SEEN.update((key, *x) for x in earlier)
                if key in LISTED:
                    LISTED.remove(key)
                return {"entry": entry_json(add(key, b.get("date", ago(0)), *at, **{k: b[k] for k in ("rating", "moods", "note", "tags", "fields") if k in b})), "missed": 0 if b.get("previous") else len(earlier)}
            case ("POST" | "DELETE", "entries", n):
                entry = next((e for e in ENTRIES if e["id"] == int(n)), None)
                if not entry:
                    return {"error": "This entry is gone"}, 404
                if method == "POST":
                    return entry_json(entry | b) if entry.update(b) is None else None
                ENTRIES.remove(entry)
                SEEN.discard((entry["title"], entry["season"], entry["episode"]))
                return {}
            case ("POST", "seen"):
                key, s = b["title"], b["season"]
                numbers = [b["episode"]] if b.get("episode") else [e for e in range(1, EPISODES[key][s] + 1) if AIRED(key, s, e)]
                if b["seen"]:
                    SEEN.update((key, s, e) for e in numbers)
                    return {}
                gone = [e for e in mine() if e["title"] == key and e["season"] == s and e["episode"] in numbers]
                loses = sum(bool(e["rating"] or e["moods"] or e["note"] or e["tags"] or e["fields"]) for e in gone)
                if loses and not b.get("force"):
                    return {"error": "Ratings, moods or notes would be lost", "loses": loses}, 409
                for e in gone:
                    ENTRIES.remove(e)
                SEEN.difference_update((key, s, e) for e in numbers)
                return {}
            case ("GET", "home") | ("POST", "home", "tonight"):
                if method == "POST":
                    time.sleep(2)
                shows = [(k, unseen(k)) for k in EPISODES if any(t == k for t, *_ in SEEN)]
                picks = [("movie-1", {"type": "list", "name": "Together"}), ("movie-5", {"type": "liked", "title": MOVIES[3][0]}), ("movie-3", {"type": "listed"})]
                if method == "POST":
                    picks = [("movie-3", {"type": "text", "text": "Something calm for once"})]
                return {"next": [{"title": card(k), "season": u[0][0], "episode": u[0][1], "episode_title": WORDS[(u[0][1] - 1) % len(WORDS)], "left": len(u)} for k, u in shows if u],
                        "can_choose": True, "tonight": [{"title": card(k), "reason": r} for k, r in picks if not card(k)["seen"]], "recent": [entry_json(e) for e in mine()[:4]]}
            case ("GET", "watchlist"):
                return rows(LISTED)
            case ("POST", "watchlist"):
                put(LISTED, b)
                return {}
            case ("GET", "lists"):
                return [brief(x) for x in LISTS]
            case ("POST", "lists"):
                LISTS.append({"id": LISTS[-1]["id"] + 1 if LISTS else 1, "creator": 1, "public": False, "members": [1], "titles": []} | b)
                LISTS[-1]["members"] = sorted({1, *LISTS[-1]["members"]})
                return brief(LISTS[-1])
            case (method, "lists", n, *more):
                if not (found := next((x for x in LISTS if x["id"] == int(n)), None)):
                    return {"error": "This list is gone"}, 404
                if more:
                    put(found["titles"], b)
                elif method == "DELETE":
                    LISTS.remove(found)
                elif method == "POST":
                    found |= b
                    found["members"] = sorted({1, *found["members"]})
                return brief(found) | {"titles": rows(found["titles"])}
            case ("GET", "meta"):
                return {"fields": [{"key": "who", "label": "Watched with", "suggest": ["Ben", "Everyone"]}, {"key": "where", "label": "Watched at", "suggest": ["Sofa"]}],
                        "sources": [{"source": "jellyfin", "label": "Jellyfin", "description": "What is already in your own library.", "ready": True},
                                    {"source": "streaming", "label": "Streaming services", "description": "The services you ticked, then free ones, then renting and buying.", "ready": True},
                                    {"source": "magpie", "label": "magpie", "description": "Search for the title in magpie when it runs nowhere else.", "ready": False}],
                        "providers": [{"id": i + 1, "name": n, "logo": None} for i, n in enumerate(["Orbit+", "Lumen", "Kinokiste", "Filmbude", "Flimmer"])],
                        "region": "DE", "themes": THEMES, "notifier": False, "llm": True}
            case ("GET", "ai"):
                return AI
            case ("POST", "ai"):
                AI.update({k: b[k] for k in ("enabled", "timeout") if k in b})
                AI["jobs"].update(b.get("jobs", {}))
                return AI
            case ("POST", "ai", "providers"):
                if "nimbus" in b["url"] and b.get("key") != "right":
                    return {"error": "The language model doesn't know this address or model"}, 502
                new = {"id": b.get("id") or str(len(AI["providers"])), "url": b["url"], "has_key": bool(b.get("key")), "removable": True}
                AI["providers"] = [p for p in AI["providers"] if p["id"] != new["id"]] + [new]
                return AI | {"id": new["id"]}
            case ("DELETE", "ai", "providers", n):
                AI["providers"] = [p for p in AI["providers"] if p["id"] != n]
                AI["jobs"] = {k: NOBODY if j["provider"] == n else j for k, j in AI["jobs"].items()}
                return AI
            case ("GET", "ai", "providers", _, "models"):
                return [{"name": n, "size": size, "chat": n != "salt", "embed": n == "salt"} for n, size in (("caramel:4b", "4.3B"), ("popcorn:9b", "9.7B"), ("salt", "307M"))]
            case ("POST", "ai", "test"):
                time.sleep(1)
                return {"text": f"{AI['jobs']['chat']['model']} answered"}
            case ("GET", "plugins"):
                return PLUGINS
            case ("POST", "plugins"):
                plugin = next(p for p in PLUGINS if p["ref"] == b["ref"])
                plugin["enabled"] = b.get("enabled", plugin["enabled"])
                return PLUGINS
            case ("POST", "plugins", "test"):
                return {"text": "TMDB answered: the key works"}
            case ("GET", "jellyfin", "accounts"):
                return [{"id": "a1", "name": "mia"}, {"id": "b2", "name": "guest"}]
            case ("GET", "tokens"):
                return TOKENS
            case ("POST", "tokens"):
                TOKENS.append({"id": len(TOKENS) + 1, "name": b["name"], "created": ago(0)})
                return {"token": "invented-token-0000", "url": f"http://127.0.0.1:{PORT}/mcp"}
            case ("DELETE", "tokens", n):
                TOKENS[:] = [t for t in TOKENS if t["id"] != int(n)]
                return TOKENS
            case ("GET", "users"):
                return USERS
            case ("POST", "users"):
                USERS.append({"id": len(USERS) + 1, "name": b["name"], "picture": None, "admin": False, "public": False})
                return USERS
            case ("DELETE", "users", n):
                USERS[:] = [u for u in USERS if u["id"] != int(n)]
                return USERS
            case ("POST", "import", "letterboxd"):
                IMPORT["value"] = {"running": True, "done": 0, "total": 40, "added": 0, "skipped": 0, "listed": 0, "missing": [], "error": None}
                return IMPORT["value"]
            case ("GET", "import"):
                if (state := IMPORT["value"]) and state["running"]:
                    done = min(state["done"] + 8, 40)
                    state |= {"done": done, "added": done - 2, "running": done < 40, "missing": ["Untitled Heist (1974)"] if done == 40 else []}
                return IMPORT["value"]
        return {"error": "Not found"}, 404


if __name__ == "__main__":
    PORT = next((int(a) for a in sys.argv[1:] if a.isdigit()), 8019)
    print(f"http://127.0.0.1:{PORT}  Mia / popcorn12")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
