"""Settings for the language models: which providers are connected, and which model does what."""

from typing import Any

from matinee import catalog, plugins
from matinee.net import ServiceError
from matinee.plugins.services.llm import JOBS, PRESETS, Llm, Server, from_env


def _llm() -> Llm:
    return plugins.get("service", "llm")


def overview() -> dict:
    llm = _llm()
    saved = llm._saved().get("providers", {})
    return {
        "enabled": llm.enabled(),
        "timeout": llm.timeout(),
        "presets": PRESETS,
        "providers": [
            {"id": i, "url": p["url"], "has_key": bool(p["key"]), "removable": i in saved}
            for i, p in llm.providers().items()
        ],
        "jobs": {job: llm.job(job) for job in JOBS},
        "search": catalog.progress(),
    }


def models(provider: str) -> list[dict]:
    if provider not in _llm().providers():
        raise LookupError("This provider isn't connected anymore")
    return _llm().server(provider).models()


def connect(body: dict) -> dict:
    """Adds a provider or changes one, once it answers. A saved key only goes to the address it was saved with."""
    llm = _llm()
    known, i = llm.providers(), body.get("id")
    if i is not None and i not in known:
        raise LookupError("This provider isn't connected anymore")
    url = str(body.get("url") or "").strip().rstrip("/")
    if not url:
        raise ValueError("Enter an address first")
    key = body.get("key")
    if key is None and i is not None and known[i]["url"].rstrip("/") == url:
        key = known[i]["key"]
    server = Server(url, str(key or "").strip())
    server.models()
    config = llm._saved()
    saved = config.get("providers", {})
    i = i or str(max((int(n) for n in saved if n.isdigit()), default=0) + 1)
    plugins.write(llm.ref, config | {"providers": saved | {i: {"url": server.url, "key": server.key}}})
    return overview() | {"id": i}


def disconnect(provider: str) -> dict:
    llm = _llm()
    config = llm._saved()
    saved = {i: p for i, p in config.get("providers", {}).items() if i != provider}
    off = {"provider": "", "model": ""}
    jobs = {
        name: job if job["provider"] in from_env() | saved else off
        for name, job in config.get("jobs", {}).items()
    }
    plugins.write(llm.ref, config | {"providers": saved, "jobs": jobs})
    return overview()


def _job(given: Any) -> dict:
    provider, model = str(given.get("provider") or ""), str(given.get("model") or "").strip()
    if not model:
        return {"provider": "", "model": ""}
    if provider not in _llm().providers():
        raise LookupError("This provider isn't connected anymore")
    return {"provider": provider, "model": model}


def save(body: dict) -> dict:
    llm = _llm()
    config = llm._saved()
    if "enabled" in body:
        config["enabled"] = body["enabled"] is True
    if "timeout" in body:
        config["timeout"] = min(max(int(body["timeout"]), 10), 600)
    if jobs := body.get("jobs"):
        if not jobs.keys() <= set(JOBS):
            raise ValueError("Unknown part")
        config["jobs"] = config.get("jobs", {}) | {name: _job(job) for name, job in jobs.items()}
    plugins.write(llm.ref, config)
    return overview()


def test() -> str:
    try:
        return plugins.test("service.llm")
    except LookupError:
        raise ServiceError("The language model doesn't know this address or model") from None
