import urllib.request

from conftest import FILM, FILMS, OTHER, SHOW

from matinee import app


def log(me, title, day, **more):
    entry = me.post("/api/log", {"title": title, "date": day} | {k: more.pop(k) for k in ("season", "episode") if k in more})["entry"]  # fmt: skip
    if more:
        me.post(f"/api/entries/{entry['id']}", more)


def test_a_year_adds_up(me, monkeypatch):
    cast = [{"name": "Amy", "character": "Louise", "profile_path": "/amy.jpg"}]
    for n, minutes in ((1, 116), (2, 124)):
        monkeypatch.setitem(FILMS, n, FILMS[n] | {"runtime": minutes, "credits": {"cast": cast}})
    log(me, FILM, "2024-12-31", rating=10)  # another year
    log(me, FILM, "2025-01-01", rating=8, moods=["🤔"], note="Time is a circle, or so.")
    log(me, SHOW, "2025-03-30", season=1, episode=1, moods=["😂"])
    log(me, SHOW, "2025-03-31", season=1, episode=2, moods=["😂"], rating=3)
    log(me, OTHER, "2025-04-01", rating=9, note="Too short")
    log(me, FILM, "2025-04-01")
    log(me, SHOW, "2025-06-01", rating=9)  # the whole show: a rating, no evening

    r = me.get("/api/recap/2025")
    assert (r["so_far"], r["films"], r["shows"], r["episodes"], r["minutes"]) == (False, 2, 1, 2, 356)
    assert r["months"] == [1, 0, 2, 2] + [0] * 8
    assert [(t["title"]["id"], t["rating"]) for t in r["top"]] == [(SHOW, 9), (OTHER, 9), (FILM, 8)]
    assert r["genres"] == [{"name": "Drama", "count": 2}]
    assert r["moods"] == [{"emoji": "😂", "count": 2}, {"emoji": "🤔", "count": 1}]
    assert (r["busiest"]["date"], r["busiest"]["count"]) == ("2025-04-01", 2)
    assert r["streak"] == {"days": 3, "from": "2025-03-30", "to": "2025-04-01"}
    assert (r["show"]["title"]["id"], r["show"]["episodes"]) == (SHOW, 2)
    assert (r["longest"]["title"]["id"], r["longest"]["minutes"]) == (OTHER, 124)
    assert (r["first"]["title"]["id"], r["last"]["title"]["id"]) == (FILM, SHOW)
    assert r["people"] == [{"name": "Amy", "photo": "/amy.jpg", "titles": ["Arrival", "Perfect Days"]}]
    assert r["quote"]["text"] == "Time is a circle, or so."

    year = me.get("/api/diary/2025")
    assert year["days"]["2025-04-01"] == 2 and "2024-12-31" not in year["days"]
    assert year["years"] == [2025, 2024]
    me.get("/api/recap/2023", 404)
    assert me.get("/api/diary/2023")["days"] == {}


def test_a_sparse_year_has_a_recap_too(me):
    log(me, SHOW, "2025-05-05", season=1)
    r = me.get("/api/recap/2025")
    assert (r["minutes"], r["episodes"], sum(r["months"])) == (0, 0, 0)
    assert [r[k] for k in ("busiest", "streak", "show", "longest", "quote")] == [None] * 5


def test_a_year_is_as_private_as_the_diary(me):
    me.post("/api/users", {"name": "Jo", "password": "popcorn-2"})
    me.token = me.post("/api/login", {"name": "Jo", "password": "popcorn-2"})["token"]
    me.get("/api/diary/2025?user=1", 403)


def test_own_music_wins(me):
    def track(n):
        request = urllib.request.Request(f"{me.base}/api/recap/music/{n}", headers={"Authorization": f"Bearer {me.token}"})  # fmt: skip
        with urllib.request.urlopen(request) as r:
            return r.headers["Content-Type"], r.read()

    assert me.get("/api/recap/music") == {"tracks": 1} and track(0)[0] == "audio/mp4"
    folder = app.data / "recap"
    folder.mkdir()
    for name in ("b.MP3", "a.m4a", ".DS_Store", "._a.m4a", "cover.jpg"):
        (folder / name).write_bytes(name.encode())
    assert me.get("/api/recap/music") == {"tracks": 2}
    assert [track(0), track(1)] == [("audio/mp4", b"a.m4a"), ("audio/mpeg", b"b.MP3")]
    me.get("/api/recap/music/2", 404)
