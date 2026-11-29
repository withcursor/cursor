# unblock-23 gemini plugin verify

Rows: CAPY-031, CAPY-312.

## Measured

- `pnpm --filter @flotilla/adapter-gemini exec vitest run src/index.test.ts`: 4/4 passed. Proves the gemini adapter declares image/audio/video media capability, passes `--file /tmp/demo.mp4` and the model to a fake executable named `gemini`, consumes streamed JSONL through `LocalTransport`, parses session/tool/text/usage/done events, and rejects video for the Claude Code and Codex manifests while accepting video and audio for Gemini.
- `pnpm --filter @flotilla/server exec vitest run src/plugin-verify/plugin-verify.test.ts`: 1/1 passed. Proves a signed MCP+skills plugin manifest is canonicalized without its signature, SHA-256 hashed, verified with an Ed25519 configured publisher key, reported as `Verified`, persisted in Postgres, and that tampered or unknown-publisher manifests report `Unverified`.

## Inferred

- Gemini CLI argument and stream shapes are fixture-compatible only; the live vendor CLI remains unverified because live vendor credentials and paid APIs are prohibited.

## Unverified

- Real Gemini CLI authentication, exact vendor flags, model behavior, marketplace publication flow, and browser rendering of marketplace verification state. No live vendor behavior is claimed.

Live check for mehdi: install/login the real `gemini` CLI, run one Gemini thread with a small video attachment, then verify one real marketplace plugin signed with the production publisher key.
