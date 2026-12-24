"""python -m matinee: the web server and the background refresh."""

import logging
import os
from http.server import ThreadingHTTPServer
from pathlib import Path

from matinee import app, refresh
from matinee.api.server import Handler

logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"), format="%(asctime)s %(levelname)s %(message)s")
app.init(Path(os.environ.get("MATINEE_DATA", Path(__file__).parents[1] / "data")))
refresh.start()
host, port = os.environ.get("HOST", "0.0.0.0"), int(os.environ.get("PORT", 8017))
logging.info("matinee runs on http://localhost:%s", port)
ThreadingHTTPServer((host, port), Handler).serve_forever()
