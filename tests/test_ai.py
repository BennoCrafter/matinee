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
        return {"nonsense": True}

    monkeypatch.setattr(llm, "request", request)
    return asked


def test_it_lists_models_and_knows_what_they_are_for(me, web):
    home = me.post("/api/ai/models", {"part": "chat", "url": "http://home:11434"})
    assert [(m["name"], m["size"], m["chat"], m["embed"]) for m in home] == [("gemma-e", None, False, True), ("qwen", "9B", True, False)]  # fmt: skip
    cloud = me.post("/api/ai/models", {"part": "chat", "url": "https://cloud/v1", "key": "k"})
    assert [(m["name"], m["embed"]) for m in cloud] == [("gpt", False), ("text-embedding-3", True)]
    me.post("/api/ai/models", {"part": "chat", "url": ""}, 400)


def test_a_key_is_never_shown_or_sent_elsewhere(me, web):
    saved = me.post("/api/ai", {"chat": {"url": "https://cloud/v1", "key": "k-4711", "model": "gpt"}, "embed": {"url": "http://home:11434", "model": "gemma-e"}})  # fmt: skip
    assert saved["chat"] == {"url": "https://cloud/v1", "has_key": True, "model": "gpt"}
    assert "k-4711" not in str(saved) + str(me.get("/api/plugins"))
    me.post("/api/ai/models", {"part": "chat", "url": "https://cloud/v1/"})
    assert web[-1] == ("https://cloud/v1/models", "Bearer k-4711")
    me.post("/api/ai/models", {"part": "chat", "url": "https://evil/v1"})
    assert web[-1] == ("https://evil/v1/models", None)
    me.post("/api/ai/models", {"part": "embed", "url": "http://home:11434"})
    assert web[-1][1] is None
    moved = me.post("/api/ai", {"chat": {"url": "http://home:11434", "model": "qwen"}})
    assert moved["chat"]["has_key"] is False and moved["embed"]["model"] == "gemma-e"


def test_only_admins(me, web):
    me.post("/api/users", {"name": "Kim", "password": "longenough"})
    me.token = me.post("/api/login", {"name": "Kim", "password": "longenough"})["token"]
    me.get("/api/ai", 403)
    me.post("/api/ai", {"enabled": False}, 403)
