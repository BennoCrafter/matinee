"""The JSON API, described in docs/api.md."""

import re
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field
from typing import Any

from matinee import ai, chat, diary, home, letterboxd, library, lists, plugins, recap, themes
from matinee.plugins.services import tmdb
from matinee.plugins.sources import streaming
from matinee.store import users


@dataclass
class Request:
    me: dict | None
    token: str
    query: dict[str, str]
    body: Any  # parsed JSON, or bytes for a zip or a picture
    origin: str = ""  # how the client reached us, like http://minibob:8017
    path: list[str] = field(default_factory=list)  # the groups of the route's pattern


@dataclass
class Answer:
    body: Any
    status: int = 200
    token: str | None = None  # set (or with "" clear) the session cookie


@dataclass
class Lines:
    """An answer that arrives piece by piece, one JSON object per line."""

    items: Iterator[dict]


@dataclass
class File:
    content: bytes
    kind: str


PUBLIC, USER, ADMIN = "public", "user", "admin"
ROUTES: list[tuple[str, re.Pattern, str, Callable[[Request], Any]]] = []
TITLE = r"((?:movie|tv)-\d+)"


def route(method: str, pattern: str, who: str = USER):
    def add(f: Callable[[Request], Any]):
        ROUTES.append((method, re.compile(pattern), who, f))
        return f

    return add


def number(value: Any, what: str) -> int:
    if type(value) is not int or not 0 <= value < 100_000:
        raise ValueError(f"The {what} must be a number")
    return value


def maybe(value: Any, what: str) -> int | None:
    return None if value is None else number(value, what)


# ---------- signing in ----------


@route("GET", "/api/status", PUBLIC)
def status(r: Request):
    from matinee import VERSION

    return {"version": VERSION, "setup": users.setup_needed(), "me": r.me}


@route("POST", "/api/setup", PUBLIC)
def setup(r: Request):
    me = users.create(r.body.get("name"), r.body.get("password"), first=True)
    token = users.open_session(me["id"])
    return Answer({"token": token, "me": me}, token=token)


@route("POST", "/api/login", PUBLIC)
def login(r: Request):
    me = users.login(r.body.get("name"), r.body.get("password"))
    if not me:
        return Answer({"error": "Wrong name or password"}, 401)
    token = users.open_session(me["id"])
    return Answer({"token": token, "me": me}, token=token)


@route("POST", "/api/logout")
def logout(r: Request):
    users.close_session(r.token)
    return Answer({}, token="")


@route("POST", "/api/me/password")
def password(r: Request):
    users.change_password(r.me["id"], r.body.get("old"), r.body.get("new"), r.token)
    return {}


@route("POST", "/api/me/settings")
def settings(r: Request):
    return users.save_settings(r.me["id"], r.body)


@route("POST", "/api/me/picture")
def save_picture(r: Request):
    return users.save_picture(r.me["id"], r.body)


@route("DELETE", "/api/me/picture")
def delete_picture(r: Request):
    return users.delete_picture(r.me["id"])


# ---------- titles ----------


@route("GET", "/api/search")
def search(r: Request):
    query = r.query.get("q", "").strip()[:200]
    if not query:
        return []
    view = library.View(r.me)
    return [view.card(d) for d in tmdb.search(query, view.lang)]


@route("GET", f"/api/titles/{TITLE}")
def title(r: Request):
    return library.detail(r.me, r.path[0])


@route("GET", rf"/api/titles/{TITLE}/season/(\d{{1,4}})")
def season(r: Request):
    return library.season(r.me, r.path[0], int(r.path[1]))


@route("POST", f"/api/titles/{TITLE}/rating")
def rate(r: Request):
    return {"entry": diary.rate(r.me, r.path[0], r.body.get("rating"), maybe(r.body.get("season"), "season"))}


# ---------- diary and lists ----------


def readable(r: Request) -> int:
    """Whose diary the request asks for, if it may be read."""
    owner = int(r.query.get("user") or r.me["id"])
    if owner != r.me["id"]:
        other = users.get(owner)
        if not other or not other["settings"]["public"]:
            raise PermissionError("This diary is private")
    return owner


@route("GET", "/api/diary")
def read_diary(r: Request):
    owner = readable(r)
    return diary.page(r.me, owner, r.query.get("before", ""), int(r.query.get("limit") or 50), r.query.get("month", ""))  # fmt: skip


@route("GET", r"/api/diary/(\d{4})")
def year(r: Request):
    return recap.overview(readable(r), r.path[0])


@route("GET", r"/api/recap/(\d{4})")
def read_recap(r: Request):
    return recap.recap(r.me, r.path[0])


@route("GET", "/api/recap/music")
def recap_music(r: Request):
    return {"tracks": len(recap.music())}


@route("GET", r"/api/recap/music/(\d{1,4})")
def recap_track(r: Request):
    return File(*recap.track(int(r.path[0])))


@route("POST", "/api/log")
def log(r: Request):
    b = r.body
    details = {k: b[k] for k in ("rating", "moods", "note", "tags", "fields") if k in b}
    return diary.add(r.me, b.get("title"), maybe(b.get("season"), "season"), maybe(b.get("episode"), "episode"), b.get("date", ""), b.get("previous") is True, details=details)  # fmt: skip


@route("POST", r"/api/entries/(\d{1,15})")
def edit(r: Request):
    return diary.edit(r.me, int(r.path[0]), r.body)


@route("DELETE", r"/api/entries/(\d{1,15})")
def delete(r: Request):
    diary.delete(r.me, int(r.path[0]))
    return {}


