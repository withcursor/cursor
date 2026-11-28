# Native decisions log

| Date | Question | Options | Choice | Why | Undo |
|---|---|---|---|---|---|
| 2026-11-28 | Desktop shell technology | Tauri 2 vs native Rust + GPUI | Native Rust + GPUI | mehdi decision in `DEVIN-GOAL-NATIVE.md`; thin client beside existing server | Reopen decision before implementation if GPUI spike fails |
| 2026-11-28 | CAPY-227/CAPY-241 text | Edit SPEC/CAPY rows vs leave unblock-owned rows | Leave rows unchanged | SPEC supersedes PWA/tray assumptions for this run, but unblock owns CAPY rows | Update only after `UNBLOCK-EXIT.md`, if allowed |
| 2026-11-28 | GPUI source | git pin of Zed vs gpui-component crates.io facade | gpui-component 0.11.0 plus exact gpui-pre 0.3.14 behind `flotilla-ui-kit` | measured crates.io Apache-2.0 metadata and snapshot provenance; easier Cargo resolution than whole Zed workspace; supply-chain risk recorded | swap facade to a pinned Zed git dependency in a dedicated unit |
| 2026-11-28 | xim/wgpu licenses | unverified vs measured crates.io metadata | accept | xim is MIT; wgpu/naga are MIT OR Apache-2.0 by crates.io metadata | remove if `cargo deny` contradicts metadata |
| 2026-11-28 | Transitive license exceptions | block GPUI vs permit MPL/CC0/0BSD | permit with review | measured cargo-deny output: MPL-2.0 only in font/platform build chain, CC0-1.0 in notify/tiny-keccak, 0BSD in enum-iterator; all non-strong-copyleft and unavoidable for the selected GPUI stack | replace GPUI source or remove dependency if mehdi rejects |
| 2026-11-28 | Session credential storage | file-only vs OS keychain with 0600 fallback | keychain first, 0600 file fallback | keyring is explicitly specified; the file fallback keeps headless Linux usable; server URL stays with credentials so startup can reconnect without user input | remove keychain backend if platform support proves unreliable |
