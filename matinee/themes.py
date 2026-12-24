"""Complete palettes, light and dark, for web and iPhone alike. tests/test_themes.py checks that all of them are readable,
so a few greys are a step stronger than in the originals."""

KEYS = ("bg", "card", "fg", "muted", "line", "control", "accent", "on_accent")


def _theme(name: str, label: str, light: str, dark: str) -> dict:
    colors = [dict(zip(KEYS, (f"#{c}" for c in p.split()), strict=True)) for p in (light, dark)]
    return {"name": name, "label": label, "light": colors[0], "dark": colors[1]}


#                         bg     card   fg     muted  line   control accent on_accent
THEMES = [
    _theme("catppuccin", "Catppuccin",
           "eff1f5 ffffff 4c4f69 5c5f77 ccd0da 7c7f93 8839ef ffffff",
           "1e1e2e 313244 cdd6f4 a6adc8 45475a 7f849c cba6f7 11111b"),
    _theme("gruvbox", "Gruvbox",
           "fbf1c7 fffbe6 3c3836 665c54 e0d1a5 857a6b af3a03 ffffff",
           "282828 3c3836 ebdbb2 bdae93 504945 928374 fe8019 1d2021"),
    _theme("nord", "Nord",
           "eceff4 ffffff 2e3440 4c566a d8dee9 77839a 4a6c94 ffffff",
           "2e3440 3b4252 eceff4 c3cbd9 4c566a 8f9bb0 88c0d0 2e3440"),
    _theme("rose-pine", "Rosé Pine",
           "faf4ed fffaf3 575279 676283 e6dcd3 8a84a0 a8506a ffffff",
           "191724 26233a e0def4 a9a5c4 403d52 7a7694 ebbcba 191724"),
    _theme("tokyo-night", "Tokyo Night",
           "e6e7ed f7f8fc 343b58 4c5372 cbccd1 757c9b 2959aa ffffff",
           "1a1b26 292e42 c0caf5 a0a9d0 3b4261 737aa2 7aa2f7 1a1b26"),
    _theme("dracula", "Dracula",
           "fffbeb ffffff 1f1f1f 635d45 e4dfc8 857f67 644ac9 ffffff",
           "282a36 383a4c f8f8f2 b9bfd8 4d5066 8a93b8 bd93f9 21222c"),
    _theme("solarized", "Solarized",
           "fdf6e3 fffdf5 073642 536970 e6dfc8 7f8c8d 1a6fa8 ffffff",
           "002b36 0a3a47 eee8d5 a3b1b1 1d4c59 6f8a90 e0a526 002b36"),
]  # fmt: skip
NAMES = [t["name"] for t in THEMES]