@route("POST", "/api/seen")
def seen(r: Request):
    b = r.body
    if not isinstance(b.get("seen"), bool):
        raise ValueError("seen must be true or false")
    try:
        diary.mark(r.me, b.get("title"), number(b.get("season"), "season"), maybe(b.get("episode"), "episode"), b["seen"], b.get("force") is True)  # fmt: skip
    except diary.Loses as e:
        return Answer({"error": "Ratings, moods or notes would be lost", "loses": e.count}, 409)
    return {}


@route("GET", "/api/home")
def start(r: Request):
    return home.home(r.me)


@route("POST", "/api/home/tonight")
def choose_again(r: Request):
    return home.choose_again(r.me)


@route("GET", "/api/ai", ADMIN)
def ai_settings(r: Request):
    return ai.overview()


@route("POST", "/api/ai", ADMIN)
def save_ai(r: Request):
    return ai.save(r.body)


@route("POST", "/api/ai/providers", ADMIN)
def connect_ai(r: Request):
    return ai.connect(r.body)


@route("DELETE", r"/api/ai/providers/(\w{1,15})", ADMIN)
def disconnect_ai(r: Request):
    return ai.disconnect(r.path[0])


@route("GET", r"/api/ai/providers/(\w{1,15})/models", ADMIN)
def ai_models(r: Request):
    return ai.models(r.path[0])


@route("POST", "/api/ai/test", ADMIN)
def test_ai(r: Request):
    return {"text": ai.test()}


@route("POST", "/api/chat")
def talk(r: Request):
    return Lines(chat.answer(r.me, chat.checked(r.me, r.body.get("messages"))))


@route("GET", "/api/watchlist")
def watchlist(r: Request):
    return home.watchlist(r.me)


@route("POST", "/api/watchlist")
def put_on_list(r: Request):
    home.put_on_list(r.me, r.body.get("title"), r.body.get("on") is True)
    return {}


LIST = r"/api/lists/(\d{1,15})"


@route("GET", "/api/lists")
def all_lists(r: Request):
    return lists.visible(r.me)


@route("POST", "/api/lists")
def new_list(r: Request):
    return lists.save(r.me, None, r.body)


@route("GET", LIST)
def read_list(r: Request):
    return lists.read(r.me, int(r.path[0]))


@route("POST", LIST)
def change_list(r: Request):
    return lists.save(r.me, int(r.path[0]), r.body)


@route("DELETE", LIST)
def delete_list(r: Request):
    lists.delete(r.me, int(r.path[0]))
    return {}


@route("POST", f"{LIST}/titles")
def put_on_named_list(r: Request):
    lists.put(r.me, int(r.path[0]), r.body.get("title"), r.body.get("on") is True)
    return {}


# ---------- settings ----------


@route("GET", "/api/meta")
def meta(r: Request):
    return {
        "fields": [{"key": f.name, "label": f.label, "suggest": diary.suggestions(r.me, f.name)} for f in plugins.active("field")],
        "sources": [{"source": s.name, "label": s.label, "description": s.description, "ready": s.ready()} for s in plugins.active("source")],
        "providers": streaming.services() if plugins.get("service", "tmdb").ready() else [],
        "region": tmdb.region(),
        "llm": plugins.get("service", "llm").usable(),
        "themes": themes.THEMES,
        "notifier": any(n.ready() for n in plugins.active("notifier")),
    }  # fmt: skip


@route("GET", "/api/jellyfin/accounts")
def jellyfin_accounts(r: Request):
    jellyfin = plugins.get("source", "jellyfin")
    if not (jellyfin.enabled() and jellyfin.ready()):
        return []
    taken = users.jellyfin_accounts(but=r.me["id"])
    return [a for a in jellyfin.accounts() if a["id"] not in taken]


@route("GET", "/api/tokens")
def tokens(r: Request):
    return users.tokens(r.me["id"])


@route("POST", "/api/tokens")
def create_token(r: Request):
    return {"token": users.create_token(r.me["id"], r.body.get("name")), "url": f"{r.origin}/mcp"}


@route("DELETE", r"/api/tokens/(\d{1,15})")
def revoke_token(r: Request):
    users.revoke_token(r.me["id"], int(r.path[0]))
    return users.tokens(r.me["id"])


@route("GET", "/api/plugins", ADMIN)
def plugin_catalog(r: Request):
    return plugins.catalog()


@route("POST", "/api/plugins", ADMIN)
def save_plugin(r: Request):
    return plugins.save(r.body.get("ref"), r.body.get("enabled"), r.body.get("options"))


@route("POST", "/api/plugins/test", ADMIN)
def test_plugin(r: Request):
    return {"text": plugins.test(r.body.get("ref"), r.body.get("options"))}


@route("GET", "/api/users")
def people(r: Request):
    return users.listing()


@route("POST", "/api/users", ADMIN)
def add_person(r: Request):
    users.create(r.body.get("name"), r.body.get("password"))
    return users.listing()


@route("DELETE", r"/api/users/(\d{1,15})", ADMIN)
def remove_person(r: Request):
    if int(r.path[0]) == r.me["id"]:
        raise ValueError("You can't delete yourself")
    users.delete(int(r.path[0]))
    return users.listing()


# ---------- import ----------


@route("POST", "/api/import/letterboxd")
def import_letterboxd(r: Request):
    if not isinstance(r.body, bytes):
        raise ValueError("This is not a Letterboxd export")
    return letterboxd.start(r.me, r.body)


@route("GET", "/api/import")
def import_status(r: Request):
    return letterboxd.status(r.me["id"])
