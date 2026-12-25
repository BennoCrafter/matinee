from datetime import date

from conftest import FILM, OTHER, SHOW


def seen(me, season=1):
    return [e["n"] for e in me.get(f"/api/titles/{SHOW}/season/{season}") if e["seen"]]


def test_logging_edits_and_deletes(me):
    me.post("/api/watchlist", {"title": FILM, "on": True})
    entry = me.post("/api/log", {"title": FILM})["entry"]
    assert entry["date"] == date.today().isoformat()
    assert entry["title"]["seen"] and not entry["title"]["listed"]
    changes = {
        "rating": 9,
        "moods": ["🤔"],
        "note": " wow ",
        "tags": ["scifi", "scifi"],
        "fields": {"who": "Jo"},
    }
    entry = me.post(f"/api/entries/{entry['id']}", changes)
    assert (entry["rating"], entry["note"], entry["tags"], entry["fields"]) == (
        9,
        "wow",
        ["scifi"],
        {"who": "Jo"},
    )
    assert me.get("/api/meta")["fields"][0]["suggest"] == ["Jo"]
    for bad in (
        {"rating": 11},
        {"rating": True},
        {"date": "2999-01-01"},
        {"fields": {"x": "y"}},
        {"user_id": 2},
        {"moods": "x"},
    ):
        me.post(f"/api/entries/{entry['id']}", bad, 400)
    me("DELETE", f"/api/entries/{entry['id']}")
    assert me.get(f"/api/titles/{FILM}")["seen"] is False


def test_logged_in_one_go_with_details_and_without_a_date(me):
    details = {"rating": 9, "moods": ["🤯"], "note": "all of it", "tags": ["scifi"], "fields": {"who": "Jo"}}
    whole = me.post("/api/log", {"title": SHOW, "date": None, "previous": True} | details)["entry"]
    assert whole["date"] is None and {k: whole[k] for k in details} == details
    assert me.get(f"/api/titles/{SHOW}")["seen"]
    me.post("/api/log", {"title": FILM, "rating": 11}, 400)
    me.post("/api/log", {"title": FILM, "date": 5}, 400)
    assert [e["id"] for e in me.get("/api/diary")["entries"]] == [
        whole["id"]
    ]  # a refused one leaves nothing behind


def test_every_viewing_is_its_own_entry_and_pages_do_not_overlap(me):
    for day in ("2026-01-01", "2026-01-03", "2026-01-03", "2026-02-01"):
        me.post("/api/log", {"title": FILM, "date": day})
    first = me.get("/api/diary?limit=2")
    rest = me.get("/api/diary?limit=2&before=" + first["next"].replace("|", "%7C"))
    assert [e["date"] for e in first["entries"] + rest["entries"]] == [
        "2026-02-01",
        "2026-01-03",
        "2026-01-03",
        "2026-01-01",
    ]
    assert len({e["id"] for e in first["entries"] + rest["entries"]}) == 4 and rest["next"] is None
    assert len(me.get("/api/diary?month=2026-01")["entries"]) == 3


def test_earlier_episodes_are_counted_then_marked(me):
    assert me.post("/api/log", {"title": SHOW, "season": 2, "episode": 1})["missed"] == 3
    assert me.get(f"/api/titles/{SHOW}")["next"]["episode"] == 2
    assert me.post("/api/log", {"title": SHOW, "season": 2, "episode": 2, "previous": True})["missed"] == 0
    assert seen(me) == [1, 2, 3]
    show = me.get(f"/api/titles/{SHOW}")
    assert show["next"] is None and show["seen"] and len(show["entries"]) == 2  # episode 3 hasn't aired
    me.post("/api/log", {"title": SHOW, "season": 1, "episode": 9}, 400)
    me.post("/api/log", {"title": FILM, "season": 1, "episode": 1}, 400)


def test_unseen_asks_before_it_loses_something(me):
    entry = me.post("/api/log", {"title": SHOW, "season": 1, "episode": 1})["entry"]["id"]
    me.post("/api/seen", {"title": SHOW, "season": 1, "seen": True})
    me.post(f"/api/entries/{entry}", {"rating": 7})
    assert me.post("/api/seen", {"title": SHOW, "season": 1, "seen": False}, 409)["loses"] == 1
    assert seen(me) == [1, 2, 3]
    me.post("/api/seen", {"title": SHOW, "season": 1, "episode": 2, "seen": False})
    me.post("/api/seen", {"title": SHOW, "season": 1, "seen": False, "force": True})
    assert seen(me) == [] and me.get("/api/diary")["entries"] == []


