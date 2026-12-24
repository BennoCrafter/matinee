"""python -m matinee: the web server and the background refresh."""

import logging
import os
from http.server import ThreadingHTTPServer
from pathlib import Path

from matinee import app, catalog, home, notify, refresh, sync
from matinee.api.server import Handler

logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"), format="%(asctime)s %(levelname)s %(message)s")
app.init(Path(os.environ.get("MATINEE_DATA", Path(__file__).parents[1] / "data")))
for job, every in (
    (refresh.once, 1800),
    (sync.once, 300),
    (notify.once, 900),
    (catalog.build, 3600),
    (home.choose_on_time, 60),
):
    refresh.repeat(job, every)
host, port = os.environ.get("HOST", "0.0.0.0"), int(os.environ.get("PORT", 8017))
logging.info("matinee runs on http://localhost:%s", port)
ThreadingHTTPServer((host, port), Handler).serve_forever()
