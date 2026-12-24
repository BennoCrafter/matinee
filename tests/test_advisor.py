import time
from datetime import datetime, timedelta

from conftest import FILM, OTHER

from matinee import advisor, app, home
from matinee.library import View
from matinee.net import ServiceError
from matinee.plugins.services.llm import Llm
from matinee.store import users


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
    me.post("/api/plugins", {"ref": "service.llm", "options": {"url": "http://llm", "model": "m"}})
    tonight = wait(me, lambda t: t[0]["reason"]["type"] == "text")
    assert [t["reason"]["text"] for t in tonight] == ["Weil es passt"]
    assert len(prompts) == 1 and "Arrival: 9" in prompts[0] and "secret" not in prompts[0]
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


def test_new_picks_come_at_the_set_time_or_when_asked_for(me, monkeypatch):
    prompts = []

    def ask(self, prompt, schema, timeout=0):
        prompts.append(prompt)
        return {"picks": [{"title": "Perfect Days", "reason": f"Nr. {len(prompts)}"}]}

    def text():
        return me.get("/api/home")["tonight"][0]["reason"].get("text")

    monkeypatch.setattr(Llm, "ask", ask)
    me.post("/api/watchlist", {"title": OTHER, "on": True})
    me.post("/api/home/tonight", {}, 400)
    assert me.get("/api/home")["can_choose"] is False
    me.post("/api/plugins", {"ref": "service.llm", "options": {"url": "http://llm", "model": "m"}})
    wait(me, lambda t: t[0]["reason"].get("text") == "Nr. 1")
    home.choose_on_time()
    assert text() == "Nr. 1"
    view = View(users.get(1))
    now = datetime.now().replace(hour=12, minute=0)
    me.post("/api/me/settings", {"ai_at": "17:00"})
    app.db.run("UPDATE cache SET data = json_set(data, '$.at', ?) WHERE key = 'tonight:1'", now.isoformat())
    view = View(users.get(1))
    assert not advisor.due(view, now.replace(hour=16, minute=59)) and advisor.due(view, now.replace(hour=17))
    assert not advisor.due(view, now + timedelta(minutes=1))
    app.db.run("UPDATE cache SET data = json_set(data, '$.at', '2026-01-01') WHERE key = 'tonight:1'")
    home.choose_on_time()
    assert text() == "Nr. 2"
    again = me.post("/api/home/tonight", {})
    assert again["can_choose"] and again["tonight"][0]["reason"]["text"] == "Nr. 3" and len(prompts) == 3
    me.post("/api/me/settings", {"ai_at": "25:00"}, 400)
