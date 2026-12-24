import io
import time
import zipfile

DIARY = """Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date
2026-03-02,Arrival,2016,https://boxd.it/a,4.5,,"scifi, again",2026-03-01
2026-05-02,Arrival,2016,https://boxd.it/b,5,Yes,,2026-05-01
"""
REVIEWS = """Date,Name,Year,Letterboxd URI,Rating,Rewatch,Review,Tags,Watched Date
2026-03-02,Arrival,2016,https://boxd.it/a,4.5,,"Good,
really",,2026-03-01
"""
WATCHED = """Date,Name,Year,Letterboxd URI
2026-01-01,Arrival,2016,x
2026-01-01,Perfect Days,2023,x
2026-01-01,No Such Film,1999,x
"""
RATINGS = "Date,Name,Year,Letterboxd URI,Rating\n2026-01-01,Perfect Days,2023,x,3.5\n"
WATCHLIST = "Date,Name,Year,Letterboxd URI\n2026-01-01,Contact,1997,x\n2026-01-01,Arrival,2016,x\n"


def export(**files: str) -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        for name, text in files.items():
            z.writestr(name.replace("__", "/") + ".csv", text)
    return out.getvalue()


def run(me, content: bytes) -> dict:
    me("POST", "/api/import/letterboxd", raw=content)
    deadline = time.monotonic() + 10
    while (state := me.get("/api/import"))["running"]:
        assert time.monotonic() < deadline
    return state


def test_import_twice_adds_once(me):
    content = export(diary=DIARY, reviews=REVIEWS, watched=WATCHED, ratings=RATINGS, watchlist=WATCHLIST, deleted__diary="junk")  # fmt: skip
    state = run(me, content)
    assert (state["added"], state["listed"], state["missing"], state["error"]) == (
        3,
        1,
        ["No Such Film (1999)"],
        None,
    )
    entries = me.get("/api/diary")["entries"]
    assert [(e["title"]["title"], e["date"], e["rating"]) for e in entries] == [
        ("Arrival", "2026-05-01", 10),
        ("Arrival", "2026-03-01", 9),
        ("Perfect Days", None, 7),
    ]
    assert entries[1]["note"] == "Good,\nreally" and entries[1]["tags"] == ["scifi", "again"]
    assert [w["title"]["title"] for w in me.get("/api/watchlist")] == ["Contact"]
    again = run(me, content)
    assert (again["added"], again["listed"]) == (0, 0)


def test_other_files_are_refused(me):
    me("POST", "/api/import/letterboxd", raw=b"not a zip", status=400)
    me("POST", "/api/import/letterboxd", raw=export(other="a,b"), status=400)
