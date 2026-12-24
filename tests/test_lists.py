import pytest
from conftest import FILM, OTHER, Client


@pytest.fixture
def jo(me) -> Client:
    me.post("/api/users", {"name": "Jo", "password": "popcorn-2"})
    jo = Client(me.base)
    jo.token = jo.post("/api/login", {"name": "Jo", "password": "popcorn-2"})["token"]
    return jo


def names(who: Client, at: str) -> list[str]:
    return [t["title"]["title"] for t in who.get(at)["titles"]]


def test_members_fill_a_list_and_only_its_creator_manages_it(me, jo):
    made = me.post("/api/lists", {"name": " Film club ", "members": [2]})
    at = f"/api/lists/{made['id']}"
    assert (made["name"], [p["name"] for p in made["people"]]) == ("Film club", ["Ben", "Jo"])
    jo.post(f"{at}/titles", {"title": FILM, "on": True})
    assert names(me, at) == ["Arrival"]
    assert me.get(f"/api/titles/{FILM}")["lists"] == [made["id"]]
    assert me.get("/api/watchlist") == []
    jo.post(at, {"name": "Mine now"}, 403)
    jo("DELETE", at, status=403)
    me.post(f"{at}/titles", {"title": FILM, "on": False})
    assert names(jo, at) == []
    me("DELETE", at)
    assert jo.get("/api/lists") == []


def test_others_see_a_list_only_when_it_is_shown_to_everyone(me, jo):
    at = f"/api/lists/{me.post('/api/lists', {'name': 'Mine'})['id']}"
    me.post(f"{at}/titles", {"title": OTHER, "on": True})
    assert jo.get("/api/lists") == []
    jo.get(at, 404)
    jo.post(f"{at}/titles", {"title": FILM, "on": True}, 404)
    me.post(at, {"public": True})
    assert [(x["name"], x["mine"], x["member"], x["count"]) for x in jo.get("/api/lists")] == [("Mine", False, False, 1)]  # fmt: skip
    assert names(jo, at) == ["Perfect Days"]
    assert jo.get(f"/api/titles/{OTHER}")["lists"] == []
    jo.post(f"{at}/titles", {"title": FILM, "on": True}, 403)


def test_what_a_list_is_made_of_is_checked(me):
    for bad in (
        {},
        {"name": " "},
        {"name": "x" * 61},
        {"name": "A", "members": [9]},
        {"name": "A", "members": 1},
    ):
        me.post("/api/lists", bad, 400)
    assert me.get("/api/lists") == []


def test_a_list_outlives_its_creator(me, jo):
    jo.post("/api/lists", {"name": "Alone"})
    kept = jo.post("/api/lists", {"name": "Both", "members": [1]})["id"]
    jo.post(f"/api/lists/{kept}/titles", {"title": FILM, "on": True})
    me("DELETE", "/api/users/2")
    assert [(x["name"], x["mine"], x["count"]) for x in me.get("/api/lists")] == [("Both", True, 1)]
