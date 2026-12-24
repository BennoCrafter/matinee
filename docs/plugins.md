# Plugins

A plugin is a class in `matinee/plugins/`, one file each. There are four kinds:

| Kind | Folder | You write | Examples |
|---|---|---|---|
| source | `sources/` | `find(data, settings, deep)`: ways to watch a title | jellyfin, streaming, magpie |
| field | `fields/` | only a name and a label: an extra text field on every entry | who, where |
| notifier | `notifiers/` | `send(person, text)` | pigeon |
| service | `services/` | functions other code calls | tmdb, justwatch |

## A new field

```python
# matinee/plugins/fields/snack.py
from matinee.plugins.core import register
from matinee.plugins.fields.base import Field


@register
class Snack(Field):
    name = "snack"
    label = "Snack"
    description = "What you ate."
```

Add `"matinee.plugins.fields.snack"` to `BUILTINS` in `core.py`. Web and iPhone draw the field by themselves and
suggest earlier values. Add the German label to `web/`'s dictionary and `ios/`'s string catalog. `name` is stored in
every entry: never rename it.

## A new source

- `find` gets a title as `tmdb._fetch_title` builds it and returns `offer(...)`s, best first.
- With `deep=False` it is asked for every poster in a list. Go through `app.cache.get(key, seconds, fetch)`.
- Raise `ServiceError` when the service fails. The title still shows, without your offers.
- `mine=True` means the person can press play right now.
- It shows up in everyone's "where to look first", at the end.

## Options

`options` is a tuple of `Option`. Every value is text. Mark keys and passwords `secret`, and what the plugin can't work
without `required`: `ready()` then stays false and the plugin isn't asked. Give anything that talks to a service a
`test()` that returns one sentence.

Only use `matinee.net.request` for HTTP: its errors never contain the address, which may hold a key.

## Test

Fake the network in `tests/`, as `test_watch.py` does, and go through the HTTP API.
