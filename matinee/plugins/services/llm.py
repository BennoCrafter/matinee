"""A language model for suggestions: Ollama, or anything with an OpenAI-compatible API."""

import json
import os
import re
from typing import Any

from matinee.net import ServiceError, request
from matinee.plugins.core import Plugin, register

PRESETS = [
    {"name": n, "label": label, "url": url, "needs_key": key, "key_url": key_url, "local": not key}
    for n, label, url, key, key_url in (
        ("ollama", "Ollama", "http://localhost:11434", False, None),
        ("lmstudio", "LM Studio", "http://localhost:1234/v1", False, None),
        ("anthropic", "Claude", "https://api.anthropic.com/v1", True, "https://platform.claude.com/settings/keys"),
        ("openai", "OpenAI", "https://api.openai.com/v1", True, "https://platform.openai.com/api-keys"),
        ("openrouter", "OpenRouter", "https://openrouter.ai/api/v1", True, "https://openrouter.ai/keys"),
        ("mistral", "Mistral", "https://api.mistral.ai/v1", True, "https://console.mistral.ai/api-keys"),
        ("gemini", "Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai", True, "https://aistudio.google.com/apikey"),
    )
]  # fmt: skip

JOBS = ("chat", "picks", "embed")  # answers in the chat, picks the suggestions, searches by meaning


def from_env() -> dict[str, dict]:
    found = {
        "env": {"url": os.environ.get("LLM_URL", ""), "key": os.environ.get("LLM_KEY", "")},
        "env2": {"url": os.environ.get("LLM_EMBED_URL", ""), "key": os.environ.get("LLM_EMBED_KEY", "")},
    }
    return {name: p for name, p in found.items() if p["url"]}


class Server:
    """An address that answers like Ollama or like OpenAI."""

    def __init__(self, url: str, key: str = "") -> None:
        self.url, self.key = url.strip().rstrip("/"), key
        # Ollama's own API rather than its OpenAI one: only there thinking can be turned off, which takes minutes
        self.openai = bool(re.search(r"/v\d", self.url))
        self.anthropic = "://api.anthropic.com/" in self.url

    def post(self, path: str, body: dict | None, timeout: float) -> Any:
        headers = {"Authorization": f"Bearer {self.key}"} if self.key else {}
        if self.anthropic:
            headers["anthropic-version"] = "2023-06-01"
        try:
            return request(f"{self.url}/{path}", body, headers, timeout)
        except LookupError:
            raise ServiceError("The language model doesn't know this address or model") from None

    def models(self) -> list[dict]:
        """[{name, size, chat, embed}]: what it offers and what each is good for"""
        try:
            if self.openai:
                path = "models?limit=1000" if self.anthropic else "models"  # it sends 20 otherwise
                names = sorted(m["id"].removeprefix("models/") for m in self.post(path, None, 15)["data"])
                return [{"name": n, "size": None, "chat": not (e := "embed" in n.lower()), "embed": e} for n in names]  # fmt: skip
            out = []
            for m in self.post("api/tags", None, 15)["models"]:
                can = self.post("api/show", {"model": m["name"]}, 15).get("capabilities") or ["completion"]
                size = (m.get("details") or {}).get("parameter_size") or None
                out.append({"name": m["name"], "size": size, "chat": "completion" in can, "embed": "embedding" in can})  # fmt: skip
            return sorted(out, key=lambda m: m["name"])
        except (KeyError, TypeError, AttributeError):
            raise ServiceError("This address doesn't answer like a language model server") from None


@register
class Llm(Plugin):
    kind = "service"
    name = "llm"
    label = "Language model"
    description = (
        "Powers the chat and picks better suggestions. For suggestions it gets titles, ratings and moods; in the chat "
        "it can read the whole diary, with notes, of whoever is asking. A model on your own server keeps that at home."
    )  # fmt: skip

    def providers(self) -> dict[str, dict]:
        """{id: {url, key}}, those from the environment first. A saved one with the same id wins."""
        return from_env() | self._saved().get("providers", {})

    def job(self, name: str) -> dict:
        """{provider, model} as chosen; both are empty when it's off, or for "picks" when it goes along with the chat."""
        env = {
            "chat": {"provider": "env", "model": os.environ.get("LLM_MODEL", "")},
            "embed": {
                "provider": "env2" if "env2" in from_env() else "env",
                "model": os.environ.get("LLM_EMBED_MODEL", ""),
            },
        }
        job = self._saved().get("jobs", {}).get(name) or env.get(name)
        return job if job and job["model"] and job["provider"] in self.providers() else {"provider": "", "model": ""}  # fmt: skip

    def _doing(self, name: str) -> dict:
        job = self.job(name)
        return self.job("chat") if name == "picks" and not job["model"] else job

    def model(self, job: str) -> str:
        return self._doing(job)["model"]

    def server(self, provider: str) -> Server:
        found = self.providers()[provider]
        return Server(found["url"], found["key"])

    def timeout(self) -> int:
        return self._saved().get("timeout", 120)

    def ready(self) -> bool:
        return bool(self.model("chat"))

    def usable(self) -> bool:
        return self.enabled() and self.ready()

    def ask(self, prompt: str | list[dict], schema: dict, job: str = "chat") -> dict:
        """An answer in the form of the schema."""
        doing, timeout = self._doing(job), self.timeout()
        body: dict = {"model": doing["model"], "messages": prompt}
        if isinstance(prompt, str):
            body["messages"] = [{"role": "user", "content": prompt}]
        try:
            if (server := self.server(doing["provider"])).openai:
                form = {"name": "answer", "strict": True, "schema": schema}
                body["response_format"] = {"type": "json_schema", "json_schema": form}
                text = server.post("chat/completions", body, timeout)["choices"][0]["message"]["content"]
            else:
                calm = {"num_ctx": 16384, "temperature": 0.4, "num_predict": 1500}
                body |= {
                    "think": False,
                    "stream": False,
                    "keep_alive": "10m",
                    "format": schema,
                    "options": calm,
                }
                text = server.post("api/chat", body, timeout)["message"]["content"]
            return json.loads(re.search(r"\{.*\}", text, re.S)[0])
        except (KeyError, IndexError, TypeError, ValueError):
            raise ServiceError("The language model gave no usable answer") from None

    def embed(self, texts: list[str], timeout: float = 120) -> list[list[float]]:
        job = self.job("embed")
        body, server = {"model": job["model"], "input": texts}, self.server(job["provider"])
        try:
            if server.openai:
                return [d["embedding"] for d in server.post("embeddings", body, timeout)["data"]]
            return server.post("api/embed", body, timeout)["embeddings"]
        except (KeyError, TypeError):
            raise ServiceError("The language model gave no usable answer") from None

    def test(self) -> str:
        if not self.ready():
            raise ValueError("Choose a model for the chat first")
        schema = {"type": "object", "properties": {"ok": {"type": "boolean"}}, "required": ["ok"], "additionalProperties": False}  # fmt: skip
        self.ask('Answer with {"ok": true}', schema)
        if self.job("picks")["model"]:
            self.ask('Answer with {"ok": true}', schema, "picks")
        if self.job("embed")["model"]:
            self.embed(["test"])
        names = ", ".join(dict.fromkeys(filter(None, (self.model(j) for j in JOBS))))
        return f"{names} answered"
