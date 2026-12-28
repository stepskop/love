# Love

A personal finance app. Start with [CLAUDE.md](CLAUDE.md) and [docs/](docs/). This repository must stay private, because `design/` shows real portfolio numbers.

## Run it

You need Node 22.18 or newer. npm installs everything else, including Postgres for development. The commands are the same on Windows, macOS and Linux.

```
npm install
npm run dev
```

Then open http://localhost:8080. Changes to the app and the server show up at once. The data is in `data/postgres`. Delete that folder to start again.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app, the server and Postgres |
| `npm run build` | Writes `dist`, with the server in one file and the web app |
| `npm test` | Builds, then runs every check and test |
| `npm run generate` | Updates the types after `api/openapi.yaml` changes, and the theme after `design/system` changes |

The browser tests need Chrome's test version once: `npx playwright install chromium`. For Firefox and Safari's engine too, run `npx playwright install` and set `ALL_BROWSERS=1`.

## Run your own server

You need Docker.

```
docker compose up -d
```

Then open http://localhost:8080. Only that computer can reach it, because there is no sign-in yet. To update, get the new code and run `docker compose up -d --build`.

**Back up** to the file `love.dump`:

```
docker compose exec db pg_dump -U love -Fc -f /tmp/love.dump love
docker compose cp db:/tmp/love.dump love.dump
```

**Restore** it. This replaces everything that is on the server:

```
docker compose stop love
docker compose cp love.dump db:/tmp/love.dump
docker compose exec db pg_restore -U love -d love --clean --if-exists /tmp/love.dump
docker compose start love
```

Without Docker, run `node dist/server.cjs` after `npm run build`, with these environment variables:

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | Your Postgres, such as `postgres://love:password@localhost:5432/love`. Required |
| `HOST` | Address to listen on. `127.0.0.1` if not set, which only this computer can reach |
| `PORT` | `8080` if not set |

## Try it on a phone

1. Install Expo Go on the phone, and connect it to the same Wi-Fi as the computer.
2. Run `npm run dev -- --phone 192.168.1.20` with your computer's address. `ipconfig` shows it on Windows.
3. Scan the code in the terminal. To see the web app instead, open `http://192.168.1.20:8080` in the phone's browser, and reload it after changes.

There is no sign-in yet, so everyone in that network can reach the test data while this runs.
