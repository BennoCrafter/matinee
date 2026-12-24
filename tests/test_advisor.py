import time

from conftest import FILM, OTHER

from matinee.advisor import longest
from matinee.net import ServiceError
from matinee.plugins.services.llm import Llm


def wait(me, done):
    deadline = time.monotonic() + 5
    while not done(tonight := me.get("/api/home")["tonight"]):
        assert time.monotonic() < deadline, tonight
    return tonight


def test_the_model_only_picks_from_what_the_rules_found(me, monkeypatch):
    prompts = []

    def ask(self, prompt, schema, timeout=0):
        prompts.append(prompt)
        return {
            "picks": [
                {"title": "Nope", "reason": "made up"},
                {"title": "Perfect Days", "reason": "Weil es passt"},
                {"title": "Perfect Days", "reason": "twice"},
            ]
        }

    monkeypatch.setattr(Llm, "ask", ask)
    entry = me.post("/api/log", {"title": FILM})["entry"]["id"]
    me.post(f"/api/entries/{entry}", {"rating": 9, "note": "a secret"})
    me.post("/api/watchlist", {"title": OTHER, "on": True})
    assert me.get("/api/meta")["llm"] is False and {
        t["reason"]["type"] for t in me.get("/api/home")["tonight"]
    } == {"liked", "listed"}
    me.get("/api/tonight?wish=funny", 400)
    me.post("/api/plugins", {"ref": "service.llm", "options": {"url": "http://llm", "model": "m"}})
    tonight = wait(me, lambda t: t[0]["reason"]["type"] == "text")
    assert [t["reason"]["text"] for t in tonight] == ["Weil es passt"]
    assert len(prompts) == 1 and "Arrival: 9" in prompts[0] and "secret" not in prompts[0]
    assert len(me.get("/api/tonight?wish=funny")) == 1 and '"funny"' in prompts[1]
    me.post("/api/me/settings", {"ai": False})
    assert {t["reason"]["type"] for t in me.get("/api/home")["tonight"]} == {"liked", "listed"}


def test_a_broken_model_leaves_the_rules(me, monkeypatch):
    calls = []

    def ask(self, *_):
        calls.append(1)
        raise ServiceError("llm can't be reached")

    monkeypatch.setattr(Llm, "ask", ask)
    me.post("/api/watchlist", {"title": OTHER, "on": True})
    me.post("/api/plugins", {"ref": "service.llm", "options": {"url": "http://llm", "model": "m"}})
    for _ in range(3):
        assert me.get("/api/home")["tonight"][0]["reason"] == {"type": "listed"}
        time.sleep(0)
    assert len(calls) == 1
    me.get("/api/tonight?wish=funny", 502)


def test_length_limits():
    wishes = {"etwas unter 110 Minuten": 110, "max. 90 min": 90, "höchstens 2 Stunden": 120, "under 1.5 hours": 90, "bis 100 Minuten": 100, "lustig": None, "von 1990": None}  # fmt: skip
    assert {w: longest(w) for w in wishes} == wishes
