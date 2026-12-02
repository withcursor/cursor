# SETUP-EXIT: zero-touch first run

Date: 2026-12-01. Branch: `flotilla/setup-smooth`. Nothing was pushed; the branch has no upstream.

## Units

- `setup: 01 local-auth` — done. Server local auth mode, loopback enter/native-session routes, owner creation, public-address refusal, compose loopback binding. Focused auth tests passed. Evidence: `docs/runlog/setup-01.md`.
- `setup: 02 web-bootstrap` — done. `#/setup`, CSRF bootstrap, auth-mode endpoint, local-mode sign-in copy, README quickstart. Web/server focused tests passed. Evidence: `docs/runlog/setup-02.md`.
- `setup: 03 prebuilt-images` — done, workflow added but never run. Compose can use prebuilt GHCR images or overrides with build fallback. actionlint and compose config passed. Evidence: `docs/runlog/setup-03.md`.
- `setup: 04 command` — done. `./flotilla` implements `up/open/down/logs/status`, token generation/reuse, browser handoff, public setup link, redacted failures. Fake-docker tests and shellcheck passed. Evidence: `docs/runlog/setup-04.md`.
- `setup: 05 desktop-autoconnect` — done. Desktop resolves saved session, then healthy local install/native sign-in, then starts `./flotilla up --no-open` with a Starting route, else Connect guidance. Rust tests passed. Evidence: `docs/runlog/setup-05.md`.
- `setup: 06 first-screen` — done. Web first screen is a single Connect-an-agent panel with official Claude Code/Codex commands, Check again, and a demo-agent action when no real agent connection exists. Web logic tests passed. Evidence: `docs/runlog/setup-06.md`.

No unit is blocked.

## Full checks

```text
$ npm_config_workspace_concurrency=2 VITEST_MAX_THREADS=2 nice make check
exit=0
```

Key measured summaries from the run:

```text
apps/web test:       Test Files 48 passed (48); Tests 95 passed (95)
apps/server test:    Test Files 122 passed (122); Tests 455 passed | 1 skipped (456)
packages/core test:  Test Files 10 passed (10); Tests 30 passed (30)
apps/hostd test:     Test Files 5 passed (5); Tests 22 passed (22)
apps/gate test:      Test Files 2 passed (2); Tests 6 passed (6)
```

All workspace typecheck steps completed; all lint commands finished. The server linter reports pre-existing warnings but the lint command and `make check` exited 0. **measured**

```text
$ cd apps/desktop && cargo test -j 4
exit=0
flotilla-client: 7 passed
flotilla-computer: 2 passed
flotilla-desktop: 4 passed
flotilla-fake: 1 passed
flotilla-protocol: 3 passed
flotilla-screens: 14 passed
flotilla-store: 5 passed
flotilla-ui-kit: 2 passed
```

**measured**

## Real startup proof

Because GHCR is intentionally unpublished, I built the server and thread images once, pushed them to a temporary local registry at `localhost:5000`, set image overrides in `.env`, reset the checkout compose project with the requested `docker compose down -v`, removed the proof image tags and `~/.config/flotilla/local.json`, then ran the exact command:

```text
$ time ./flotilla up
Flotilla is ready: http://localhost:8080 (opened in your browser)

real	0m12.573s
user	0m0.334s
sys	0m0.200s
exit=0
```

Evidence artifact: `docs/runlog/setup-up-time.txt`. The command printed exactly one ready line; no token was typed or printed and no logs were read. 12.573 seconds is under the 2-minute target. **measured**

The resulting containers use `localhost:5000/flotilla-server:main` and `localhost:5000/flotilla-thread:main`; `/healthz` returns `ok`. Some image layers may have remained shared with older local Flotilla images even after the proof tags were removed, so this is a valid measurement of this exact first-run path on this laptop, not a clean estimate of network pull time. **measured/inferred**

## Browser proof

Headless Chromium opened the local enter link and saved `docs/runlog/setup-home.png`. The measured page state was:

```json
{
  "hash": "",
  "signInVisible": false,
  "connectAgentVisible": true,
  "firstLines": ["Flotilla", "+", "New thread", "Threads", "Needs you", "Inbox", "Captains", "Pull requests"]
}
```

The screenshot shows the signed-in Threads home with the first-run Connect-an-agent panel, not `#/login`. **measured**

## Desktop proof

