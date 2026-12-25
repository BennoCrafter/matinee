"""The HTTP server: the web app's files, images and the JSON routes."""

import json
import logging
from collections.abc import Iterator
from http.cookies import CookieError, SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qsl, urlparse

from matinee.api import images, mcp
from matinee.api.routes import ADMIN, PUBLIC, ROUTES, Answer, File, Lines, Request
from matinee.net import ServiceError
from matinee.store import users

log = logging.getLogger(__name__)
STATIC = Path(__file__).parents[2] / "web" / "dist"  # built by `pnpm build` in web/
COOKIE = "matinee_session"
MAX_BODY = 20 * 1024 * 1024


class Server(ThreadingHTTPServer):
    # with Python's 5, a page full of posters overflows it, and whoever is dropped tries again a second later
    request_queue_size = 128


class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"  # connections stay open, so not every poster needs a new one
    timeout = 60  # seconds until an idle connection is closed
    disable_nagle_algorithm = True  # or a body waits until the client has confirmed the headers

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=STATIC, **kwargs)

    def do_GET(self):
        path = urlparse(self.path).path
        if path.startswith("/img/"):
            return self.image(path)
        if path.startswith("/api/"):
            return self.api()
        if path == "/mcp":
            return self.send(Answer({"error": "Use POST"}, 405))  # we never start a stream
        if "." not in path.rsplit("/", 1)[-1]:
            self.path = "/index.html"  # the web app's own pages, like /title/movie-603
        super().do_GET()

    def do_POST(self):
        if urlparse(self.path).path == "/mcp":
            return self.mcp()
        self.api()

    def do_DELETE(self):
        self.api()

    def end_headers(self):
        if self.path.startswith("/assets/"):  # Vite puts a hash in these names
            self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        elif self.path == "/index.html":
            self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        if self.headers.get("Content-Length", "0") != "0" or "Transfer-Encoding" in self.headers:
            self.send_header("Connection", "close")  # a body nobody read would pass for the next request
        super().end_headers()

    def handle_expect_100(self) -> bool:
        self.send_response_only(100)
        super().end_headers()  # ours are for the real answer
        return True

    def token(self) -> str:
        auth = self.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            return auth[7:]
        try:
            cookie = SimpleCookie(self.headers.get("Cookie", "")).get(COOKIE)
        except CookieError:
            return ""
        return cookie.value if cookie else ""

    def origin(self) -> str:
        proto = self.headers.get("X-Forwarded-Proto", "http")
        return f"{'https' if proto == 'https' else 'http'}://{self.headers.get('Host', 'localhost')}"

    def body(self) -> object:
        length = self.headers.get("Content-Length") or "0"
        if not length.isdigit() or int(length) > MAX_BODY:
            raise ValueError("This is too big")
        content = self.rfile.read(int(length))
        del self.headers["Content-Length"]  # it is read, see end_headers
        if self.headers.get("Content-Type") in ("application/zip", "image/jpeg"):
            return content
        body = json.loads(content or "{}")
        if not isinstance(body, dict):
            raise ValueError("The body must be a JSON object")
        return body

    def api(self) -> None:
        try:
            answer = self.handle_route()
        except json.JSONDecodeError:
            answer = Answer({"error": "The body must be a JSON object"}, 400)
        except ValueError as e:
            answer = Answer({"error": str(e)}, 400)
        except PermissionError as e:
            answer = Answer({"error": str(e)}, 403)
        except LookupError as e:
            answer = Answer({"error": str(e) if type(e) is LookupError else "Not found"}, 404)
        except ServiceError as e:
            answer = Answer({"error": str(e)}, 502)
        except Exception:
            log.exception("%s %s", self.command, urlparse(self.path).path)
            answer = Answer({"error": "Something went wrong"}, 500)
        if isinstance(answer, Lines):
            return self.stream(answer.items)
        if isinstance(answer, File):
            return self.file(answer)
        self.send(answer)

    def stream(self, items: Iterator[dict]) -> None:
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")  # its end is the end of the answer
        self.end_headers()
        try:
            for item in items:
                self.wfile.write(json.dumps(item, ensure_ascii=False).encode() + b"\n")
                self.wfile.flush()
        except OSError:
            pass  # the client stopped listening, which also stops the work: items is lazy

    def file(self, file: File) -> None:
        self.send_response(200)
        self.send_header("Content-Type", file.kind)
        self.send_header("Content-Length", str(len(file.content)))
        self.send_header("Cache-Control", "private, no-cache")
        self.end_headers()
        self.wfile.write(file.content)

    def handle_route(self) -> Answer | File | Lines:
        url = urlparse(self.path)
        matches = ((r, r[1].fullmatch(url.path)) for r in ROUTES if r[0] == self.command)
        found = next(((r, m) for r, m in matches if m), None)
        if not found:
            return Answer({"error": "Not found"}, 404)
        (_, _, who, handler), m = found
        token = self.token()
        me = users.by_token(token) if token else None
        if who != PUBLIC and not me:
            return Answer({"error": "Sign in first"}, 401)
        if who == ADMIN and not me["admin"]:
            raise PermissionError("Only an admin can do this")
        body = self.body() if self.command != "GET" else {}
        result = handler(
            Request(me, token, dict(parse_qsl(url.query)), body, self.origin(), list(m.groups()))
        )
        return result if isinstance(result, Answer | File | Lines) else Answer(result)

    def mcp(self) -> None:
        me = users.by_access_token(self.token())
        if not me:
            return self.send(Answer({"error": "This needs an access token from matinee's settings"}, 401))
        try:
            answer = mcp.handle(me, self.body())
        except ValueError:
            answer = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}
        self.send(Answer(answer) if answer else Answer(None, 202))

    def send(self, answer: Answer) -> None:
        data = b"" if answer.status == 202 else json.dumps(answer.body, ensure_ascii=False).encode()
        self.send_response(answer.status)
        if answer.token is not None:
            age = users.SESSION_DAYS * 86400 if answer.token else 0
            # Lax keeps other sites from posting with this cookie; no Secure, because home servers often lack HTTPS
            self.send_header(
                "Set-Cookie", f"{COOKIE}={answer.token}; Max-Age={age}; Path=/; HttpOnly; SameSite=Lax"
            )
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def image(self, path: str) -> None:
        try:
            content, kind = images.get(path)
        except (LookupError, ServiceError):
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "public, max-age=31536000, immutable")
        self.end_headers()
        self.wfile.write(content)

    def log_message(self, format, *args):
        log.debug(format, *args)
