"""TMDB's images through our own disk: clients talk to one server, and posters stay when TMDB is slow."""

import re
import secrets
from pathlib import Path

from matinee import app
from matinee.net import request

LOGOS = Path(__file__).parent.parent / "plugins" / "sources" / "logos"
TYPES = {"jpg": "image/jpeg", "png": "image/png"}


def get(path: str) -> tuple[bytes, str]:
    if person := re.fullmatch(r"/img/people/([0-9a-f]{32})\.jpg", path):
        row = app.db.one("SELECT data FROM pictures WHERE name = ?", person[1])
        if not row:
            raise LookupError("Not found")
        return row["data"], TYPES["jpg"]
    m = re.fullmatch(r"/img/(w185|w500|w1280)/(\w{10,60})\.(jpg|png)", path, re.ASCII)
    if not m:
        raise LookupError("Not found")
    size, name, ext = m.groups()
    if name.startswith("source_"):  # sources without a logo at TMDB bring their own
        own = LOGOS / f"{name}.{ext}"
        if not own.exists():
            raise LookupError("Not found")
        return own.read_bytes(), TYPES[ext]
    file: Path = app.data / "img" / size / f"{name}.{ext}"
    if not file.exists():
        content = request(f"https://image.tmdb.org/t/p/{size}/{name}.{ext}", raw=True)
        file.parent.mkdir(parents=True, exist_ok=True)
        tmp = file.with_suffix(
            f".{secrets.token_hex(4)}.tmp"
        )  # two requests may fetch the same image at once
        tmp.write_bytes(content)
        tmp.replace(file)
        return content, TYPES[ext]
    return file.read_bytes(), TYPES[ext]
