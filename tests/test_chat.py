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

    def chat(self, messages, tools=None, schema=None, timeout=0):
        heard.append((list(messages), tools, schema))
        step = script.pop(0)
        if isinstance(step, Exception):
            raise step
        if isinstance(step, tuple):
            return {
                "role": "assistant",
                "content": "",
                "tool_calls": [{"function": {"name": step[0], "arguments": step[1]}}],
            }
        return {"role": "assistant", "content": step if isinstance(step, str) else json.dumps(step)}

    monkeypatch.setattr(Llm, "chat", chat)
    monkeypatch.setattr(
        Llm,
        "embed",
        lambda self, texts, timeout=0: [
            [1.0, 0.1] if "Contact" in t or "aliens" in t else [0.1, 1.0] for t in texts
        ],
    )
    monkeypatch.setattr(catalog, "PAGES", {"movie": 1, "tv": 1})
    catalog._loaded.clear()
    me.post(
        "/api/plugins",
        {"ref": "service.llm", "options": {"url": "http://llm", "model": "m", "embed_model": "e"}},
    )
    return script, heard


def _last(messages):
    return [m for m in messages if m["role"] == "tool"][-1]


def talk(me, *messages, **more):
    body = {"messages": [{"role": "user", "text": m} if isinstance(m, str) else m for m in messages]}
    request = urllib.request.Request(
        me.base + "/api/chat", json.dumps(body).encode(), {"Authorization": f"Bearer {me.token}"}
    )
    with urllib.request.urlopen(request, timeout=20) as r:
        return [json.loads(line) for line in r]


def test_it_searches_shows_its_steps_and_only_names_what_it_found(me, model):
    script, heard = model
    catalog.build()
    assert me.get("/api/chat/status")["known"] == 2
    script += [
        ("find_titles", {"ideas": [], "description": "aliens"}),
        "found some",
        {
            "picks": [
                {"title": "Contact (1997)", "reason": "Aliens"},
                {"title": "Alien (1979)", "reason": "made up"},
            ],
            "text": "Schau das.",
        },
    ]
    lines = talk(me, "a film with aliens")
    search = [x for x in lines if x["type"] == "step" and x["tool"] == "find_titles"]
    assert [x["state"] for x in search] == ["running", "done"] and "aliens" in search[0]["text"]
    assert search[1]["found"] == 2 and search[1]["titles"][0]["title"] == "Contact"
    assert [(t["title"]["title"], t["reason"]) for t in lines[-1]["titles"]] == [("Contact", "Aliens")]
    assert [f["title"] for f in json.loads(_last(heard[1][0])["content"])] == ["Contact", "Perfect Days"]


def test_ideas_count_once_tmdb_knows_them(me, model):
    script, heard = model
    script += [
        ("find_titles", {"ideas": ["Contact", "A Film That Never Was"]}),
        "ok",
        {"picks": [], "text": "x"},
    ]
    talk(me, "something about aliens")
    assert [f["title"] for f in json.loads(_last(heard[1][0])["content"])] == ["Contact"]


def test_limits_and_seen_titles_are_enforced_by_code(me, model):
    script, heard = model
    me.post("/api/log", {"title": "movie-3"})
    search = ("find_titles", {"ideas": [], "kind": "movie", "keywords": ["space"]})
    script += [search, "ok", {"picks": [], "text": "x"}]
    talk(me, "something in space")
    assert [f["title"] for f in json.loads(_last(heard[1][0])["content"])] == ["Perfect Days"]
    script += [("find_titles", {"ideas": ["Contact"], "max_minutes": 300}), "nothing fits"]
    lines = talk(me, "etwas unter 90 Minuten")  # every film in the tests takes 100
    assert lines[-1] | {"seconds": 0} == {
        "type": "answer",
        "text": "nothing fits",
        "titles": [],
        "model": "m",
        "seconds": 0,
    }
    me.post("/api/me/settings", {"chat_seen": True})
    script += [search, "ok", {"picks": [], "text": "x"}]
    talk(me, "something in space")
    assert len(json.loads(_last(heard[-1][0])["content"])) == 2


def test_the_diary_and_the_note_follow_the_settings(me, model):
    script, heard = model
    script += ["hi", "hi"]
    talk(me, "hi")
    me.post("/api/me/settings", {"chat_diary": False, "chat_note": "no horror"})
    talk(me, "hi")
    assert "read_diary" in [t["name"] for t in heard[0][1]] and "read_diary" not in [
        t["name"] for t in heard[1][1]
    ]
    assert "What they thought" not in heard[1][0][0]["content"] and "no horror" in heard[1][0][0]["content"]


def test_it_never_changes_anything(me, model):
    script, heard = model
    script += [("log_watched", {"title": FILM}), "done"]
    talk(me, "I saw Arrival")
    assert me.get("/api/diary")["entries"] == []
    assert not [
        t for t in heard[0][1] if t["name"] in ("log_watched", "edit_entry", "mark_seen", "add_to_watchlist")
    ]


def test_failures_and_switches(me, model):
    script, _ = model
    script.append(ServiceError("llm can't be reached"))
    assert talk(me, "hi")[-1] == {"type": "error", "error": "llm can't be reached"}
    for bad in ([], "x", [{"role": "system", "text": "hi"}], [{"role": "user", "text": " "}]):
        me.post("/api/chat", {"messages": bad}, 400)
    me.post("/api/me/settings", {"chat": False})
    me.post("/api/chat", {"messages": [{"role": "user", "text": "hi"}]}, 400)


def test_length_limits():
    wishes = {
        "etwas unter 110 Minuten": 110,
        "max. 90 min": 90,
        "höchstens 2 Stunden": 120,
        "under 1.5 hours": 90,
        "bis 100 Minuten": 100,
        "lustig": None,
        "von 1990": None,
    }
    assert {w: longest(w) for w in wishes} == wishes
