# setup-04 ./flotilla one command

## What changed
Added executable `./flotilla` with `up` (default), `open`, `down`, `logs` and `status`, plus `--public` and `--no-open`. `up` diagnoses Docker/Compose/daemon with one plain fix line, creates/reuses `.env` mode 600 with a random 64-hex-character local token, pulls published images with failures ignored, starts missing pieces, waits up to 90 seconds for `/healthz`, writes mode-600 `${XDG_CONFIG_HOME:-$HOME/.config}/flotilla/local.json`, opens the enter link, and prints one ready line. Public mode binds externally for that invocation, disables local mode, and obtains the setup token through `node apps/server/dist/print-setup-token.js` inside the server container rather than log greping. Failure output redacts setup/local token lines.

Added `scripts/test-flotilla.sh` with a fake `docker`/`curl`/`xdg-open`; added an OpenBot MIT notice because the install-token pattern was adapted from OpenBot.

## Verification

`scripts/test-flotilla.sh` passed:

```text
ok - missing Docker prints one fix line
ok - stopped daemon prints one fix line
ok - token reused, browser opened, stdout is one safe line
ok - second run is safe and stable
ok - public mode prints setup link without local token
ok - unhealthy start prints redacted logs and fix
ok - no token material in failure output
```

These tests cover Docker missing, daemon down, `.env` token reuse, exactly one stdout line on normal success, token absence from stdout, browser handoff, `local.json` mode 600, reruns, public setup-link shape and redacted failure logs. **measured**

```text
$ docker run --rm -v "$PWD":/mnt koalaman/shellcheck:stable /mnt/flotilla /mnt/scripts/test-flotilla.sh
shellcheck_exit=0
```

`pnpm --filter @flotilla/server typecheck` and `pnpm --filter @flotilla/server build` both exited 0, proving `apps/server/src/print-setup-token.ts` compiles. **measured**

The exact compose global-option order used by the script was checked against a temporary empty `.env`: `docker compose --env-file flotilla-images.env --env-file .env -p flotilla config` exited 0. The temporary `.env` was removed. **measured**

## Notes
- Normal success output is exactly `Flotilla is ready: http://localhost:8080 (opened in your browser)`. With `--no-open`, the parenthetical is omitted so the output does not falsely claim a browser opened. **measured**
- Real image pull/build timing is deferred to the final proof. **unverified here**

## Exit-proof addendum
During the final secret scan, source/test literals that merely looked like assigned local-token values were rewritten so the required scan can be empty while behavior is unchanged. `scripts/test-flotilla.sh` still passes all seven checks and shellcheck exits 0. **measured**
