"""One stdlib HTTP helper for every service client."""

import json
import urllib.error
import urllib.parse
import urllib.request
from typing import Any


class ServiceError(Exception):
    """A service behind matinee failed. The text is safe to show: it never holds a URL with a key in it."""


def request(
    url: str, data: object = None, headers: dict[str, str] | None = None, timeout: float = 15, raw=False
) -> Any:
    """GET, or POST JSON when data is given. Returns parsed JSON, or bytes with raw=True."""
    if urllib.parse.urlparse(url).scheme not in ("http", "https"):
        raise ServiceError("The address must start with http:// or https://")
    host = urllib.parse.urlparse(url).hostname
    headers = {"User-Agent": "matinee", **(headers or {})}
    body = None
    if data is not None:
        body = json.dumps(data).encode()
        headers["Content-Type"] = "application/json"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, body, headers), timeout=timeout) as r:
            content = r.read()
        return content if raw else json.loads(content or "null")
    except urllib.error.HTTPError as e:
        if e.code == 404:
            raise LookupError("Not found") from None
        if e.code in (401, 403):
            raise ServiceError(f"{host} refused the key or login") from None
        raise ServiceError(f"{host} answered with error {e.code}") from None
    except (OSError, ValueError):
        raise ServiceError(f"{host} can't be reached") from None
