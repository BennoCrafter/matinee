---
name: what-to-watch
description: Suggest what to watch tonight from someone's matinee diary, watchlists and streaming services. Use when someone asks what to watch, wants something for a mood, a length or company, or can't decide. Needs the matinee MCP server.
---

1. Call `whats_next`, `read_watchlist` and `read_diary` together. The diary shows taste: high ratings, moods, notes, and
   who they watched with.
2. Keep what fits the request (mood, minutes, company) and hasn't been seen. Prefer what `watch` says is available;
   "Search in magpie" means it isn't yet.
3. If fewer than three are left, use your own knowledge for similar titles, and check each with `search_titles`.
   Drop any that is already seen.
4. Suggest at most three. For each: title, length, where it runs, and one honest reason tied to their diary ("you gave
   Arrival ten and noted the ending"). Say which one you'd pick.
5. Offer to put one on the watchlist. Don't log anything: they haven't watched it yet.
