# Flotilla

Flotilla is an open-source, self-hostable rebuild of [Capy](https://capy.ai): threads where coding agents work on isolated machines (Docker containers), with projects, pull requests, reviews, Captains and automations, all on your own host.

Status: pre-release on branch `flotilla/p1`. Row-by-row parity is tracked in `docs/plan/PARITY.md`.

## Requirements

- Docker with Compose v2 (the server talks to the Docker socket to start thread machines)
- 4+ GB of free RAM
- git

## Quickstart

```sh
git clone -b flotilla/p1 https://github.com/flotilla-ai/flotilla.git
cd flotilla
./flotilla up
```

`up` downloads the images it can, builds anything missing, starts Flotilla and opens <http://localhost:8080> already signed in. The sign-in proof is a random local token written once to `.env` (mode 600, git-ignored); it is never printed. Later, `./flotilla open` opens a fresh sign-in link, `./flotilla logs` shows logs, and `./flotilla down` stops the services.

The code is on branch `flotilla/p1` until it is merged into `main` (`main` has no compose file yet). The first start is about a minute once images are published; a source build is slower.

### Public server

Loopback is the default. For LAN or a public host, run `./flotilla up --public`. This disables local token sign-in, binds the ports externally, and prints a one-time setup link. The link opens `#/setup`, where the first visitor creates the owner account. After setup, sign in with email and password.

## Ports

| Port | Use |
|---|---|
| 8080 | web UI and API |
| 8081 | previews of ports opened inside thread machines |

## Optional configuration

Names only; see `.env.example`. None is needed for the quickstart.

| Variable | Use |
|---|---|
| `GITHUB_TOKEN` | GitHub personal access token for repos and pull requests |
| `FLOTILLA_PUBLIC_URL` | public base URL of the server, used in links and OAuth callbacks |
| `FLOTILLA_MASTER_KEY_FILE` | path of the secrets vault master key (compose sets it; generated on first use) |
| `FLOTILLA_DOMAIN` | host name used to build UI and preview URLs (compose sets `localhost`) |

## Claude and Codex

Flotilla runs the official, unmodified `claude` and `codex` CLIs, which are installed in the thread image. You log each one in with your own account, using the CLI's own flow: `claude auth login` and `codex login`. Flotilla never stores or proxies Claude.ai session tokens. If a thread fails before the first agent message, see "Codex or Claude needs reconnecting" in `docs/TROUBLESHOOTING.md`.

## Development

```sh
corepack enable && pnpm install
make check     # typecheck, tests, lint (server tests start throwaway postgres:16 containers)
make verify    # make check, then build the thread image, compose up, /healthz, compose down
```

## What was verified

Measured on a Linux VM on 2026-11-28, on `flotilla/p1` at `144219a`: `docker compose up -d --build --wait`, `/healthz` printing `ok`, `POST /api/v1/auth/setup` (201), login, creating a `fake` thread and its event stream ending in `run.ended`, and `GET /` on 8080 returning the web UI HTML.

Unverified:
- Admin setup, login and thread creation through the web UI in a browser (only the API path was run).
- `claude auth login` and `codex login` (they need a real vendor account).
- `GITHUB_TOKEN` and `FLOTILLA_PUBLIC_URL` with real values.
- Previews on 8081 (the port answers; no preview was opened).

## More

- [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)
- [docs/plan/](docs/plan/): spec, parity ledger, progress, decisions
