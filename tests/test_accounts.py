from conftest import Client


def test_setup_runs_once_and_login_works(client):
    assert client.get("/api/status")["setup"] is True
    client.get("/api/home", 401)
    client.post("/api/setup", {"name": "Ben", "password": "short"}, 400)
    client.post("/api/setup", {"name": "Ben", "password": "popcorn-1"})
    client.post("/api/setup", {"name": "Eve", "password": "popcorn-1"}, 403)
    client.post("/api/login", {"name": "Ben", "password": "wrong"}, 401)
    client.token = client.post("/api/login", {"name": "ben", "password": "popcorn-1"})["token"]
    assert client.get("/api/status")["me"]["name"] == "Ben"
    client.post("/api/logout")
    client.get("/api/home", 401)


def test_people_cannot_touch_each_other(me):
    me.post("/api/users", {"name": "Jo", "password": "popcorn-2"})
    jo = Client(me.base)
    jo.token = jo.post("/api/login", {"name": "Jo", "password": "popcorn-2"})["token"]
    entry = me.post("/api/log", {"title": "movie-1"})["entry"]["id"]
    jo.post(f"/api/entries/{entry}", {"note": "hi"}, 404)
    jo("DELETE", f"/api/entries/{entry}", status=404)
    jo.get("/api/diary?user=1", 403)
    jo.get("/api/plugins", 403)
    jo.post("/api/users", {"name": "X", "password": "popcorn-3"}, 403)
    me.post("/api/me/settings", {"public": True})
    assert len(jo.get("/api/diary?user=1")["entries"]) == 1
    me("DELETE", "/api/users/1", status=400)
    assert [u["name"] for u in me("DELETE", "/api/users/2")] == ["Ben"]
    jo.get("/api/home", 401)


def test_new_password_ends_other_sessions(me):
    other = Client(me.base)
    other.token = other.post("/api/login", {"name": "Ben", "password": "popcorn-1"})["token"]
    me.post("/api/me/password", {"old": "nope", "new": "popcorn-9"}, 400)
    me.post("/api/me/password", {"old": "popcorn-1", "new": "popcorn-9"})
    me.get("/api/home")
    other.get("/api/home", 401)


def test_settings_are_checked(me):
    for bad in (
        {"scale": "hearts"},
        {"theme": {"color": "red"}},
        {"moods": []},
        {"services": ["x"]},
        {"nope": 1},
        {"theme": 1},
    ):
        me.post("/api/me/settings", bad, 400)
    saved = me.post("/api/me/settings", {"scale": "ten", "watch": [{"source": "magpie", "on": True}]})[
        "settings"
    ]
    assert saved["scale"] == "ten"
    assert [w["source"] for w in saved["watch"]] == ["magpie", "jellyfin", "streaming"]


def test_secrets_stay_on_the_server(me):
    plugins = {p["ref"]: p for p in me.get("/api/plugins")}
    key = plugins["service.tmdb"]["options"][0]
    assert key["value"] == "" and key["set"] is True
    me.post("/api/plugins", {"ref": "service.tmdb", "options": {"key": "", "region": "us"}})
    assert me.get("/api/meta")["region"] == "US"
    assert me.get("/api/plugins")[0]["options"][0]["set"] is True
