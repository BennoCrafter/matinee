from datetime import UTC, datetime, timedelta

from conftest import FILM, SHOW, Client

from matinee import notify, sync
from matinee.plugins.notifiers.pigeon import Pigeon
from matinee.plugins.sources.jellyfin import Jellyfin

ACCOUNT = "a" * 32


def test_jellyfin_logs_only_what_is_finished_from_now_on(me, monkeypatch):
    now = datetime.now(UTC)
    old, new = ((now + timedelta(minutes=m)).strftime("%Y-%m-%dT%H:%M:%S.1234567Z") for m in (-60, 1))
    items = [
        {"Type": "Episode", "SeriesId": "show", "ParentIndexNumber": 1, "IndexNumber": 1, "IndexNumberEnd": 2, "UserData": {"LastPlayedDate": new}},
        {"Type": "Movie", "ProviderIds": {"Tmdb": "404"}, "UserData": {"LastPlayedDate": new}},
        {"Type": "Movie", "ProviderIds": {"Tmdb": "1"}, "UserData": {"LastPlayedDate": new}},
        {"Type": "Movie", "ProviderIds": {"Tmdb": "2"}, "UserData": {"LastPlayedDate": old}},
    ]  # fmt: skip
    library = [{"Type": "Series", "Id": "show", "ProviderIds": {"Tmdb": "1"}}]

    def ask(self, path):
        if path == "Users":
            return [{"Id": ACCOUNT, "Name": "ben"}]
        return {"Items": items if "isPlayed" in path else library}

    monkeypatch.setattr(Jellyfin, "_ask", ask)
    assert me.get("/api/jellyfin/accounts") == []
    me.post("/api/plugins", {"ref": "source.jellyfin", "options": {"url": "http://jelly", "key": "k"}})
    assert me.get("/api/jellyfin/accounts")[0]["name"] == "ben"
    me.post("/api/me/settings", {"jellyfin": ACCOUNT})
    sync.once()
    sync.once()
    entries = me.get("/api/diary")["entries"]
    assert sorted((e["title"]["title"], e["episode"] or 0, e["source"]) for e in entries) == [
        ("Arrival", 0, "jellyfin"),
        ("Severance", 1, "jellyfin"),
        ("Severance", 2, "jellyfin"),
    ]
    me.post("/api/users", {"name": "Jo", "password": "popcorn-2"})
    jo = Client(me.base)
    jo.token = jo.post("/api/login", {"name": "Jo", "password": "popcorn-2"})["token"]
    assert jo.get("/api/jellyfin/accounts") == []
    jo.post("/api/me/settings", {"jellyfin": ACCOUNT}, 400)


def test_notifications_go_out_once(me, monkeypatch):
    sent = []
    monkeypatch.setattr(Pigeon, "send", lambda self, person, text: sent.append((person, text)))
    me.post("/api/log", {"title": SHOW, "season": 1, "episode": 1})
    on_air = datetime(2999, 1, 1, 10)
    notify.once(on_air)
    assert sent == [] and me.get("/api/meta")["notifier"] is False
    me.post("/api/plugins", {"ref": "notifier.pigeon", "options": {"url": "http://pigeon"}})
    notify.once(on_air.replace(hour=3))
    assert sent == []
    notify.once(on_air)
    notify.once(on_air)
    assert sent == [("Ben", "New today: Severance, season 2 episode 3")]
    off = {"episode": False, "season": False, "rating": False}
    me.post("/api/me/settings", {"notify": off})
    assert me.get("/api/status")["me"]["settings"]["notify"] == off


def test_claude_can_log_but_a_token_opens_nothing_else(me):
    made = me.post("/api/tokens", {"name": "Laptop"})
    assert made["url"] == me.base + "/mcp"
    claude = Client(me.base)
    claude.token = made["token"]
    claude.get("/api/diary", 401)
    me.post("/mcp", {}, 401)  # and a session token doesn't open /mcp

    def call(name, **arguments):
        params = {"name": name, "arguments": arguments}
        result = claude.post("/mcp", {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": params})[
            "result"
        ]
        return result["isError"], result["content"][0]["text"]

    hello = claude.post("/mcp", {"jsonrpc": "2.0", "id": 0, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}})  # fmt: skip
    assert hello["result"]["protocolVersion"] == "2025-06-18"
    tools = claude.post("/mcp", {"jsonrpc": "2.0", "id": 1, "method": "tools/list"})["result"]["tools"]
    assert not [t["name"] for t in tools if "delete" in t["name"] or "remove" in t["name"]]
    assert FILM in call("search_titles", query="arrival")[1]
    assert call("log_watched", title=FILM, rating=9, note="super")[0] is False
    assert call("log_watched", title=SHOW) == (True, "A show needs a season and an episode")
    assert call("log_watched", title=FILM, rating="9") == (True, "rating has the wrong type")
    assert call("log_watched", me={}, title=FILM)[0] is True
    assert call("log_watched", title=FILM, rating=11)[0] is True
    assert len(me.get("/api/diary")["entries"]) == 1
    entry = me.get("/api/diary")["entries"][0]
    assert (entry["rating"], entry["note"], entry["source"]) == (9, "super", "claude")
    assert me("DELETE", f"/api/tokens/{me.get('/api/tokens')[0]['id']}") == []
    claude.post("/mcp", {}, 401)
