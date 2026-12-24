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
        "Picks better suggestions and answers wishes like \"something funny under 100 minutes\". It gets titles, "
        "ratings and moods, never notes or names. Without it matinee suggests by simple rules."
    )  # fmt: skip
    options = (
        Option("url", "Address", "Ollama: like http://host.docker.internal:11434. Others: the address of their OpenAI-compatible API, ending in /v1 or similar.", env="LLM_URL", required=True),
        Option("model", "Model", "The exact name, like qwen3.5:9b.", env="LLM_MODEL", required=True),
        Option("key", "API key", "Ollama doesn't need one.", env="LLM_KEY", secret=True),
    )  # fmt: skip

    def usable(self) -> bool:
        return self.enabled() and self.ready()

    def ask(self, prompt: str, schema: dict, timeout: float = 120) -> dict:
        url = self.opt("url").rstrip("/")
        body = {"model": self.opt("model"), "messages": [{"role": "user", "content": prompt}]}
        headers = {"Authorization": f"Bearer {self.opt('key')}"} if self.opt("key") else {}
        try:
            if re.search(r"/v\d", url):
                form = {
                    "type": "json_schema",
                    "json_schema": {"name": "answer", "strict": True, "schema": schema},
                }
                r = request(f"{url}/chat/completions", body | {"response_format": form}, headers, timeout)
                text = r["choices"][0]["message"]["content"]
            else:  # Ollama's own API: only there thinking can be turned off, which takes a small server minutes
                more = {"think": False, "format": schema, "stream": False, "keep_alive": "10m"}
                text = request(f"{url}/api/chat", body | more, headers, timeout)["message"]["content"]
            return json.loads(re.search(r"\{.*\}", text, re.S)[0])
        except LookupError:
            raise ServiceError("The language model doesn't know this address or model") from None
        except (TypeError, ValueError):
            raise ServiceError("The language model gave no usable answer") from None

    def test(self) -> str:
        if not self.ready():
            raise ValueError("The language model needs an address and a model")
        schema = {"type": "object", "properties": {"ok": {"type": "boolean"}}, "required": ["ok"], "additionalProperties": False}  # fmt: skip
        self.ask('Answer with {"ok": true}', schema)
        return f"{self.opt('model')} answered"
