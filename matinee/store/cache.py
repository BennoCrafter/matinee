"""Answers of other services, kept in SQLite. A stale answer beats none: it is used while the service is down."""

import json
import time
from collections.abc import Callable
from typing import Any

from matinee.net import ServiceError
from matinee.store.db import DB

RETRY = 60  # seconds before a service that just failed is asked again


class Cache:
    def __init__(self, db: DB) -> None:
        self.db = db
        self._failed: dict[str, tuple[float, str]] = {}

    def peek(self, key: str) -> Any:
        row = self.db.one("SELECT data FROM cache WHERE key = ?", key)
        return json.loads(row["data"]) if row else None

    def get(self, key: str, max_age: float, fetch: Callable[[], Any]) -> Any:
        row = self.db.one("SELECT data, at FROM cache WHERE key = ?", key)
        if row and row["at"] > time.time() - max_age:
            return json.loads(row["data"])
        until, why = self._failed.get(key, (0, ""))
        if until > time.time():
            if row:
                return json.loads(row["data"])
            raise ServiceError(why)
        try:
            data = fetch()
        except ServiceError as e:
            self._failed[key] = (time.time() + RETRY, str(e))
            if row:
                return json.loads(row["data"])
            raise
        self.db.run("REPLACE INTO cache VALUES (?, ?, ?)", key, json.dumps(data), int(time.time()))
        return data

    def forget(self, prefix: str = "") -> None:
        """After a plugin's settings changed: ask again, but keep old answers as a fallback."""
        self._failed.clear()
        self.db.run("UPDATE cache SET at = 0 WHERE substr(key, 1, ?) = ?", len(prefix), prefix)
