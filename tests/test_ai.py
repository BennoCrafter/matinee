import pytest

from matinee.plugins.services import llm


@pytest.fixture
def web(monkeypatch):
    """Two servers: Ollama at home and an OpenAI-compatible one that wants a key."""
    asked = []

    def request(url, data=None, headers=None, timeout=0):
        asked.append((url, (headers or {}).get("Authorization")))
        if url.endswith("/api/tags"):
            return {"models": [{"name": "qwen", "details": {"parameter_size": "9B"}}, {"name": "gemma-e"}]}
        if url.endswith("/api/show"):
            return {"capabilities": ["embedding"] if data["model"] == "gemma-e" else ["completion", "tools"]}
        if url.endswith("/v1/models"):
            return {"data": [{"id": "gpt"}, {"id": "text-embedding-3"}]}
        if url.endswith("/api/chat"):
            return {"message": {"content": '{"ok": true}'}}
        if url.endswith("/embeddings"):
            return {"data": [{"embedding": [1.0]}]}
        return {"nonsense": True}

    monkeypatch.setattr(llm, "request", request)
    return asked


def connect(me, url, status=200, **more):
    return me.post("/api/ai/providers", {"url": url, **more}, status)


def test_providers_are_connected_once_and_say_what_their_models_are_for(me, web):
    assert connect(me, "http://home:11434")["id"] == "1"
    assert connect(me, "https://cloud/v1", key="k")["id"] == "2"
    home, cloud = (me.get(f"/api/ai/providers/{i}/models") for i in (1, 2))
    assert [(m["name"], m["size"], m["chat"], m["embed"]) for m in home] == [("gemma-e", None, False, True), ("qwen", "9B", True, False)]  # fmt: skip
    assert [(m["name"], m["embed"]) for m in cloud] == [("gpt", False), ("text-embedding-3", True)]
    connect(me, "", 400)
    connect(me, "https://cloud/v2", 502)  # doesn't answer like one, so it isn't saved
    assert len(me.get("/api/ai")["providers"]) == 2


def test_every_job_has_its_own_model(me, web):
    connect(me, "http://home:11434")
    connect(me, "https://cloud/v1", key="k")
    assert me.get("/api/meta")["llm"] is False
    chat, embed = {"provider": "1", "model": "qwen"}, {"provider": "2", "model": "text-embedding-3"}
    jobs = me.post("/api/ai", {"jobs": {"chat": chat, "embed": embed}})["jobs"]
    assert jobs == {"chat": chat, "embed": embed, "picks": {"provider": "", "model": ""}}
    model = llm.Llm()
    assert me.get("/api/meta")["llm"] is True and model.model("picks") == "qwen"
    assert me.post("/api/ai/test")["text"] == "qwen, text-embedding-3 answered"
    assert web[-1] == ("https://cloud/v1/embeddings", "Bearer k")
    me.post("/api/ai", {"jobs": {"picks": {"provider": "2", "model": "gpt"}}, "timeout": 5})
    assert model.model("picks") == "gpt" and model.model("chat") == "qwen" and model.timeout() == 10
    after = me("DELETE", "/api/ai/providers/2")["jobs"]
    assert after["chat"] == chat and not after["embed"]["model"] and model.model("picks") == "qwen"
    me.post("/api/ai", {"jobs": {"chat": {"provider": "2", "model": "gpt"}}}, 404)


def test_a_key_is_never_shown_or_sent_elsewhere(me, web):
    saved = connect(me, "https://cloud/v1", key="k-4711")
    assert saved["providers"] == [{"id": "1", "url": "https://cloud/v1", "has_key": True, "removable": True}]
    assert "k-4711" not in str(saved) + str(me.get("/api/plugins"))
    connect(me, "https://cloud/v1/", id="1")
    assert web[-1] == ("https://cloud/v1/models", "Bearer k-4711")
    assert connect(me, "https://evil/v1", id="1")["providers"][0]["has_key"] is False
    assert web[-1] == ("https://evil/v1/models", None)


def test_the_environment_is_a_provider_too(me, web, monkeypatch):
    for name, value in {"URL": "http://home:11434", "MODEL": "qwen", "EMBED_MODEL": "gemma-e"}.items():
        monkeypatch.setenv(f"LLM_{name}", value)
    ai = me.get("/api/ai")
    assert ai["providers"] == [
        {"id": "env", "url": "http://home:11434", "has_key": False, "removable": False}
    ]
    assert ai["jobs"]["chat"] == {"provider": "env", "model": "qwen"}
    off = me.post("/api/ai", {"jobs": {"embed": {"provider": "", "model": ""}}})["jobs"]
    assert not off["embed"]["model"] and off["chat"]["model"] == "qwen"


def test_only_admins(me, web):
    me.post("/api/users", {"name": "Kim", "password": "longenough"})
    me.token = me.post("/api/login", {"name": "Kim", "password": "longenough"})["token"]
    me.get("/api/ai", 403)
    me.post("/api/ai", {"enabled": False}, 403)
