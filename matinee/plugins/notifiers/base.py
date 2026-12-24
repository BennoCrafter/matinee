from matinee.plugins.core import Plugin


class Notifier(Plugin):
    kind = "notifier"

    def send(self, person: str, text: str) -> None:
        """Deliver one short text to a person of the household; raise ServiceError when that fails."""
        raise NotImplementedError
