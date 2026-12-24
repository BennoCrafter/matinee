from matinee.themes import THEMES


def _light(color: str) -> float:
    parts = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    r, g, b = (v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in parts)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def _contrast(a: str, b: str) -> float:
    high, low = sorted((_light(a), _light(b)), reverse=True)
    return (high + 0.05) / (low + 0.05)


def test_every_theme_is_readable():
    pairs = {"fg": 4.5, "muted": 4.5, "accent": 4.5, "control": 3}
    bad = []
    for t in THEMES:
        for mode in ("light", "dark"):
            p = t[mode]
            for key, least in pairs.items():
                for on in ("bg", "card"):
                    if (c := _contrast(p[key], p[on])) < least:
                        bad.append(f"{t['name']} {mode} {key} on {on}: {c:.2f}")
            if (c := _contrast(p["on_accent"], p["accent"])) < 4.5:
                bad.append(f"{t['name']} {mode} on_accent: {c:.2f}")
    assert not bad, "\n".join(bad)


def test_choosing_a_theme(me):
    names = [t["name"] for t in me.get("/api/meta")["themes"]]
    saved = me.post("/api/me/settings", {"theme": {"name": names[0], "mode": "dark", "color": None}})
    assert saved["settings"]["theme"] == {"name": "catppuccin", "mode": "dark", "color": None}
    old = me.post("/api/me/settings", {"theme": {"color": "#a3243b"}})  # what earlier apps send
    assert old["settings"]["theme"] == {"name": None, "mode": "auto", "color": "#a3243b"}
    me.post("/api/me/settings", {"theme": {"name": "nope", "color": None}}, 400)
