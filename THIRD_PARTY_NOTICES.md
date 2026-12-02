# Third-party notices

Runtime and development dependencies are licensed MIT, Apache-2.0, BSD, or ISC. No AGPL/GPL/SSPL dependency is intentionally included.

- hono, @hono/node-server, zod, pg, @modelcontextprotocol/sdk, msw, vitest, tsx, oxlint, @types/node, @types/pg, @types/dockerode — MIT
- drizzle-orm, drizzle-kit, dockerode, typescript, @playwright/mcp — Apache-2.0 or MIT as published by their packages
- chromium — BSD-3-Clause; Xvfb/xserver — MIT/X11; installed unmodified as Debian external binaries in the optional computer image

No copied third-party code is included in this unit.

- Lima/QEMU — external user-installed programs for the optional Lima backend; Flotilla invokes them unmodified and does not bundle or link QEMU (GPL-2.0) or Lima.

## Native desktop font assets
- Inter (`apps/desktop/crates/flotilla-ui-kit/assets/fonts/Inter.ttf`), SIL Open Font License 1.1, copyright the Inter project authors.
- JetBrains Mono (`apps/desktop/crates/flotilla-ui-kit/assets/fonts/JetBrainsMono.ttf`), SIL Open Font License 1.1, copyright JetBrains.
- `Inter-Medium.ttf` and `Inter-SemiBold.ttf` in the same folder are static instances of that Inter file (fontTools instancer, wght 500/600), same license. `InterDisplay-Medium.ttf`, `InterDisplay-SemiBold.ttf`, and the web WOFF2 Display cuts are from the official Inter 4.1 release, same license.
- The web app ships WOFF2 conversions of the same two fonts (`apps/web/src/fonts/`), same licenses.

## Native desktop transport crates
- `ureq`, MIT OR Apache-2.0.
- `native-tls`/platform TLS binding crates, MIT OR Apache-2.0/OpenSSL as applicable; exact resolved crate licenses are enforced by `cargo deny`.


- `tungstenite` — MIT OR Apache-2.0. Blocking WebSocket client/server handshake and framing for computer live-view tests.
## Native desktop credential storage crates
- `keyring` — MIT OR Apache-2.0. OS keychain access for desktop sign-in credentials.
- `secret-service`, `zbus` and async/support transitive crates used by Linux keychain access — MIT/Apache-2.0-family licenses as resolved; exact licenses are enforced by `cargo deny`.
- jose 6.2.18 — MIT — OIDC/JWT verification in cloud credential tests.
- Thread-image external binaries/packages: Go (BSD-3-Clause), Rust/Cargo (MIT/Apache-2.0), Ruby (BSD-2-Clause), Docker CLI/Compose and kubectl (Apache-2.0), GitHub CLI (MIT), PostgreSQL client (PostgreSQL License), OpenJDK and MariaDB/MySQL client (GPL-family unmodified external binaries in the optional thread image; Flotilla core does not link or depend on them).
- `playwright-core` (Apache-2.0): browser automation used by visual checks; Playwright ffmpeg helper is an unmodified external binary used only for recorded videos.
- `qrcode` (MIT): terminal QR rendering for first-run flotilla-runner device pairing.
- Sysbox/sysbox-runc — Apache-2.0 — optional external host container runtime for CAPY-208 nested containers. Flotilla does not bundle, link, or install it; operators install it on the Docker host.

## OpenBot
- CopilotKit OpenBot (`https://github.com/CopilotKit/OpenBot`), MIT License, copyright (c) 2026 CopilotKit. The zero-touch install-token setup pattern adapted for `./flotilla` and local sign-in follows OpenBot's MIT-licensed approach; the full license text was reviewed at `/tmp/openbot/LICENSE` and no AGPL code is included.