def test_a_whole_season_stops_at_what_aired(me):
    me.post("/api/seen", {"title": SHOW, "season": 2, "seen": True})
    assert seen(me, 2) == [1, 2]


def test_home(me):
    me.post("/api/log", {"title": SHOW, "season": 1, "episode": 1})
    entry = me.post("/api/log", {"title": FILM})["entry"]["id"]
    me.post(f"/api/entries/{entry}", {"rating": 9})
    together = me.post("/api/lists", {"name": "Together"})["id"]
    me.post(f"/api/lists/{together}/titles", {"title": OTHER, "on": True})
    home = me.get("/api/home")
    assert [(n["episode"], n["left"], n["episode_title"]) for n in home["next"]] == [(2, 4, "S1E2")]
    reasons = {t["title"]["title"]: t["reason"] for t in home["tonight"]}
    assert reasons == {
        "Contact": {"type": "liked", "title": "Arrival"},
        "Perfect Days": {"type": "list", "name": "Together"},
    }


def test_ratings_of_shows_and_seasons(me):
    me.post(f"/api/titles/{SHOW}/rating", {"rating": 8})
    me.post(f"/api/titles/{SHOW}/rating", {"rating": 6, "season": 1})
    show = me.get(f"/api/titles/{SHOW}")
    assert (show["rating"], [s["rating"] for s in show["seasons"]]) == (8, [None, 6, None])
    me.post(f"/api/titles/{SHOW}/rating", {"rating": None})
    assert me.get(f"/api/titles/{SHOW}")["rating"] is None
    me.post(f"/api/titles/{FILM}/rating", {"rating": 5}, 400)
    assert len(me.get("/api/diary")["entries"]) == 2  # changed in place, not added again


def test_a_season_and_a_show_have_entries_of_their_own(me):
    me.post("/api/log", {"title": SHOW, "season": 1, "episode": 1})
    done = me.post("/api/log", {"title": SHOW, "season": 1, "date": "2026-01-05"})
    assert done["missed"] == 2 and not me.get(f"/api/titles/{SHOW}")["seen"]
    changes = {"rating": 9, "moods": ["🤯"], "note": "what an ending"}
    entry = me.post(f"/api/entries/{done['entry']['id']}", changes)
    assert (entry["season"], entry["episode"], entry["note"]) == (1, None, "what an ending")
    assert me.get(f"/api/titles/{SHOW}")["seasons"][1]["rating"] == 9
    again = me.post(f"/api/titles/{SHOW}/rating", {"rating": 7, "season": 1})["entry"]
    assert (again["id"], again["rating"], again["note"]) == (entry["id"], 7, "what an ending")
    whole = me.post("/api/log", {"title": SHOW, "previous": True})
    assert whole["entry"]["season"] is None and me.get(f"/api/titles/{SHOW}")["seen"]
    # taking the marks back leaves what was said about the season as a whole
    me.post("/api/seen", {"title": SHOW, "season": 1, "seen": False})
    assert (
        me.get(f"/api/titles/{SHOW}")["seasons"][1] | {"seen": 0}
        == me.get(f"/api/titles/{SHOW}")["seasons"][1]
    )
    assert len(me.get("/api/diary")["entries"]) == 2
    me.post("/api/log", {"title": SHOW, "season": 9}, 400)
    me.post("/api/log", {"title": FILM, "season": 1}, 400)


def test_clearing_stars_takes_the_rating_that_is_shown(me):
    old = me.post("/api/log", {"title": SHOW, "date": "2025-01-01"})["entry"]["id"]
    me.post(f"/api/entries/{old}", {"rating": 6})
    me.post("/api/log", {"title": SHOW})  # seen again, not rated
    assert me.get(f"/api/titles/{SHOW}")["rating"] == 6
    assert me.post(f"/api/titles/{SHOW}/rating", {"rating": None})["entry"]["id"] == old
    assert me.get(f"/api/titles/{SHOW}")["rating"] is None
    me.post(f"/api/titles/{SHOW}/rating", {"rating": None}, 400)
