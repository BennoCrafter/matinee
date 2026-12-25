# matinee

A self-hosted diary for films and shows, for you and the people you live with. More at
[matinee.bennowo.de](https://matinee.bennowo.de).

This is an early version. An update converts your database when it has to and keeps a copy of the old one in `data/`,
but have a backup of your own too.

- **Log an episode in one tap**, a film or a whole show with stars, a mood and a note if you feel like it, and without a date if you don't remember
- **Shows by episode**, with what's up next on the start page
- **Lists**: your own watchlist, and named ones you fill together with others
- **Where to watch**: your Jellyfin, your streaming services with direct links, or a search in [magpie](https://github.com/BennoCrafter/magpie), in the order you choose
- **Jellyfin** logs what you finish by itself
- **Letterboxd import** with ratings, reviews, tags and watchlist
- **A chat** that finds something for tonight, with a language model of your choice, for example on your own [Ollama](https://ollama.com). Optional
- **Claude** can read and fill your diary over MCP, but never delete
- Web app and a native app for iPhone and iPad (`ios/`, to build with Xcode), English and German

## Run it

You need a free [TMDB API key](https://www.themoviedb.org/settings/api).

```sh
cp .env.example .env   # put the key in
docker compose up -d
```

Open http://localhost:8017 and create the first account. It is the admin and can add others.
Everything lives in `data/`; back up `data/matinee.db` with `sqlite3 data/matinee.db ".backup copy.db"`.

matinee speaks plain HTTP and is meant for a home network or a VPN. Put a reverse proxy with HTTPS in front of it
before it faces the internet.

The yearly recap plays a lo-fi track. To hear something else, put your own `.mp3` or `.m4a` files into `data/recap/`:
they play one after another in a random order.

## Develop

```sh
uv venv venv --python 3.13 && uv pip install --python venv pytest ruff
TMDB_KEY=... venv/bin/python -m matinee      # http://localhost:8017
venv/bin/python -m pytest -q
cd web && pnpm install && pnpm dev           # the web app with live reload, against that server
open ios/Matinee.xcodeproj
```

The server has no dependencies beyond Python. The API is described in [docs/api.md](docs/api.md), plugins in
[docs/plugins.md](docs/plugins.md).

## Credits

Data and images come from TMDB. This product uses the TMDB API but is not endorsed or certified by TMDB. Streaming
availability comes from JustWatch. The direct links use an unofficial JustWatch endpoint and can be switched off.

The music in the recap is "Projector Screen" by HoliznaCC0, who gave the
[recording](https://freemusicarchive.org/music/holiznacc0/public-domain-lofi/projector-screen-lofi-happy-mp3/) to the
public domain (CC0).

MIT license.
