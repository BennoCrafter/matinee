"""Search by meaning: TMDB's best known titles and the household's own, each as a vector of its plot.
A few thousand vectors are compared in well under a second, so they need no vector database."""

import json
import logging
import math
import threading
from array import array

from matinee import app, plugins
from matinee.net import ServiceError
from matinee.plugins.services import tmdb

log = logging.getLogger(__name__)
PAGES = {"movie": 200, "tv": 75}  # of 20 titles
BATCH = 32
MONTH = 30 * tmdb.DAY
_loaded: dict[str, list[tuple[dict, array]]] = {}
_lock = threading.Lock()


def _unit(vector: list[float]) -> array:
    length = math.sqrt(math.sumprod(vector, vector)) or 1
    return array("f", (x / length for x in vector))


def _prompt(model: str, text: str, query: bool) -> str:
    """EmbeddingGemma was trained with these prefixes and finds noticeably better with them."""
    if "embeddinggemma" not in model:
        return text
    return f"task: search result | query: {text}" if query else f"title: none | text: {text}"


def _wanted(lang: str) -> dict[str, dict]:
    out = {}
    for kind, pages in PAGES.items():
        for page in range(1, pages + 1):
            for d in app.cache.get(f"popular:{lang}:{kind}:{page}", MONTH, lambda k=kind, p=page: tmdb.popular(k, p, lang)):  # fmt: skip
                out[d["id"]] = d
    for r in app.db.all(
        "SELECT title FROM watchlist UNION SELECT title FROM entries UNION SELECT title FROM seen"
    ):
        if data := app.cache.peek(f"title:{lang}:{r['title']}"):
            out[r["title"]] = data
    return {i: d for i, d in out.items() if d.get("overview")}


def build() -> None:
    """Embeds what is new or changed. The first run takes a while and can be interrupted: every batch is saved."""
    llm = plugins.get("service", "llm")
    if not (llm.usable() and (model := llm.opt("embed_model")) and plugins.get("service", "tmdb").ready()):
        return
    langs = {r[0] or "en" for r in app.db.all("SELECT DISTINCT json_extract(settings, '$.lang') FROM users")}
    for lang in langs:
        try:
            wanted = _wanted(lang)
            have = {r["title"]: r["text"] for r in app.db.all("SELECT title, text FROM vectors WHERE lang = ? AND model = ?", lang, model)}  # fmt: skip
            texts = {i: f"{d['title']} ({d['year']}). {', '.join(d['genres'])}. {d['overview']}" for i, d in wanted.items()}  # fmt: skip
            todo = [i for i, text in texts.items() if have.get(i) != text]
            for start in range(0, len(todo), BATCH):
                ids = todo[start : start + BATCH]
                found = llm.embed([_prompt(model, texts[i], False) for i in ids])
                with app.db.tx():
                    for i, vector in zip(ids, found, strict=True):
                        brief = {k: wanted[i][k] for k in ("id", "kind", "title", "year", "poster", "runtime", "genres", "original", "overview")}  # fmt: skip
                        app.db.run("REPLACE INTO vectors VALUES (?, ?, ?, ?, ?, ?)", i, lang, model, texts[i], json.dumps(brief), _unit(vector).tobytes())  # fmt: skip
            if todo:
                log.info("search by meaning knows %s titles in %s", len(wanted), lang)
                _loaded.pop(lang, None)
        except (ServiceError, LookupError) as e:
            log.warning("catalogue: %s", e)


def _vectors(lang: str, model: str) -> list[tuple[dict, array]]:
    with _lock:
        if lang not in _loaded:
            rows = app.db.all("SELECT data, vector FROM vectors WHERE lang = ? AND model = ?", lang, model)
            _loaded[lang] = [(json.loads(r["data"]), array("f", r["vector"])) for r in rows]
        return _loaded[lang]


def search(text: str, lang: str, kind: str = "", limit: int = 40) -> list[dict]:
    llm = plugins.get("service", "llm")
    model = llm.opt("embed_model")
    if not (llm.usable() and model):
        raise ValueError("Search by meaning isn't set up, use discover instead")
    query = _unit(llm.embed([_prompt(model, text[:500], True)], 30)[0])
    known = [
        (d, v) for d, v in _vectors(lang, model) if len(v) == len(query) and (not kind or d["kind"] == kind)
    ]
    if not known:
        raise ValueError("Search by meaning is still being prepared, use discover instead")
    scored = sorted(((math.sumprod(query, v), n) for n, (_, v) in enumerate(known)), reverse=True)
    return [known[n][0] for _, n in scored[:limit]]
