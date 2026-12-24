import json
import urllib.request

import pytest
from conftest import FILM

from matinee import catalog
from matinee.chat import longest
from matinee.net import ServiceError
from matinee.plugins.services.llm import Llm


@pytest.fixture
def model(me, monkeypatch):
    """A model that plays back a script and an embedding that only knows about space."""
    script, heard = [], []

    def ask(self, prompt, schema, timeout=0):
        heard.append((prompt[0]["content"], schema))
        step = script.pop(0)
        if isinstance(step, Exception):
            raise step
        return step

    def embed(self, texts, timeout=0):
        return [[1.0, 0.1] if "Contact" in t or "aliens" in t else [0.1, 1.0] for t in texts]

    monkeypatch.setattr(Llm, "ask", ask)
    monkeypatch.setattr(Llm, "embed", embed)
    monkeypatch.setattr(catalog, "PAGES", {"movie": 1, "tv": 1})
    catalog._loaded.clear()
    options = {"url": "http://llm", "model": "m", "embed_model": "e"}
    me.post("/api/plugins", {"ref": "service.llm", "options": options})
    return script, heard


def plan(intent="suggest", **more):
    return {
        "meaning": "what they want",
        "intent": intent,
        "ideas": [],
        "kind": "any",
        "max_minutes": 0,
    } | more


def final(*titles, text="Schau das."):
    return {"picks": [{"title": t, "reason": "fits"} for t in titles], "text": text}


def talk(me, *messages):
    body = {"messages": [{"role": "user", "text": m} for m in messages]}
    request = urllib.request.Request(me.base + "/api/chat", json.dumps(body).encode(), {"Authorization": f"Bearer {me.token}"})  # fmt: skip
    with urllib.request.urlopen(request, timeout=20) as r:
        return [json.loads(line) for line in r]


def offered(heard):
    """The titles the model could choose from, in order."""
    return heard[-1][1]["properties"]["picks"]["items"].get("properties", {}).get("title", {}).get("enum", [])


def test_it_searches_shows_its_steps_and_only_names_what_it_found(me, model):
    script, heard = model
    catalog.build()
    assert me.get("/api/chat/status")["known"] == 2
    script += [plan(description="aliens"), final("Contact (1997)", "Alien (1979)")]
    lines = talk(me, "a film with aliens")
    search = [x for x in lines if x["type"] == "step" and x["tool"] == "find_titles"]
    assert [x["state"] for x in search] == ["running", "done"] and "aliens" in search[0]["text"]
    assert search[1]["found"] == 2 and search[1]["titles"][0]["title"] == "Contact"
    assert [t["title"]["title"] for t in lines[-1]["titles"]] == ["Contact"]
    assert offered(heard) == ["Contact (1997)", "Perfect Days (2023)"]


def test_ideas_count_once_tmdb_knows_them(me, model):
    script, heard = model
    script += [plan(ideas=["Contact", "A Film That Never Was"]), final()]
    talk(me, "something about aliens")
    assert offered(heard) == ["Contact (1997)"]


def test_limits_and_seen_titles_are_enforced_by_code(me, model):
    script, heard = model
    me.post("/api/log", {"title": "movie-3"})
    space = plan(kind="movie", keywords=["space"])
    script += [space, final()]
    talk(me, "something in space")
    assert offered(heard) == ["Perfect Days (2023)"]
    script += [plan(ideas=["Contact"], max_minutes=300), final(text="nothing fits")]
    lines = talk(me, "etwas unter 90 Minuten")  # every film in the tests takes 100
    assert offered(heard) == [] and lines[-1]["text"] == "nothing fits" and lines[-1]["titles"] == []
    me.post("/api/me/settings", {"chat_seen": True})
    script += [space, final()]
    talk(me, "something in space")
    assert len(offered(heard)) == 2


def test_questions_about_the_person_use_their_data_if_allowed(me, model):
    script, heard = model
    me.post("/api/log", {"title": FILM})
    script += [plan("diary"), final("Arrival")]
    assert [t["title"]["id"] for t in talk(me, "what did I see?")[-1]["titles"]] == [FILM]
    me.post("/api/me/settings", {"chat_diary": False, "chat_note": "no horror"})
    script += [plan("talk"), {"text": "hi"}]
    assert talk(me, "hi")[-1]["text"] == "hi"
    prompt, schema = heard[2]
    assert "diary" not in schema["properties"]["intent"]["enum"]
    assert "What they thought" not in prompt and "no horror" in prompt


def test_failures_and_switches(me, model):
    script, _ = model
    script.append(ServiceError("llm can't be reached"))
    assert talk(me, "hi")[-1] == {"type": "error", "error": "llm can't be reached"}
    for bad in ([], "x", [{"role": "system", "text": "hi"}], [{"role": "user", "text": " "}]):
        me.post("/api/chat", {"messages": bad}, 400)
    me.post("/api/me/settings", {"chat": False})
    me.post("/api/chat", {"messages": [{"role": "user", "text": "hi"}]}, 400)


def test_length_limits():
    wishes = {"etwas unter 110 Minuten": 110, "max. 90 min": 90, "höchstens 2 Stunden": 120, "under 1.5 hours": 90, "bis 100 Minuten": 100, "lustig": None, "von 1990": None}  # fmt: skip
    assert {w: longest(w) for w in wishes} == wishes
