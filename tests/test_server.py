"""Connections stay open between requests, and nothing left on one is taken for the next request."""

import http.client
import json

import pytest


@pytest.fixture
def connection(client):
    con = http.client.HTTPConnection(client.base.removeprefix("http://"), timeout=5)
    yield con
    con.close()


def ask(con, method, path, body=None, **headers):
    con.request(method, path, body, headers)
    r = con.getresponse()
    r.read()
    return r


def test_connection_stays_open(me, connection):
    auth = {"Authorization": f"Bearer {me.token}"}
    ask(connection, "GET", "/api/status")
    sock = connection.sock
    assert ask(connection, "POST", "/api/me/settings", json.dumps({"lang": "de"}), **auth).status == 200
    assert ask(connection, "GET", "/api/home", **auth).status == 200
    assert sock and connection.sock is sock


@pytest.mark.parametrize(
    "method, path, status",
    [("POST", "/api/log", 401), ("POST", "/mcp", 401), ("GET", "/api/status", 200), ("POST", "/api/no", 404)],
)
def test_unread_body_closes_the_connection(client, connection, method, path, status):
    r = ask(connection, method, path, b"GET /api/status HTTP/1.1\r\n\r\n")
    assert r.status == status
    assert r.getheader("Connection") == "close" and connection.sock is None


def test_expect_continue(client, connection):
    connection.request("POST", "/api/login", b"{}", {"Expect": "100-continue"})
    assert connection.getresponse().status == 401
