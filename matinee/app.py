"""The running matinee: the parts that hold state, built by init() from the data folder.
Other modules read them at call time (app.db...), so tests can init() a temp folder."""

from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from matinee.store.cache import Cache
    from matinee.store.db import DB

data: Path
db: "DB"
cache: "Cache"


def init(folder: Path) -> None:
    global data, db, cache
    from matinee.store.cache import Cache
    from matinee.store.db import DB

    folder.mkdir(parents=True, exist_ok=True)
    data = folder
    db = DB(folder / "matinee.db")
    cache = Cache(db)
