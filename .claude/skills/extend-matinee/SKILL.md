---
name: extend-matinee
description: Add or change a matinee plugin - a place to watch titles, an extra field on diary entries, a way to send notifications, or a service. Use when asked to connect matinee to something new or to add a field to entries.
---

Read `docs/plugins.md` and follow it. Then read the base class of the kind (`matinee/plugins/<kind>s/base.py`) and one
existing plugin next to it, and write yours the same way.

Done when:
- the module is in `BUILTINS` in `matinee/plugins/core.py`
- every option has a hint a non-developer understands
- new label, description and hints have a German translation in `web/` and `ios/`
- a test in `tests/` covers it without the network
- `venv/bin/python -m pytest -q`, `venv/bin/ruff check .`, `venv/bin/ruff format .` and `cd web && pnpm test` pass
