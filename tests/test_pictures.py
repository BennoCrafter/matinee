import urllib.error
import urllib.request

import pytest

JPEG = b"\xff\xd8\xff\xe0 a face"


def test_people_have_pictures(me):
    def upload(content, status=200):
        headers = {"Authorization": f"Bearer {me.token}", "Content-Type": "image/jpeg"}
        request = urllib.request.Request(me.base + "/api/me/picture", content, headers)
        try:
            with urllib.request.urlopen(request, timeout=20) as r:
                assert r.status == status
        except urllib.error.HTTPError as e:
            assert e.code == status

    assert me.get("/api/status")["me"]["picture"] is None
    upload(b"<script>", 400)
    upload(JPEG + bytes(1024 * 1024), 400)
    upload(JPEG)
    first = me.get("/api/users")[0]["picture"]
    with urllib.request.urlopen(me.base + first, timeout=20) as r:
        assert r.read() == JPEG and r.headers["Content-Type"] == "image/jpeg"
    upload(JPEG)
    assert me.get("/api/users")[0]["picture"] != first
    with pytest.raises(urllib.error.HTTPError):
        urllib.request.urlopen(me.base + first, timeout=20)
    assert me("DELETE", "/api/me/picture")["picture"] is None
