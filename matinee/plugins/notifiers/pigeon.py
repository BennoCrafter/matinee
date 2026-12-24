"""pigeon (https://github.com/BennoCrafter/pigeon): a Discord channel per person."""

import re

from matinee.net import request
from matinee.plugins.core import Option, register
from matinee.plugins.notifiers.base import Notifier


@register
class Pigeon(Notifier):
    name = "pigeon"
    label = "pigeon"
    description = "Sends notifications to Discord, one private channel per person."
    options = (
        Option("url", "Address", "As the matinee server reaches it, like http://host.docker.internal:8015.", env="PIGEON_URL", required=True),
    )  # fmt: skip

    def send(self, person: str, text: str) -> None:
        channel = "matinee-" + (re.sub(r"[^a-z0-9]+", "-", person.lower()).strip("-") or "someone")
        message = {"id_name": channel, "display_name": "matinee", "content": {"content": text}}
        request(self.opt("url").rstrip("/") + "/notify", message)

    def test(self) -> str:
        if not self.ready():
            raise ValueError("pigeon needs an address")
        self.send("test", "matinee can reach you here")
        return "Sent a test message to the channel matinee-test"
