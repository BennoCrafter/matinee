from conftest import FILM, OTHER

from matinee.api import images
from matinee.net import ServiceError
from matinee.plugins.services import justwatch, tmdb
from matinee.plugins.sources.jellyfin import Jellyfin


def watch(me, title=FILM):
    return me.get(f"/api/titles/{title}")["watch"]


def test_the_order_in_settings_decides(me, monkeypatch):
    assert watch(me) is None  # runs on Netflix, but nobody subscribed
    assert [(o["label"], o["type"], o["mine"]) for o in me.get(f"/api/titles/{FILM}")["offers"]] == [
        ("Netflix", "stream", False),
        ("Apple TV Store", "rent", False),
    ]
    me.post("/api/plugins", {"ref": "source.magpie", "options": {"url": "http://magpie/"}})
    assert watch(me)["url"] == "http://magpie/?q=Arrival+2016"
    assert images.get("/img/w185" + watch(me)["logo"])[0][:4] == b"\x89PNG"
    me.post("/api/me/settings", {"services": [8]})  # the plan with ads counts as Netflix
    assert watch(me)["label"] == "Netflix"
    monkeypatch.setattr(Jellyfin, "_library", lambda self: {FILM: "abc"})
    me.post("/api/plugins", {"ref": "source.jellyfin", "options": {"url": "http://jelly", "key": "k"}})
    assert watch(me)["url"] == "http://jelly/web/#/details?id=abc"
    order = [{"source": "magpie", "on": True}, {"source": "jellyfin", "on": False}]
    me.post("/api/me/settings", {"watch": order})
    assert watch(me)["source"] == "magpie"
    assert {o["source"] for o in me.get(f"/api/titles/{FILM}")["offers"]} == {"magpie", "streaming"}


def test_justwatch_adds_links(me, monkeypatch):
    me.post("/api/me/settings", {"services": [8]})
    link = {"id": 8, "name": "Netflix", "type": "stream", "url": "https://netflix.com/title/1"}
    monkeypatch.setattr(justwatch, "_ask", lambda title, id_: [link])
    assert watch(me, OTHER)["url"] == link["url"]
    me.post("/api/plugins", {"ref": "service.justwatch", "enabled": False})
    assert watch(me, OTHER) is None


def test_a_broken_service_hides_nothing(me, monkeypatch):
    def broken(self):
        raise ServiceError("jelly can't be reached")

    monkeypatch.setattr(Jellyfin, "_library", broken)
    me.post("/api/plugins", {"ref": "source.jellyfin", "options": {"url": "http://jelly", "key": "k"}})
    assert me.get(f"/api/titles/{FILM}")["title"] == "Arrival"
    assert me.get("/api/meta")["providers"][0]["name"] == "Netflix"


def test_images_only_come_from_tmdb(me):
    for path in ("/img/w500/../../matinee.db", "/img/original/abcdefghijk.jpg", "/img/w500/x.jpg"):
        try:
            me.get(path, 404)
        except ValueError:
            pass  # the 404 page is HTML


def test_the_best_trailer():
    def video(key, kind="Trailer", lang="en", site="YouTube", official=True):
        return {"key": key, "type": kind, "iso_639_1": lang, "site": site, "official": official}

    videos = [video("teaser", "Teaser", "de"), video("english"), video("german", lang="de", official=False), video("vimeo1", site="Vimeo")]  # fmt: skip
    assert tmdb._trailer(videos, "de")["youtube"] == "german"
    assert tmdb._trailer(videos[:2], "de")["youtube"] == "english"
    assert tmdb._trailer(videos[:1], "de")["youtube"] == "teaser"
    assert tmdb._trailer([video('"><script>')], "de") is None