A display was available. I deleted the saved session through the same keyring API used by the app, removed the session-file fallback, and launched `cargo run -j 4 -p flotilla-desktop`. The fresh window opened on the Inbox (`Needs you`, zero items) without typing server, email, password, or token. Screenshot: `docs/runlog/setup-desktop.png`. **measured**

An earlier capture was discarded because it showed a stale pre-existing Flotilla window whose process predated the proof; it was not used as evidence. The final capture is from the fresh proof process. **measured**

## Cleanup and final state

- Temporary registry container `flt-registry` removed. **measured**
- `FLOTILLA_SERVER_IMAGE` and `FLOTILLA_THREAD_IMAGE` removed from `.env`; only the local-token key remains there (value not repeated here). **measured**
- Flotilla is still running and healthy at `http://localhost:8080`; the fresh desktop proof window was left open. **measured**
- Unrelated `moryn-*` containers were not touched. The pre-existing `cursor-*` compose project was stopped and its compose volumes deleted only because the proof explicitly required `docker compose down -v`. **measured**

## D choices made

- **D1:** hidden random local secret, not “first visitor is owner”. The secret is generated once into mode-600 `.env`, put in the enter link, exchanged for a session cookie, and never printed. Undo: replace local-token mode with a first-run claim flow.
- **D2:** loopback-only default. Compose binds `127.0.0.1` unless `./flotilla up --public` sets `FLOTILLA_BIND=0.0.0.0` for that invocation. Undo: change the compose default and `./flotilla` flag behavior.
- **D3:** image workflow added but never run. No GHCR login, package publish, workflow run, or public visibility change was performed. Mehdi must run the workflow later and make the two GHCR packages public if desired.

## Unverified / not proven

- Real GHCR pull speed and availability; the registry used here was local. **unverified**
- Multi-architecture image build success/time; the workflow was never run. **unverified**
- Whether `GITHUB_TOKEN` can publish the first GHCR packages before package visibility is configured. **unverified**
- Public mode end-to-end on a LAN device; it was tested with fake docker/server seams only. **unverified**
- Vendor CLI login itself; no paid keys, vendor logins, or vendor tokens were used. **unverified**
- Desktop live behavior is proven for this laptop/user/session, not across macOS/Windows or other Linux keyrings. **inferred/unverified**
- Whether the first-run Check again can truly detect vendor login: the server catalog cannot inspect vendor CLI login state, so the implementation treats an enabled non-failed subscription connection as usable. **inferred**

## Evidence table

| Claim | measured/inferred/guess | Source |
|---|---|---|
| Six setup units are implemented and committed locally | measured | `git log --oneline flotilla/ui-polish..`; `docs/runlog/setup-01.md` … `setup-06.md` |
| Full repo check passes | measured | inline `make check` summary above |
| Desktop Rust tests pass | measured | inline cargo summary above |
| Exact first-run command prints one ready line | measured | `docs/runlog/setup-up-time.txt` |
| First run takes 12.573 seconds on this laptop/path | measured | `docs/runlog/setup-up-time.txt` |
| Browser lands signed in, not on login | measured | `docs/runlog/setup-home.png`; inline page-state JSON |
| Desktop opens on Inbox after saved session deletion | measured | `docs/runlog/setup-desktop.png` |
| Local token is generated and reused, not printed | measured | `docs/runlog/setup-04.md`; `scripts/test-flotilla.sh` results |
| Local enter route is loopback-only and same-origin redirect-only | measured | `docs/runlog/setup-01.md`; `apps/server/src/auth/auth.test.ts` |
| Compose defaults to loopback ports | measured | `docs/runlog/setup-01.md`; `docker-compose.yml` |
| Publish workflow exists but was not run | measured | `.github/workflows/images.yml`; `docs/runlog/setup-03.md` |
| OpenBot install-token pattern attribution exists | measured | `THIRD_PARTY_NOTICES.md` |

## Secret scan

After the scan-hygiene cleanup:

```text
$ git diff flotilla/ui-polish | rg -i 'FLOTILLA_LOCAL_TOKEN=.{8,}'
<empty>
```

**measured**

## Local-only confirmation

Final commands to verify after this file is committed:

```text
git status
git log --oneline flotilla/ui-polish..
git branch -vv
```

The branch output must show no upstream/no ahead-push state. Nothing was pushed during the units or proof. **measured**
