# Love

A personal finance app. Start with [CLAUDE.md](CLAUDE.md) and [docs/](docs/). This repository must stay private, because `design/` shows real portfolio numbers.

## Run it

You need Node 22.18 or newer and Go 1.27 or newer. The commands are the same on Windows, macOS and Linux.

```
npm install
npm run dev
```

Then open http://localhost:8080. Changes to the app show up at once. After changing the server, start it again.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app and the server |
| `npm run build` | Writes `bin/loved`, one file with the server and the web app |
| `npm test` | Builds, then runs every check and test |
| `npm run generate` | Updates the TypeScript and Go types after `api/openapi.yaml` changes |

The browser tests need Chrome's test version once: `npx playwright install chromium`. For Firefox and Safari's engine too, run `npx playwright install` and set `ALL_BROWSERS=1`.

## Try it on a phone

1. Install Expo Go on the phone, and connect it to the same Wi-Fi as the computer.
2. Run `npm run dev -- --phone 192.168.1.20` with your computer's address. `ipconfig` shows it on Windows.
3. Scan the code in the terminal.

There is no sign-in yet, so everyone in that network can reach the test data while this runs.
