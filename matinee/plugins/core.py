"""What every plugin shares: options, the registry and saved settings. How to add one: docs/plugins.md"""

import importlib
import json
import os
from dataclasses import dataclass
from typing import Any, ClassVar

from matinee import app

BUILTINS = (
    "matinee.plugins.services.tmdb",
    "matinee.plugins.services.justwatch",
    "matinee.plugins.services.llm",
    "matinee.plugins.sources.jellyfin",
    "matinee.plugins.sources.streaming",
    "matinee.plugins.sources.magpie",
    "matinee.plugins.fields.who",
    "matinee.plugins.fields.where",
    "matinee.plugins.notifiers.pigeon",
)


@dataclass(frozen=True)
class Option:
    """A text setting of a plugin. Label and hint are what an admin reads in Settings."""

    key: str
    label: str
    hint: str = ""
    default: str = ""
    env: str = ""  # an environment variable that sets the value until someone saves another one
    secret: bool = False  # never sent to a client
    required: bool = False


class Plugin:
    kind: ClassVar[str] = ""  # service, source, field or notifier
    name: ClassVar[str] = ""  # unique within its kind
    label: ClassVar[str] = ""
    description: ClassVar[str] = ""
    options: ClassVar[tuple[Option, ...]] = ()
    switchable: ClassVar[bool] = True

    def __init__(self, draft: dict | None = None) -> None:
        self._draft = draft or {}  # unsaved values, for test()

    @property
    def ref(self) -> str:
        return f"{self.kind}.{self.name}"

    def _saved(self) -> dict:
        row = app.db.one("SELECT config FROM plugins WHERE ref = ?", self.ref)
        return json.loads(row["config"]) if row else {}

    def opt(self, key: str) -> str:
        o = next(o for o in self.options if o.key == key)
        return self._draft.get(key) or self._saved().get(key) or os.environ.get(o.env, "") or o.default

    def enabled(self) -> bool:
        return not self.switchable or self._saved().get("enabled", True)

    def ready(self) -> bool:
        return all(self.opt(o.key) for o in self.options if o.required)

    def test(self) -> str:
        """Ask the service; one sentence about what answered, or raise with what's wrong."""
        raise ValueError("This plugin has nothing to test")


_registry: dict[str, dict[str, type[Plugin]]] = {}
_changes = 0


def register(cls: type[Plugin]) -> type[Plugin]:
    _registry.setdefault(cls.kind, {})[cls.name] = cls
    return cls


def registry() -> dict[str, dict[str, type[Plugin]]]:
    """{kind: {name: class}}, in the order of BUILTINS, whatever got imported first."""
    for module in BUILTINS:
        importlib.import_module(module)
    return {
        kind: dict(sorted(group.items(), key=lambda kv: BUILTINS.index(kv[1].__module__)))
        for kind, group in _registry.items()
    }


def get(kind: str, name: str, draft: dict | None = None) -> Any:
    return registry()[kind][name](draft)


def active(kind: str) -> list[Any]:
    return [p for p in (cls() for cls in registry()[kind].values()) if p.enabled()]


def catalog() -> list[dict]:
    """Every plugin with its options, for an admin's Settings."""
    out = []
    for group in registry().values():
        for p in (cls() for cls in group.values()):
            options = [
                {"key": o.key, "label": o.label, "hint": o.hint, "secret": o.secret}
                | {"value": "" if o.secret else p.opt(o.key), "set": bool(p.opt(o.key))}
                for o in p.options
            ]
            shown = {"ref": p.ref, "label": p.label, "description": p.description}
            out.append(shown | {"switchable": p.switchable, "enabled": p.enabled(), "options": options})
    return out


def _find(ref: Any, draft: dict | None = None) -> Any:
    kind, _, name = str(ref).partition(".")
    if name not in registry().get(kind, {}):
        raise ValueError("Unknown plugin")
    return get(kind, name, draft)


def _clean(p: Plugin, options: Any) -> dict:
    keys = {o.key: o for o in p.options}
    if not isinstance(options, dict) or not options.keys() <= keys.keys():
        raise ValueError("Unknown option")
    values = {k: str(v or "").strip() for k, v in options.items()}
    return {
        k: v for k, v in values.items() if v or not keys[k].secret
    }  # an empty secret keeps the stored one


def save(ref: Any, enabled: Any = None, options: Any = None) -> list[dict]:
    p = _find(ref)
    config = p._saved() | _clean(p, options or {})
    if enabled is not None and p.switchable:
        config["enabled"] = bool(enabled)
    write(p.ref, config)
    return catalog()


def write(ref: str, config: dict) -> None:
    app.db.run("REPLACE INTO plugins VALUES (?, ?)", ref, json.dumps(config))
    app.cache.forget()
    global _changes
    _changes += 1


def changes() -> int:
    """How often settings were saved since the start; the background jobs watch it."""
    return _changes


def test(ref: Any, options: Any = None) -> str:
    return _find(ref, _clean(_find(ref), options or {})).test()
