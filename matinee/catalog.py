"""Search by meaning: TMDB's best known titles and the household's own, each as a vector of its plot.
A few thousand vectors are compared in well under a second, so they need no vector database."""

import json
import logging
import math
import threading
from array import array
from concurrent.futures import ThreadPoolExecutor

from matinee import app, plugins
from matinee.net import ServiceError
from matinee.plugins.services import tmdb

log = logging.getLogger(__name__)
PAGES = {"movie": 200, "tv": 75}  # of 20 titles
BATCH = 32
KEPT = (
    "id",
    "kind",
    "title",
    "year",
    "poster",
    "runtime",
    "genres",
    "original",
    "overview",
    "score",
    "votes",
    "keywords",
)
MONTH = 30 * tmdb.DAY
_loaded: dict[str, list[tuple[dict, array]]] = {}
_lock = threading.Lock()
_progress = {"known": 0, "total": 0, "building": False}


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
        "SELECT title FROM watchlist UNION SELECT title FROM list_titles UNION SELECT title FROM entries UNION SELECT title FROM seen"
    ):
        if data := app.cache.peek(f"title:{lang}:{r['title']}"):
            out[r["title"]] = data
    return {i: d for i, d in out.items() if d.get("overview")}


def _text(d: dict) -> str:
    return f"{d['title']} ({d['year']}). {', '.join(d['genres'])}. {', '.join(d['keywords'][:25])}. {d['overview']}"


def _tagged(data: dict, old: dict | None) -> dict:
    if "keywords" in (old or {}):
        return data | {"keywords": old["keywords"]}
    try:
        return data | {"keywords": tmdb.keywords(data["id"])}
    except LookupError:
        return data | {"keywords": []}


def progress() -> dict:
    return dict(_progress)


def build() -> None:
    """Embeds what is new or changed. The first run takes a while and can be interrupted: every batch is saved."""
    try:
        _build()
    finally:
        _progress["building"] = False


def _build() -> None:
    llm = plugins.get("service", "llm")
    if not (llm.usable() and (model := llm.opt("embed_model")) and plugins.get("service", "tmdb").ready()):
        return
    langs = {r[0] or "en" for r in app.db.all("SELECT DISTINCT json_extract(settings, '$.lang') FROM users")}
    for lang in langs:
        try:
            wanted = _wanted(lang)
            rows = app.db.all("SELECT title, text, data, model FROM vectors WHERE lang = ?", lang)
            have = {r["title"]: r["text"] for r in rows if r["model"] == model}
            old = {r["title"]: json.loads(r["data"]) for r in rows}
            todo = [i for i, d in wanted.items() if "keywords" not in old.get(i, {}) or have.get(i) != _text(d | {"keywords": old[i]["keywords"]})]  # fmt: skip
            _progress.update(building=bool(todo), known=len(wanted) - len(todo), total=len(wanted))
            for start in range(0, len(todo), BATCH):
                with ThreadPoolExecutor(8) as pool:
                    batch = list(
                        pool.map(
                            _tagged,
                            *zip(
                                *((wanted[i], old.get(i)) for i in todo[start : start + BATCH]), strict=True
                            ),
                        )
                    )
                found = llm.embed([_prompt(model, _text(d), False) for d in batch])
                with app.db.tx():
                    for d, vector in zip(batch, found, strict=True):
                        brief = {k: d[k] for k in KEPT if k in d}
                        app.db.run("REPLACE INTO vectors VALUES (?, ?, ?, ?, ?, ?)", d["id"], lang, model, _text(d), json.dumps(brief), _unit(vector).tobytes())  # fmt: skip
                _progress["known"] += len(batch)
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
        raise ValueError("Search by meaning isn't set up")
    query = _unit(llm.embed([_prompt(model, text[:500], True)], 30)[0])
    known = [
        (d, v) for d, v in _vectors(lang, model) if len(v) == len(query) and (not kind or d["kind"] == kind)
    ]
    if not known:
        raise ValueError("Search by meaning is still being prepared")
    scored = sorted(((math.sumprod(query, v), n) for n, (_, v) in enumerate(known)), reverse=True)
    return [known[n][0] for _, n in scored[:limit]]
