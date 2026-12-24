"""A language model for suggestions: Ollama, or anything with an OpenAI-compatible API."""

import json
import re
from typing import Any

from matinee.net import ServiceError, request
from matinee.plugins.core import Option, Plugin, register

PRESETS = [
    {"name": n, "label": label, "url": url, "needs_key": key, "key_url": key_url, "local": not key}
    for n, label, url, key, key_url in (
        ("ollama", "Ollama", "http://localhost:11434", False, None),
        ("lmstudio", "LM Studio", "http://localhost:1234/v1", False, None),
        ("openai", "OpenAI", "https://api.openai.com/v1", True, "https://platform.openai.com/api-keys"),
        ("openrouter", "OpenRouter", "https://openrouter.ai/api/v1", True, "https://openrouter.ai/keys"),
        ("mistral", "Mistral", "https://api.mistral.ai/v1", True, "https://console.mistral.ai/api-keys"),
        ("gemini", "Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai", True, "https://aistudio.google.com/apikey"),
    )
]  # fmt: skip


class Server:
    """An address that answers like Ollama or like OpenAI."""

    def __init__(self, url: str, key: str = "") -> None:
        self.url, self.key = url.strip().rstrip("/"), key
        # Ollama's own API rather than its OpenAI one: only there thinking can be turned off, which takes minutes
        self.openai = bool(re.search(r"/v\d", self.url))

    def post(self, path: str, body: dict | None, timeout: float) -> Any:
        headers = {"Authorization": f"Bearer {self.key}"} if self.key else {}
        try:
            return request(f"{self.url}/{path}", body, headers, timeout)
        except LookupError:
            raise ServiceError("The language model doesn't know this address or model") from None

    def models(self) -> list[dict]:
        """[{name, size, chat, embed}]: what it offers and what each is good for"""
        try:
            if self.openai:
                names = sorted(m["id"].removeprefix("models/") for m in self.post("models", None, 15)["data"])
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
    options = (
        Option("url", "Address", "Ollama: like http://host.docker.internal:11434. Others: the address of their OpenAI-compatible API, ending in /v1 or similar.", env="LLM_URL", required=True),
        Option("model", "Model", "The exact name, like qwen3.5:9b.", env="LLM_MODEL", required=True),
        Option("embed_model", "Model for search by meaning", "Lets the chat find titles by what they are about, like embeddinggemma. Empty: it only searches by facts and names.", env="LLM_EMBED_MODEL"),
        Option("key", "API key", "Ollama doesn't need one.", env="LLM_KEY", secret=True),
        Option("embed_url", "Address for search by meaning", "Only when another server does that.", env="LLM_EMBED_URL"),
        Option("embed_key", "API key for search by meaning", "", env="LLM_EMBED_KEY", secret=True),
    )  # fmt: skip

    def usable(self) -> bool:
        return self.enabled() and self.ready()

    def server(self) -> "Server":
        return Server(self.opt("url"), self.opt("key"))

    def embedder(self) -> "Server":
        """The key belongs to one address: never send it to the other."""
        return (
            Server(self.opt("embed_url"), self.opt("embed_key")) if self.opt("embed_url") else self.server()
        )

    def ask(self, prompt: str | list[dict], schema: dict, timeout: float = 120) -> dict:
        """An answer in the form of the schema."""
        body: dict = {"model": self.opt("model"), "messages": prompt}
        if isinstance(prompt, str):
            body["messages"] = [{"role": "user", "content": prompt}]
        try:
            if (server := self.server()).openai:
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
        body, server = {"model": self.opt("embed_model"), "input": texts}, self.embedder()
        try:
            if server.openai:
                return [d["embedding"] for d in server.post("embeddings", body, timeout)["data"]]
            return server.post("api/embed", body, timeout)["embeddings"]
        except (KeyError, TypeError):
            raise ServiceError("The language model gave no usable answer") from None

    def test(self) -> str:
        if not self.ready():
            raise ValueError("The language model needs an address and a model")
        schema = {"type": "object", "properties": {"ok": {"type": "boolean"}}, "required": ["ok"], "additionalProperties": False}  # fmt: skip
        self.ask('Answer with {"ok": true}', schema)
        if not self.opt("embed_model"):
            return f"{self.opt('model')} answered"
        self.embed(["test"])
        return f"{self.opt('model')} and {self.opt('embed_model')} answered"
