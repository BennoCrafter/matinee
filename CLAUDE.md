# matinee

A self-hosted tracker for films and shows for one household: a diary with moods, episode progress, watchlists and
"where can I watch this". Films and shows only: no books, no anime section, no community features.

- `matinee/`: Python server (stdlib HTTP + SQLite), plugins in `matinee/plugins/`
- `web/`: Solid 2 + TypeScript, plain CSS, `pnpm build` writes `web/dist`, which the server serves
- `ios/`: SwiftUI app, newest iOS only, talks to the same API
- `docs/api.md`: the contract between the three. Change it together with the code.

## Rules
- Small commits, one topic each, English imperative subject. No co-author or "generated with" lines.
- The database holds real diaries. Every change to it, `SCHEMA` or stored JSON, comes with an entry in `MIGRATIONS` in
  `matinee/store/db.py` in the same commit; released ones never change. It runs by itself at the next start.
- Before 1.0: no compatibility code in the API. Change it directly, together with the web and iOS apps.
- Comment only the non-obvious why.
- UI text exists in English and German. English is the key, German the translation.
- Logging an episode is one tap, never a form; rating or commenting it is optional and comes later. Films, seasons and
  whole shows open one short form that saves nothing before "Save". A date is always optional.
- Destructive actions that lose something the user typed or rated ask first. Harmless ones don't.
- Follow Apple's Human Interface Guidelines on iOS; the web shares colours, words and structure, not iOS controls.
- Respect "reduce motion" and keep text readable (WCAG AA) on every poster colour and theme.
- Never commit posters, keys or a real diary.
