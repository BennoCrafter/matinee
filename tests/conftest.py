"""A fresh matinee per test, behind its real HTTP server, with TMDB and the other services faked."""

import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import pytest

from matinee import app, plugins
from matinee.api.server import Handler
from matinee.net import ServiceError
from matinee.plugins.services import justwatch, tmdb

SHOW, FILM, OTHER = "tv-1", "movie-1", "movie-2"
PROVIDERS = [(8, "Netflix"), (1796, "Netflix Standard with Ads"), (337, "Disney Plus"), (2, "Apple TV Store")]


def _film(n: int, name: str, year: int, **more) -> dict:
    return {
        "id": n, "title": name, "original_title": name, "original_language": "en", "release_date": f"{year}-01-01",
        "poster_path": f"/poster{n:06}.jpg", "backdrop_path": None, "genres": [{"id": 1, "name": "Drama"}], "genre_ids": [1],
        "runtime": 100, "vote_average": 7.5, "vote_count": 1000, "overview": f"The plot of {name}", **more,
    }  # fmt: skip


FILMS = {
    1: _film(1, "Arrival", 2016, **{"watch/providers": {"results": {"DE": {"flatrate": [{"provider_id": 1796}], "rent": [{"provider_id": 2}]}}},
              "recommendations": {"results": [_film(3, "Contact", 1997)]}}),
    2: _film(2, "Perfect Days", 2023),
    3: _film(3, "Contact", 1997),
}  # fmt: skip
SHOWS = {
    1: {
        "id": 1, "name": "Severance", "original_name": "Severance", "original_language": "en", "first_air_date": "2022-02-18",
        "poster_path": None, "genres": [], "overview": "", "episode_run_time": [],
        "seasons": [{"season_number": 0, "name": "Specials", "episode_count": 1}, {"season_number": 1, "name": "Season 1", "episode_count": 3},
                    {"season_number": 2, "name": "Season 2", "episode_count": 3}],
        "last_episode_to_air": {"season_number": 2, "episode_number": 2},
        "next_episode_to_air": {"season_number": 2, "episode_number": 3, "air_date": "2999-01-01"},
    }
}  # fmt: skip


def fake_tmdb(path: str, key: str = "", **params) -> object:
    match path.split("/"):
        case ["genre", _, "list"]:
            return {"genres": [{"id": 1, "name": "Drama"}]}
        case ["watch", "providers", _]:
            return {"results": [{"provider_id": i, "provider_name": n, "logo_path": f"/logo{i}.jpg", "display_priorities": {"DE": k}} for k, (i, n) in enumerate(PROVIDERS)]}  # fmt: skip
        case ["search", kind] if kind != "keyword":
            q = params["query"].casefold()
            films = [f | {"media_type": "movie"} for f in FILMS.values() if q in f["title"].casefold() and str(params.get("year", "")) in f["release_date"]]  # fmt: skip
            shows = [s | {"media_type": "tv"} for s in SHOWS.values() if q in s["name"].casefold()]
            return {"results": {"movie": films, "tv": shows}.get(kind, films + shows)}
        case ["search", "keyword"]:
            return {"results": [{"id": 7, "name": "space"}] if params["query"] == "space" else []}
        case ["discover", "movie"]:
            return {"results": [FILMS[2], FILMS[3]] if params.get("page", 1) == 1 else []}
        case ["discover", "tv"]:
            return {"results": []}
        case ["movie", n, "keywords"]:
            return {"keywords": [{"id": 7, "name": "space"}] if n == "2" else []}
        case ["movie", n] if int(n) in FILMS:
            return FILMS[int(n)]
        case ["tv", n] if int(n) in SHOWS:
            return SHOWS[int(n)]
        case ["tv", _, "season", n]:
            return {
                "episodes": [
                    {"episode_number": i, "name": f"S{n}E{i}"} for i in range(1, 2 if n == "0" else 4)
                ]
            }
        case ["configuration"]:
            return {}
    raise LookupError("Not found")


class Client:
    def __init__(self, base: str) -> None:
        self.base, self.token = base, ""

    def __call__(
        self, method: str, path: str, body: object = None, status: int = 200, raw: bytes | None = None
    ):
        headers = {"Content-Type": "application/zip" if raw else "application/json"}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        data = raw or (None if body is None else json.dumps(body).encode())
        request = urllib.request.Request(self.base + path, data, headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=20) as r:
                code, text = r.status, r.read()
        except urllib.error.HTTPError as e:
            code, text = e.code, e.read()
        assert code == status, text
        return json.loads(text)

    def get(self, path: str, status: int = 200):
        return self("GET", path, status=status)

    def post(self, path: str, body: object = None, status: int = 200):
        return self("POST", path, body or {}, status)


def use_model(**jobs: str) -> None:
    """A connected provider without asking it, and a model for each job."""
    plugins.write("service.llm", {"providers": {"1": {"url": "http://llm", "key": ""}}, "jobs": {j: {"provider": "1", "model": m} for j, m in jobs.items()}})  # fmt: skip


@pytest.fixture
def client(tmp_path, monkeypatch):
    for name in (
        "TMDB_KEY",
        "JELLYFIN_URL",
        "JELLYFIN_KEY",
        "MAGPIE_URL",
        "REGION",
        "LLM_URL",
        "LLM_MODEL",
        "LLM_EMBED_MODEL",
    ):
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setattr(tmdb, "_ask", fake_tmdb)

    def offline(*_):
        raise ServiceError("offline")

    monkeypatch.setattr(justwatch, "_ask", offline)
    monkeypatch.setattr("time.sleep", lambda _: None)
    app.init(tmp_path)
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, args=(0.01,), daemon=True).start()
    yield Client(f"http://127.0.0.1:{server.server_port}")
    server.shutdown()
    server.server_close()


@pytest.fixture
def me(client):
    """Signed in as the admin, with TMDB set up."""
    client.token = client.post("/api/setup", {"name": "Ben", "password": "popcorn-1"})["token"]
    client.post("/api/plugins", {"ref": "service.tmdb", "options": {"key": "k"}})
    return client
