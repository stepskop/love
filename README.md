# Love

A personal finance app. Start with [CLAUDE.md](CLAUDE.md) and [docs/](docs/). This repository must stay private, because `design/` shows real portfolio numbers.

## Run it

You need Node 24.7 or newer, and pnpm. `corepack enable` gets you the pnpm that `package.json` names. pnpm installs everything else, including Postgres for development. The commands are the same on Windows, macOS and Linux.

```
pnpm install
pnpm dev
```

Then open http://localhost:8080 and create an account. It is only in the database on your computer. Changes to the app and the server show up at once. The data is in `data/postgres`. Delete that folder to start again.

| Command | What it does |
| --- | --- |
| `pnpm dev` | Starts the app, the server and Postgres |
| `pnpm reset-password me@example.com` | Sets a new password while `pnpm dev` runs |
| `pnpm run build` | Writes `dist`, with the server in one file and the web app |
| `pnpm desktop` | Builds the desktop app, see below |
| `pnpm test` | Builds, then runs every check and test |
| `pnpm generate` | Updates the types after `api/openapi.yaml` changes, and the theme after `design/system` changes |

The browser tests need Chrome's test version once: `pnpm exec playwright install chromium`. For Firefox and Safari's engine too, run `pnpm exec playwright install` and set `ALL_BROWSERS=1`.

## Run your own server

You need Docker.

```
docker compose up -d
```

Then open http://localhost:8080 and create your account. You are the admin of the server. To let others in, open Server, the round button beside Settings, and add them or send them an invite. To let everyone who reaches the server have an account, set `SIGN_UP=open`.

Only that computer can reach it. **To use it from other devices,** put a proxy with https in front of it, such as Caddy, and let it pass on `X-Forwarded-Proto`. Create your account before you do that, because the first person to open a new server gets it. In your home network it also works without https: change the port in `compose.yaml` to `8080:8080`. Everyone in that network could then read what is sent, passwords included.

**Someone forgot their password?** Set a new one in Server. **You forgot yours?** This asks for a new one, and signs out every device:

```
docker compose exec love node server.cjs reset-password me@example.com
```

To update, get the new code and run `docker compose up -d --build`.

One person can save a backup of their data in Settings. For the whole server, with all accounts, **back up** to the file `love.dump`:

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

The access keys of connected apps, such as Trading 212, are encrypted in that backup. What opens them is in the volume `keys`, not in the file. On a new computer without it, disconnect and connect those apps again.

Without Docker, run `node dist/server.cjs` after `pnpm run build`, with these environment variables:

| Variable | Meaning |
| --- | --- |
| `DATABASE_URL` | Your Postgres, such as `postgres://love:password@localhost:5432/love`. Required |
| `HOST` | Address to listen on. `127.0.0.1` if not set, which only this computer can reach |
| `PORT` | `8080` if not set |
| `KEY_FILE` | A file with the key that encrypts the access keys of connected apps, such as `/var/lib/love/love.key`. The first start makes it. Without it, no apps can be connected |
| `SIGN_UP` | `open` lets everyone create an account. Otherwise only the first person can, and people with an invite |

## Try it on a phone

1. Install Expo Go on the phone, and connect it to the same Wi-Fi as the computer.
2. Run `pnpm dev --phone 192.168.1.20` with your computer's address. `ipconfig` shows it on Windows.
3. Scan the code in the terminal. To sync it with the computer, choose "On this device and a server" and enter `http://192.168.1.20:8080`. To see the web app instead, open `http://192.168.1.20:8080` in the phone's browser, and reload it after changes.

Everyone in that network can reach the server while this runs, so create your account first.

### On an iPhone without Expo Go

This needs a Mac with Xcode, and a free Apple account signed in to Xcode. The app stops opening after 7 days, and then has to be installed again. Your data on the phone stays if you install over it.

1. Connect the iPhone with a cable.
2. In `apps/app`, run `pnpm exec expo run:ios --device --configuration Release`. It asks for a bundle identifier the first time, any name that nobody else uses.

Without `--device` it opens in the simulator on the Mac.

## The Mac app

It keeps its data on the Mac and works without a server. This needs Xcode's command line tools (`xcode-select --install`) and [Rust](https://rustup.rs) 1.94 or newer. The first build takes several minutes and about 2 GB of disk space.

1. Run `pnpm desktop`.
2. Drag `Love.app` from `apps/desktop/src-tauri/target/release/bundle/macos` to Applications.

To update, get the new code and do the same again. Your data stays. If you use a server, macOS then asks once whether Love may use your keychain, because it can't tell that the new build is the same app.

After changing the code in `apps/desktop/src-tauri`, run `cargo test` there. `pnpm test` doesn't include it.

## Files for all devices

On GitHub, open Actions, **Build apps**, and press Run workflow. Choose what to build. Mac, Windows and Linux take about 15 minutes, and Android about 30. The files are then at the bottom of the run, each in a zip, for 7 days.

| File | For |
| --- | --- |
| `love-mac` | `.dmg` for macOS 13 or newer, Apple silicon and Intel in one |
| `love-windows-x64`, `love-windows-arm64` | `.exe` that installs Love, without admin rights. Most computers are x64 |
| `love-linux-x64`, `love-linux-arm64` | `.AppImage`, which runs on most systems without installing, and `.deb` for Debian and Ubuntu |
| `love-android` | `.apk` for Android phones and tablets |

There is no file for the iPhone, because Apple allows that only with a paid developer account.

None of them is signed by a known developer, so each system warns once:

- **Mac:** open it, close the warning, then press Open Anyway in System Settings, Privacy & Security.
- **Windows:** press More info, then Run anyway.
- **Android:** allow the app that opens the file, such as the browser, to install apps.

The `.apk` is signed with the test key that every Expo project has. Use it only for yourself and people you know. Before it is shared more widely, it needs its own key, and then everyone has to install it again.

A private repository has a limited number of minutes for this each month, and on a Mac each counts as ten.
