---
name: log-watching
description: Log films and episodes in matinee, or rate and note them, from what someone says in passing. Use when someone says they watched, finished, liked or hated a film or show, or wants something on their watchlist. Needs the matinee MCP server.
---

1. `search_titles` for the id. If two results fit equally well, ask which one, naming the years. Otherwise take the obvious one.
2. Turn what was said into an entry and call `log_watched`:
   - "yesterday" and "on Friday" become a date; without one it's today
   - a rating only if they gave one: stars times two, "8 out of 10" is 8. Never guess a number from "it was great"
   - moods only from `entry_options`, and only when they clearly said so
   - people and places go into `fields`
   - the note is in their own words, not yours
3. Shows: one episode needs season and episode, "finished season 2" only the season, "finished the show" neither. "The next one" is in `whats_next`. Several episodes are several calls.
4. If `missed` is above 0, ask whether the earlier episodes were seen too, then `mark_seen`.
5. Answer in one sentence: what was logged, with date and rating.

You can't delete. For that, point to the entry in the app.
