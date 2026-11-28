# Optional Devin CLI adapter

Status: off by default. Set `FLOTILLA_ADAPTER_DEVIN_CLI=1` on the server and use the optional `deploy/thread-devin.Dockerfile` image. Nothing is enabled by compose, `make verify`, or the default thread image.

## Terms and cost note

Devin platform terms §2(iii) ban using the service to build competing products; Flotilla may overlap, so enabling this adapter is mehdi's call. It only runs the owner's own threads. SWE-2 is free in Desktop/CLI through Nov 30, 2026 (Pacific) and SWE-2.1 through Dec 8, 2026 (Pacific); paid quota applies afterward.

The adapter invokes the official unmodified `devin` CLI with the owner's own vendor login. Flotilla never reads, copies, stores, logs, or proxies Devin credentials. Live login is manual inside the thread sandbox:

```sh
devin auth login --force-manual-token-flow
```

The adapter sets `XDG_DATA_HOME=/home/node/.claude/.devin-xdg` so the CLI keeps its own token inside the existing per-user vendor-login volume. It strips `DEVIN_MODEL` and `DEVIN_REFUSAL_FALLBACK`, always passes `--model` explicitly, refuses Ultrafast models, and never passes `--cloud` or uses handoff/ssh/acp surfaces.

`--permission-mode dangerous` is used only because the Flotilla thread container is the sandbox (cap-drop ALL plus egress gate); Devin CLI interactive approval modes are unsuitable for non-interactive print mode.

Build (the handoff's `p1-fix02` base tag was absent, so this uses the Makefile tag):

```sh
docker build -f deploy/thread-devin.Dockerfile -t flotilla-thread-devin:dev .
```

Unverified: real login, real model output format, real egress hosts, real exit codes, and behavior after the free windows end. No real Devin account or network call was used.
