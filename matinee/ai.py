"""Settings for the language model: which server answers in the chat, and which one searches by meaning."""

from typing import Any

from matinee import catalog, plugins
from matinee.net import ServiceError
from matinee.plugins.services.llm import PRESETS, Server

PARTS = {"chat": ("url", "key", "model"), "embed": ("embed_url", "embed_key", "embed_model")}


def overview() -> dict:
    llm = plugins.get("service", "llm")
    out: dict[str, Any] = {"enabled": llm.enabled(), "presets": PRESETS}
    for part, (url, key, model) in PARTS.items():
        out[part] = {"url": llm.opt(url), "has_key": bool(llm.opt(key)), "model": llm.opt(model)}
    return out | {"search": catalog.progress()}


def _server(part: Any, given: Any) -> Server:
    """The address as typed. A saved key is only used for the address it was saved with."""
    if part not in PARTS or not isinstance(given, dict):
        raise ValueError("Unknown part")
    url, key, _ = PARTS[part]
    llm = plugins.get("service", "llm")
    address = str(given.get("url") or "").strip().rstrip("/")
    typed = str(given.get("key") or "").strip()
    same = address == llm.opt(url).rstrip("/") and given.get("key") is None
    return Server(address, llm.opt(key) if same else typed)


def models(body: dict) -> list[dict]:
    server = _server(body.get("part"), body)
    if not server.url:
        raise ValueError("Enter an address first")
    return server.models()


def save(body: dict) -> dict:
    options = {}
    for part, (url, key, model) in PARTS.items():
        if part in body:
            server = _server(part, body[part])
            if part == "chat" and not server.url:
                raise ValueError("Enter an address first")
            options |= {url: server.url, key: server.key, model: str(body[part].get("model") or "").strip()}
    llm = plugins.get("service", "llm")
    config = llm._saved() | options
    if "enabled" in body:
        config["enabled"] = body["enabled"] is True
    plugins.write("service.llm", config)
    return overview()


def test() -> str:
    try:
        return plugins.test("service.llm")
    except LookupError:
        raise ServiceError("The language model doesn't know this address or model") from None
