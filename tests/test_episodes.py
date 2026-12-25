"""Which episodes are out, and what they are called."""

from datetime import date

from conftest import SHOW, SHOWS, fake_tmdb

from matinee.plugins.services import tmdb


def test_everything_that_came_out_today_counts(me, monkeypatch):
    today = date.today().isoformat()
    first = {"season_number": 1, "episode_number": 1, "air_date": today}
    season = {"season_number": 1, "name": "Season 1", "episode_count": 3}
    show = SHOWS[1] | {"seasons": [season], "last_episode_to_air": None, "next_episode_to_air": first}
    monkeypatch.setitem(SHOWS, 1, show)

    def ask(path, key="", **params):
        if path.endswith("/season/1"):
            return {"episodes": [{"episode_number": n, "name": f"E{n}", "air_date": day} for n, day in ((1, today), (2, today), (3, "2999-01-01"))]}  # fmt: skip
        return fake_tmdb(path, key, **params)

    monkeypatch.setattr(tmdb, "_ask", ask)
    assert me.get(f"/api/titles/{SHOW}")["seasons"][0]["aired"] == 2
    assert [e["aired"] for e in me.get(f"/api/titles/{SHOW}/season/1")] == [True, True, False]


def test_english_stands_in_for_missing_german(me, monkeypatch):
    texts = {
        "en-US": [("The Boy Who Lived", "A letter."), ("Two", "More."), ("Episode 3", "")],
        "de-DE": [("Folge 1", ""), ("Zwei", "Mehr."), ("Folge 3", "")],
    }

    def ask(path, key="", **params):
        if "/season/" in path:
            return {"episodes": [{"episode_number": n, "name": name, "overview": text} for n, (name, text) in enumerate(texts[params["language"]], 1)]}  # fmt: skip
        overview = "The plot." if params.get("language") == "en-US" else ""
        found = fake_tmdb(path, key, **params)
        return found | {"overview": overview} if path == "tv/1" else found

    monkeypatch.setattr(tmdb, "_ask", ask)
    me.post("/api/me/settings", {"lang": "de"})
    episodes = me.get(f"/api/titles/{SHOW}/season/1")
    assert [(e["title"], e["overview"]) for e in episodes] == [
        ("The Boy Who Lived", "A letter."),
        ("Zwei", "Mehr."),
        ("Folge 3", ""),
    ]
    assert me.get(f"/api/titles/{SHOW}")["overview"] == "The plot."
