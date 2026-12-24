"""A language model for suggestions: Ollama, or anything with an OpenAI-compatible API."""

import json
import re

from matinee.net import ServiceError, request
from matinee.plugins.core import Option, Plugin, register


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
    )  # fmt: skip

    def usable(self) -> bool:
        return self.enabled() and self.ready()

    def _post(self, path: str, body: dict, timeout: float) -> dict:
        headers = {"Authorization": f"Bearer {self.opt('key')}"} if self.opt("key") else {}
        try:
            return request(f"{self.opt('url').rstrip('/')}/{path}", body, headers, timeout)
        except LookupError:
            raise ServiceError("The language model doesn't know this address or model") from None

    def _openai(self) -> bool:
        """Ollama's own API is the other one: only there thinking can be turned off, which takes a small server minutes."""
        return bool(re.search(r"/v\d", self.opt("url")))

    def ask(self, prompt: str | list[dict], schema: dict, timeout: float = 120) -> dict:
        """An answer in the form of the schema."""
        body: dict = {"model": self.opt("model"), "messages": prompt}
        if isinstance(prompt, str):
            body["messages"] = [{"role": "user", "content": prompt}]
        try:
            if self._openai():
                form = {"name": "answer", "strict": True, "schema": schema}
                body["response_format"] = {"type": "json_schema", "json_schema": form}
                text = self._post("chat/completions", body, timeout)["choices"][0]["message"]["content"]
            else:
                calm = {"num_ctx": 16384, "temperature": 0.4, "num_predict": 1500}
                body |= {
                    "think": False,
                    "stream": False,
                    "keep_alive": "10m",
                    "format": schema,
                    "options": calm,
                }
                text = self._post("api/chat", body, timeout)["message"]["content"]
            return json.loads(re.search(r"\{.*\}", text, re.S)[0])
        except (KeyError, IndexError, TypeError, ValueError):
            raise ServiceError("The language model gave no usable answer") from None

    def embed(self, texts: list[str], timeout: float = 120) -> list[list[float]]:
        body = {"model": self.opt("embed_model"), "input": texts}
        try:
            if self._openai():
                return [d["embedding"] for d in self._post("embeddings", body, timeout)["data"]]
            return self._post("api/embed", body, timeout)["embeddings"]
        except (KeyError, TypeError):
            raise ServiceError("The language model gave no usable answer") from None

    def models(self) -> list[str]:
        """What the server offers, for a list to pick from."""
        headers = {"Authorization": f"Bearer {self.opt('key')}"} if self.opt("key") else {}
        base = self.opt("url").rstrip("/")
        if self._openai():
            return sorted(m["id"] for m in request(f"{base}/models", headers=headers, timeout=10)["data"])
        return sorted(m["name"] for m in request(f"{base}/api/tags", headers=headers, timeout=10)["models"])

    def test(self) -> str:
        if not self.ready():
            raise ValueError("The language model needs an address and a model")
        schema = {"type": "object", "properties": {"ok": {"type": "boolean"}}, "required": ["ok"], "additionalProperties": False}  # fmt: skip
        self.ask('Answer with {"ok": true}', schema)
        if not self.opt("embed_model"):
            return f"{self.opt('model')} answered"
        self.embed(["test"])
        return f"{self.opt('model')} and {self.opt('embed_model')} answered"
