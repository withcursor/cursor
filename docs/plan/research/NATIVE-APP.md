# NATIVE-APP.md: Flotilla native desktop app (Rust + GPUI)

Written Nov 28, 2026 (PKT). Decision by mehdi: build a **native Rust desktop app on GPUI** (Zed's UI framework) instead of Electron or Tauri, and **redesign the UI** so it is far better than today's. Labels: **[measured]** I read it in a primary source or in this repo; **[inferred]** follows from measured facts; **[guess]** my judgement, not checked. Public sources only. Zuse is **AGPL-3.0**: ideas and layout only, no code, no assets.

---

## 0. The short version (plain words)

- GPUI is **Apache-2.0**, so we can use it in core. The danger is not GPUI. It is accidentally pulling in a Zed *editor* crate, which is GPL. A `cargo-deny` gate stops that.
- The native app is a **thin client**. It talks to the same Flotilla server the web app talks to (HTTP + SSE + one WebSocket). So `docker compose up` self-hosting stays exactly as it is, and the web UI stays for phones and browsers.
- Biggest risks: **Linux/Wayland** (you run Hyprland; Zed has open fractional-scaling bugs), **Windows** (it works, but nobody on our side can test it), and the **live computer view** (works today, but only as screenshots over a WebSocket).
- The look: dark greys and black, **orange only when something needs you**. The home screen is a **Needs-you inbox**, not an empty prompt box.
- About 22 build units (`native-01..22`), rows `NATIVE-001..022`, in a new `apps/desktop` Cargo workspace. No migrations, no server edits.

---

## 1. GPUI research

### 1.1 License verdict

| Fact | Label | Source |
|---|---|---|
| `crates/gpui/Cargo.toml` says `license = "Apache-2.0"`, version `0.2.2`, `publish = true`, "pre-1.0, breaking changes between versions" | measured | https://raw.githubusercontent.com/zed-industries/zed/main/crates/gpui/Cargo.toml , https://raw.githubusercontent.com/zed-industries/zed/main/crates/gpui/README.md |
| `crates/gpui/LICENSE-APACHE` is a link to the repo-root `LICENSE-APACHE` (Zed Industries, 2022-2025). There is no `LICENSE-GPL` inside `crates/gpui` (404). Repo root also carries `LICENSE-GPL` for the editor | measured | https://raw.githubusercontent.com/zed-industries/zed/main/crates/gpui/LICENSE-APACHE , https://raw.githubusercontent.com/zed-industries/zed/main/LICENSE-GPL |
| These workspace crates all declare `license = "Apache-2.0"`: `gpui_platform`, `gpui_macos`, `gpui_linux`, `gpui_windows`, `gpui_web`, `gpui_wgpu`, `gpui_util`, `gpui_shared_string`, `scheduler`, `collections`, `sum_tree`, `refineable`, `http_client` | measured | `crates/<name>/Cargo.toml` in https://github.com/zed-industries/zed |
| GitHub's own license detector shows the Zed repo as "NOASSERTION" (mixed) | measured | https://api.github.com/repos/zed-industries/zed |
| `gpui`'s dependency list (read in full) contains no Zed editor crate, only the Apache crates above plus third-party crates (taffy, accesskit, resvg, usvg, image, etc.). Their individual licenses are **not yet checked** | measured (list) / unverified (licenses) | gpui `Cargo.toml` |
| Linux/web build pulls two git deps: `zed-industries/xim-rs` and a pinned `gfx-rs/wgpu` (`naga`) rev. Their licenses are unverified | measured / unverified | `gpui_linux/Cargo.toml`, `gpui_wgpu/Cargo.toml` |

**Verdict: GPUI and its `gpui_*` platform crates are Apache-2.0 and allowed in core.** Zed's editor, workspace, project, language and collab crates are GPL/AGPL and are **forbidden**. Rule for Devin: depend only on the Apache allow-list; `cargo deny check licenses bans` runs in CI with `allow = [Apache-2.0, MIT, BSD-2/3, ISC, Unicode-3.0, Zlib, MPL-2.0 only if a decision says so]` and a `bans` list that rejects any crate whose source is the Zed repo and is not on the allow-list.
Fonts are assets, not code. Inter and JetBrains Mono are SIL OFL 1.1. [guess: fine to ship; log in `DECISIONS-LOG-NATIVE.md` and `THIRD_PARTY_NOTICES.md`.]

### 1.2 How do we get the crate?

- **Official crates.io `gpui` is stale.** Latest is `0.2.2`, published Oct 22, 2025, while `main` has since split into `gpui` + `gpui_platform` + `gpui_macos/linux/windows/web/wgpu` [measured: https://crates.io/api/v1/crates/gpui ; Zed `crates/` listing]. `gpui_macos` is on crates.io at `0.1.1` (Oct 11, 2026) but `gpui_platform`, `gpui_linux`, `gpui_windows`, `gpui_web` are not [measured].
- **Third-party weekly snapshots exist.** `gpui-pre`, `gpui-pre-platform`, `gpui-pre-web`, `gpui-pre-macros`, `gpui-pre-sum-tree` at `0.3.14` (Nov 23, 2026), Apache-2.0, repository link points at Zed, owner is one GitHub user (`huacnlee`, a Longbridge engineer) [measured: crates.io API]. `gpui-component` 0.11.0 and `gpui-kit` 0.11.0 pin them with `=0.3.14` [measured: https://crates.io/api/v1/crates/gpui-component/0.11.0/dependencies]. Supply-chain note: this is a republish of Zed code by an individual [inferred risk].
- **Option A, git dependency** on `zed-industries/zed` at a pinned commit for `gpui` + `gpui_platform`. Official source, but Cargo needs the whole Zed workspace resolvable, and builds are slower. **Option B, `gpui-component` from crates.io** (brings `gpui-pre =0.3.14`). Easiest, gives 75+ components.
- **Recommendation (guess):** Option B, wrapped behind our own `flotilla-ui-kit` crate so we can swap to Option A later. Commit `Cargo.lock`, `cargo vendor`-able, bump only in a dedicated unit with a build + screenshot check. Unit `native-01` is a spike that proves the build on Linux and records the choice.

### 1.3 Platforms

| Platform | What the measured sources say | Risk for mehdi |
|---|---|---|
| **macOS** | Metal renderer, `gpui_macos`; needs Xcode to build (the `runtime_shaders` feature exists for building without the Metal compiler); text needs the `font-kit` feature or no glyphs draw [measured: gpui README, `gpui_platform` features]. | Low runtime risk. M1 8GB: a full Rust + GPUI compile is heavy [guess]; build in CI and ship artifacts. |
| **Linux** | `gpui_linux` with `wayland` and `x11` backends; renderer is `wgpu` (Vulkan, GL). Zed replaced its old Blade renderer with wgpu (PR #46758, closed-issue note dated Mar 18, 2026). **Vulkan is required**: no libvulkan means a startup exit with a GPU-init error [measured: https://github.com/zed-industries/zed/issues/49131]. | **Highest.** Open Wayland issues: window vanishes after "Protocol error 2 on object wl_surface" at fractional scale (#66913, Nov 13, 2026); blurry at fractional scale on one compositor (#65032, Oct 2026); an older Hyprland+AMD RADV "no window appears" report (#37918) was closed because the renderer changed, not because it was shown fixed [measured: https://github.com/zed-industries/zed/labels/platform%3Alinux%2Fwayland , https://github.com/zed-industries/zed/issues/37918]. Fractional-scale design flaw is discussed in https://github.com/zed-industries/zed/discussions/43869 [measured]. Whether it works on mehdi's Omarchy/Hyprland laptop is **unverified until he runs it**. |
| **Windows** | Stable and shipped: Zed 1.30.2 (Nov 25, 2026) runs on it; Win32 windowing, DirectWrite text, new DirectX 11 renderer; needs a DX11-capable GPU; VMs work with degraded speed [measured: https://zed.dev/windows , https://zed.dev/docs/windows , https://zed.dev/releases/stable]. | Medium for us: Devin can only cross-check; real run needs mehdi's PC. |
| **Browser (WASM)** | `gpui_web` merged Feb 26, 2026 (PR #50228): `wasm32-unknown-unknown`, **one window, one canvas**, WebGPU with WebGL2 fallback, no system fonts, no filesystem, threads only with special headers [measured: https://github.com/zed-industries/zed/pull/50228 , https://docs.rs/gpui-ce/latest/gpui/_documentation/guides/web/index.html]. | We keep the React web UI for phone/browser (CAPY-233). GPUI-Web is a later experiment [guess]. |

### 1.4 Component libraries

| Library | License | Notes |
|---|---|---|
| **gpui-component** (now part of "GPUI Kit", `longbridge/gpui-component` → `gpui-kit`) | Apache-2.0 (LICENSE-APACHE read; crates.io) | v0.11.0 on Nov 23, 2026, 843k downloads, weekly releases. Claims: 75+ components, dock layout, virtual lists/tables, Markdown, code editor (Tree-sitter), webview crate, WASM, AccessKit, headless UI tests [vendor claims; README: https://raw.githubusercontent.com/longbridge/gpui-component/main/README.md]. Used by Longbridge Pro (rewritten from Electron to GPUI for performance, per a Zed blog spotlight cited in a third-party summary) [inferred]. Crate names and structure changed recently (`gpui-component` → `gpui-kit` + `gpui-base`), so expect churn. |
| `alacritty_terminal` (for a later terminal pane) | Apache-2.0 | crates.io 0.26.0 [measured]. Later. |
| `wry` (webview) | Apache-2.0 OR MIT | crates.io 0.58.2 [measured]. Later; only if an in-app browser is wanted. |
| `vnc-rs` | MIT OR Apache-2.0 | crates.io 0.6.1 [measured]. Later: native RFB for streamed desktops (B3). |
| `keyring`, `reqwest-eventsource`, `eventsource-stream`, `notify-rust` | MIT OR Apache-2.0 | crates.io [measured]. |

### 1.5 Accessibility, text input, maturity

- **Accessibility:** GPUI integrates **AccessKit** (`accesskit` is a gpui dependency; `_accessibility.rs` guide and an `a11y` example exist; `gpui_windows` pulls `accesskit_windows`). You set an element id plus a `role`, and click handlers register accessible actions automatically [measured: https://raw.githubusercontent.com/zed-industries/zed/main/crates/gpui/src/_accessibility.rs]. How complete screen-reader support is on Linux/Windows is **unverified**. Our plan: roles on every control, a keyboard-only test, and honest "partial" status.
- **Text input:** gpui ships `examples/input.rs`, `text.rs`, `text_wrapper.rs` [measured: gpui `Cargo.toml`]. IME and multi-line composer behaviour is **unverified**; `gpui-component` has an Input and editor. Risk: medium. Our composer must handle multi-line, `@` file mention, `/` commands, paste image. Unit `native-11` owns it.
- **Maturity:** pre-1.0, "often breaking changes" [measured, README]. Zed ships weekly and recently cut GPU usage (1.30.2) [measured]. Pin exactly; never auto-bump.
- **Real apps:** Zed (95.5k stars), Longbridge Pro, and an awesome-gpui list with many agent/terminal tools, for example Zeron (controls Claude Code/Codex/Cursor), WSP (orchestrates agents across machines and cloud workspaces), Runner, VT Code, tty7, OxideTerm, Eleven, Delta (by the Zed team) [measured: https://github.com/zed-industries/awesome-gpui ; list membership alone does not prove production use, per https://github.com/GoldStrikeArch/rust-gui-desktop-ecosystem-state/blob/main/report/03-gpui.md]. So the pattern "native GPUI front end for coding agents" is proven by several projects. [inferred]

### 1.6 How to show the live computer view

[measured in this repo, `db1d88b`] Flotilla does **not** use noVNC. The Captain's computer is driven over CDP. The server exposes:
- `GET /api/v1/threads/:id/computer/frame` → `{ base64, nativeDialogs: 'not-shown' }` (a screenshot);
- a WebSocket `/api/v1/threads/:id/computer/live` (subprotocol `flotilla-csrf-<token>`) that pushes `{type:'frame', base64}` and accepts `{type:'input', input:{type:'click'|'type'|'key'|'scroll', ...}}`; click coordinates are in a **1280x800** space;
- `POST` / `DELETE /threads/:id/computer/takeover` to start and end a takeover; the server refuses agent computer calls while a takeover is open.

So the native view is easy: decode each frame to an image texture, draw it in a bordered pane, map mouse position to 1280x800, send input. **No webview needed.** Weak spots (inferred): screenshots are not video, so latency and frame rate come from the server; native browser dialogs are not shown. A native RFB client (`vnc-rs`) is the later route for B3 streamed desktops, but the server has no VNC stream yet and noVNC/VNC licensing is a flagged open question in `BLOCKED-TRIAGE.md` B3.

---

## 2. Zuse and Capy: what the public material shows (design research)

Sources: the six launch-post images (they are vertical slices of one screenshot; I stitched them to `research/ui-refs/zuse-stitched.jpg`), https://zuse.sh, https://docs.zuse.sh (home, composer, workspace, concepts, modes-permissions), https://www.zuse.sh/changelog, https://www.zuse.sh/blog/choose-where-agents-run, README of https://github.com/opcodehq/zuse (AGPL-3.0, not copied). Capy: https://capy.ai (homepage text), the homepage hero poster `hero-poster-desktop.webp` (a real product shot, saved as `research/ui-refs/hero-poster-desktop.jpg`), `research/CAPY.md` §7 and CAPY-427..441. The Zuse images show **only the sidebar and the empty "new thread" start screen** on a decorative background. Transcript, diff and terminal panes are described below from Zuse's docs and changelog, not from pictures.

### 2.1 Zuse (what it does well)

- **Window and sidebar** [measured from image]: macOS window with a translucent dark sidebar (about 16% of the window width). Top actions as a plain list with icons: New thread (⌘N), New project, Plugins, Pull requests. Then section headings in muted grey: Zappers (+), Projects (… folder +), Settled (count, chevron). Projects are small square avatars with a name; their threads sit indented below with a tiny status glyph, a truncated title and a **right-aligned relative time** ("1h", "2h", "2w") and a **small green "+5"** diff size. Footer: Cloud label, a usage icon, a counter, a settings gear.
- **Density and type** [measured from image; inferred sizes]: rows about 26px tall, 12–13px sans (looks like Inter or Geist [guess]), regular weight, no bold except the start-screen title, no pill badges, hairline separators or none.
- **Start screen** [measured]: one centered title ("What should we build in zuse?") with a small link under it ("Start without a project"), the whole main area edge to edge. The background is decorative art with a scanline overlay (we will not copy that).
- **Composer** [measured from image, docs]: floating rounded card near the bottom, about two thirds of the width. A **context strip docked above it** (project ▾, Cloud ▾, Import chat ▾, a GitHub icon at the far right). Placeholder: "Ask to make changes at the @ mentioned files or run slash commands…". Bottom row: attach (+), an amber **access-level lock icon**, an MCP/plug icon on the left; a context ring, the **model chip** ("Opus 5.5 High ▾"), mic and a square send button on the right. Docs: `@` files, `/` commands, `$` skills, queue / steer while a turn runs, Plan mode in the + menu, three access levels, and **permission prompts shown in place of the composer** with Allow once / Allow for this chat / Always allow in this project / Deny.
- **Thread rows** [measured, changelog 0.27.10]: two-line cards with project or branch, PR state, diff size and where it runs, plus a **Settled** section for done threads.
- **Transcript** [measured, changelog]: "Working for… / Worked for…" expandable activity; issue, PR, conversation and subagent references as status chips; softer contrast and clearer spacing; a quiet "Reconnecting to the model… 2/5" status instead of stacks of red errors.
- **Workspace pane** [measured, docs]: pane beside the chat with a + menu (Browser, Terminal, Files, Diff, PR, History); each chat keeps its own tabs; ⌘⌥B toggles it; conversation tabs inside a thread; a **Monitor** view for watching a cloud computer's desktop live.
- **Speed claim**: "opens in 0.6s" came to me from mehdi's brief; I could not find it on the pages I read [unverified, vendor claim].

### 2.2 Capy (what it does well)

[measured from the hero poster unless noted]
- **Three regions**: left sidebar, middle transcript, right **Overview** pane. The Overview groups work under collapsible headers with counts: **Needs you 1**, **In progress 2**, **Pull requests 1**, each row = title + small id line + relative time. That grouping is the best idea on the page.
- **Sidebar**: New thread, Threads, Issues, Pull requests, Automations; then **Captains** with a face per Captain, the selected one expanded to its crew threads with "now" times; count badges for unread; user at the bottom. (CAPY-098, CAPY-427, CAPY-428.)
- **Transcript**: user message as a grey bubble on the right, a "Worked for 4s" divider, agent prose with linked ids (ACM-128 with a red "needs you" glyph), a "✓ All 3 threads finished" status line, then an explicit ask: "ACM-128 needs you: merge acme/web#8357."
- **Composer**: compact card with +, model chip, effort ("Medium"), one accent-color send button; a quiet environment row under it ("Cloud"). Thread cost ($0.41) in the tab header.
- **Style**: light theme in the hero, one saturated accent (blue) for counts and send, many rounded cards, mascot art. Dense but airy. Product theming exists (CAPY-437).
- Weak spots [inferred]: counts as filled blue badges everywhere; accent colour is used for decoration, so "needs you" is not unique.

### 2.3 What we borrow (copy freely; only Zuse source code stays out for its AGPL license)

1. Capy's **three-region layout** and the Overview groups (Needs you / In progress / Pull requests).
2. Capy's **Captains list with faces**, selected Captain expanding to its crew.
3. Zuse's **compact two-line thread rows** with a right-aligned relative time, a location glyph, diff size, and a **Settled** section.
4. Zuse's **floating rounded composer** with a context strip, model chip, access icon, queue/steer, and **permission prompts that replace the composer in place**.
5. Both: collapsed "Worked for 4s" activity; ids and PRs as plain inline links, not pills.
6. Zuse's centered one-line **start screen**, edge to edge.
7. Zuse's per-thread **workspace pane with a + launcher** and Capy's thread-pane tabs (Overview, Diffs, Files, Browser/Computer, PRs).

Not borrowed: any art, mascot, scanline/teal theme, icons, the names "Zapper"/"Settled" as brand (we say "Done"), Capy's blue, filled count badges, Zuse's code or assets.

### 2.4 What makes Flotilla's look its own

1. **Needs-you inbox is home.** Not a prompt box. A ranked queue where each item carries its action buttons inline (Merge, Take over, Raise cap, Answer), and `j/k` + `Enter` triage. The Captain's job is to keep this list short.
2. **Orange-only attention system.** Everything is grey or black. Orange exists only on items that are waiting on a human: a 2px left bar, one glyph, the window badge, the sidebar count. If nothing is orange, nothing needs you. A one-time 180ms fade on arrival; no looping pulse.
3. **Budget meter as a first-class control.** A slim bar plus tabular numerals ("$0.41 of $5.00") in every Captain and thread header; the cap is a hard stop. It only turns orange when the cap is hit or near and the Captain has asked for a raise (that is a needs-you item).
4. **Live computer pane with a clean handoff.** The Captain's screen in a bordered pane with our own drawn address bar. "Take over" → "You're driving" → **"I'm done"** (handback). Input is forwarded only while a takeover is open; credential screens raise the orange card automatically.
5. **Evidence rows.** Claims in the transcript ("tests pass", "found 3 sources") carry a small evidence row: screenshot, test run, diff, citation, labelled measured / inferred / guess. Research you can trust becomes visible, not a promise.

---

## 3. Audit of today's `apps/web` (parity targets)

Measured at repo head `db1d88b` (`flotilla/p1`, includes unblock-16). Stack: React + Vite + react-router, hash routes, no component library.

**Size:** 73 `.tsx` files, 951 lines in total across `apps/web/src`; `main.tsx` is 9 dense lines; **`style.css` is 8 lines** [measured].
**Shell:** a login form; a flat top `<nav>` with one link per feature; Threads page is a plain list (title, status, spend); Thread page is header + composer + Drive pane. Features register themselves by exporting `{ path, element, nav }` from `features/*/index.tsx`.
**Features present as folders:** agent-audit, automations, captain-ops, captain-sharing, captain-ui, compute-settings, computer-view, connections, drive-core, environments, forks, issues, issues-board, keyboard-shortcuts, machine-core, mcp, model-picker, model-policy-api, needs-you, new-thread, notifications, plugin-lifecycle, pr-autofix, pr-page, previews, projects, review-policy, rules, skills, snapshots, thread-actions, thread-composer, thread-lifecycle, thread-media, ui-navigation, ui-viewers, usage-analytics, usage-billing-api, virtual-list, wake-settings, wakes.
**Needs-you page today:** a bare list of approval cards (kind, question, Approve / Raise / Stop buttons) fed by `GET /approvals?state=open`, answered with `POST /approvals/:id/answer`, with `prompt()` for the raise amount.
**Computer view today:** `<img>` of the latest frame, a "Take over" button, a password-type input for keystrokes.
**Weak spots [inferred]:** no design system; no sidebar hierarchy (Captains first, crew under them); no transcript layout (events are not rendered as a readable conversation in the code I read); no context pane; needs-you is a utility page, not a home; uses `alert`/`prompt`; no keyboard model beyond a helper module; no density or typography decisions; every screen is a separate page.
**Parity targets for native v1:** every item in section 5 "Ship now" must reach at least the web UI's capability, and the Needs-you inbox, transcript, composer, computer view, budgets and approvals must be clearly better.

---

## 4. Architecture

```
          Flotilla server (unchanged, docker compose)
   REST /api/v1/*   SSE /threads/:id/stream   WS /threads/:id/computer/live
                         ^
                         | HTTPS (session cookie + x-flotilla-csrf, or API key)
  apps/desktop (Cargo workspace)
   flotilla-protocol   serde types + golden JSON fixtures (no UI, no network)
   flotilla-client     reqwest + SSE (resume with Last-Event-ID) + WS; tokio; reconnect
   flotilla-store      entities and reducers (threads, captains, approvals, budgets); pure Rust, unit tested
   flotilla-fake       scripted fake server for tests and screenshots (fake adapter, no real models)
   flotilla-ui-kit     tokens, theme, fonts, primitives (wraps gpui-component), design gallery
   flotilla-screens    views: inbox, captain, thread, composer, context pane, computer, settings
   flotilla-computer   frame decode and input mapping (1280x800 space)
   flotilla-desktop    binary: window, menus, keychain, notifications, `doctor`
```
- **Thin client** [guess: right default]. All state lives on the server. The app can be closed; threads keep running. This matches Capy's model (CAPY-002) and Flotilla's self-host story.
- **Auth** [measured]: the server issues `flotilla_session` (HttpOnly cookie) and a `csrfToken` on `POST /auth/login`; writes need `x-flotilla-csrf`. Also an API-key path exists (`/api-keys`, `ApiPrincipal`). Native uses login + cookie jar, and stores the server URL and token material in the OS keychain (`keyring`), file fallback mode 0600. **Never log** tokens, cookies, typed credentials or frame payloads.
- **Events**: SSE `GET /api/v1/threads/:id/stream?after=<seq>`; event kinds the web client already handles: thread.created/status, run.started/ended, agent.message/delta/tool_call/tool_result/subagent, user.message, control.interrupt/stop, cost.entry, budget.warning/exceeded, approval.requested/resolved, kernel.denied [measured: `apps/web/src/main.tsx`]. The store dedupes by `seq`.
- **Server gaps**: the native app uses only existing endpoints. A missing endpoint goes into `docs/native/NATIVE-GAPS.md`; native units never edit `apps/server`, migrations or unblock-owned files.
- **Threads**: UI on the GPUI main thread; network on a tokio runtime; messages cross by channel; reducers are pure.
- **Web UI stays** for phone and any browser (CAPY-233). An optional **local engine** (bundle the server) is a later idea, not v1.
- **Test seam**: `flotilla-fake` serves recorded JSON and scripted SSE so every screen renders without a model, a key or a network.

### CAPY rows (leave `SPEC.md` alone)
`SPEC.md` currently says CAPY-227 "replaced by PWA" and CAPY-241 "no tray app". This decision supersedes both for the **desktop app**: a native app replaces the PWA as the primary desktop client, and a tray stays out of v1 (it moves to "Later", so CAPY-241 stays blocked). The B2 rows (CAPY-227, 237, 238, 239, 241, 242, 243, 247, 248, 489, 491) share one ledger cause: "desktop shell, OS packaging/updater, tray, multi-window UI and device transfer are not implemented" [measured: `docs/plan/PARITY.md`]. The unblock session owns those rows. The native run **does not edit any CAPY row** while unblock is running; at its exit it writes `docs/native/CAPY-B2-MAP.md` saying which B2 rows the native app covers and which stay open.
**Action for mehdi:** the earlier paste told the unblock session to build B2 with **Tauri 2**. Replace it (text in `DEVIN-GOAL-NATIVE.md`, "For mehdi").

---

## 5. Scope: ship now vs later

**Ship now (native v1):** connect to a server and sign in; sidebar (Captains with faces, crew under the selected Captain, Threads by project, bottom links); **Needs-you inbox (home)**; Captain view (crew, digest, notes read-only); thread **transcript** (messages, collapsed tool activity, subagents, evidence rows); **composer** (multi-line, `@` files, `/` commands, model + effort picker, queue/steer, Plan toggle, access level); **approval and permission cards** in the composer slot; **budget meter**; context pane with **Overview, Diffs, Files (read-only), PRs**; **live computer view with takeover and "I'm done"**; OS notifications for new needs-you items; command palette (⌘K), full keyboard map; appearance (dark, density); accessibility pass; perf bench; Linux + Windows + macOS build checks (macOS may be `unverified`); `doctor` command; unsigned portable packages.

**Later (not v1):** terminal pane (`alacritty_terminal`), in-app browser (`wry`), file editing, split panes and multiple windows (CAPY-247), system tray (CAPY-241), self-update and signed installers (CAPY-227), local bundled engine, device transfer / Continue-on (CAPY-489, 491), native RFB desktop streaming (B3), GPUI-Web, light theme, voice, Drive editor, issues board, guided review, iOS.

## 6. Screens

1. Connect / sign in. 2. **Home: Needs you.** 3. New thread (centered start). 4. **Captain view** (+ context pane). 5. **Thread view** (transcript + composer + pane). 6. Diffs tab. 7. Files tab. 8. PRs tab. 9. **Computer + takeover.** 10. Approval card / permission card. 11. Command palette. 12. Settings (server, models, budgets, notifications, appearance, keyboard). 13. Empty and error states (offline, Vulkan missing, session expired).

---

## 7. Design system

Rules from mehdi (hard): greys and black; **orange only for "needs you"**; no pill badges; no dot-matrix numerals; no grey second line under a hero title. Added by me: no red/green/blue anywhere; success and failure use words and glyphs (✓ ✕), not colour. Diff add/remove use neutral grey tints plus `+`/`−` gutters. **[mehdi decision]** if he wants red/green diffs, say so; default is no.

### 7.1 Tokens (dark first; one theme in v1)

| Token | Value | Use |
|---|---|---|
| `bg.app` | `#0B0B0C` | window background |
| `bg.side` | `#101012` | sidebar |
| `bg.panel` | `#151517` | transcript, context pane, cards |
| `bg.raised` | `#1C1C1F` | composer, menus, hover |
| `bg.active` | `#232327` | selected row |
| `line` | `#26262B` | 1px separators |
| `line.strong` | `#3A3A40` | focus ring base, input borders |
| `text.1` | `#ECECEE` | primary |
| `text.2` | `#A3A3AB` | secondary (meta, timestamps) |
| `text.3` | `#6F6F78` | tertiary (placeholders, disabled) |
| `needs` | `#F97316` | **only** needs-you: left bar, glyph, count, "Take over" request |
| `needs.dim` | `#2A190C` | background tint behind a needs-you row (only) |
| `diff.add` / `diff.del` | `#1A1A1D` + `#ECECEE` text / `#101012` + `text.2`, with `+` / `−` | no hue |
| Focus ring | `line.strong` 2px + `text.1` 1px inner | keyboard focus, always visible |
Contrast [measured, WCAG formula, my script]: `text.1` on `bg.panel` 15.5:1, `text.2` 7.3:1, `text.3` 3.7:1 (placeholders and disabled only; never body text), `needs` orange 6.5:1. Devin re-checks this in `native-05` with a test.

| Type | Spec |
|---|---|
| UI font | Inter (OFL) bundled; system fallback |
| Mono | JetBrains Mono (OFL) |
| Scale (px/line) | 11/16 meta · **12/18 dense (sidebar, rows)** · **13/20 body** · 14/22 transcript prose · 16/24 section title · 20/28 screen title · 24/32 start-screen title (largest) |
| Weights | 400 body, 500 labels/buttons, 600 titles only |
| Numerals | tabular (`tnum`) for money, counts, times; plain digits, never dot-matrix |
| Hero/screen title | one line; any count sits on the same line at the right; **no grey line under it** |

| Spacing / size | Value |
|---|---|
| Base unit | 4px; steps 2, 4, 6, 8, 12, 16, 24, 32 |
| Titlebar | 40 |
| Sidebar | 248 wide (min 200, max 360); rows 28; thread rows two-line 44 |
| Context pane | 360 wide (min 280); collapsible with ⌘⌥B |
| Transcript column | max 760, centered |
| Composer | min(720, column), min height 84, max 240 |
| Radii | 4 inputs/buttons · 6 rows · 10 cards/menus · 14 composer · **no fully rounded pills** |
| Borders | 1px `line`; no drop shadows except a faint 1px-offset shadow on floating menus |
| Motion | 120ms ease-out hover/press; 180ms pane open/close; orange arrival fade 180ms once; respect reduced-motion; no looping animation |
| Icons | one line-icon set we draw or license permissively (SVG, 1.5px stroke, 16px); never copied from Zuse/Capy |

Buttons are rectangles (4px radius), not pills. Count markers are plain numerals next to labels, **never** filled badges. A needs-you count is the numeral in `needs`.

### 7.2 Wireframes (ASCII; `▌` = 2px orange bar; everything else grey/black)

**W1 Home: Needs you**
```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ Flotilla                                             $12.40 of $40 today       ⌘K    │
├───────────────────┬──────────────────────────────────────────────────────────────────┤
│ New thread    ⌘N  │ Needs you                                                     3  │
│ Needs you      3  │ ──────────────────────────────────────────────────────────────── │
│ Threads           │ ▌ Merge acme/web#8357                              Web · 2m      │
│ Pull requests     │ ▌ Form keeps typed values; new test passes; no other form resets │
│ Issues            │ ▌ [Merge] [Open diff] [Ask why]                                  │
│ Automations       │ ──────────────────────────────────────────────────────────────── │
│                   │ ▌ Sign in to Stripe (password)                    Infra · 9m     │
│ Captains       +  │ ▌ The Captain stopped at a login screen                          │
│  ◧ Web         1  │ ▌ [Take over]                                                    │
│  ◧ API         1  │ ──────────────────────────────────────────────────────────────── │
│  ◧ Infra       1  │ ▌ Raise budget: "Audit log export"                API · 31m      │
│  ◧ Mobile         │ ▌ $9.80 of $10.00 spent; stopped at the cap                      │
│ Done           4  │ ▌ [Raise cap…] [Stop thread]                                     │
│                   │                                                                  │
│ Fix sign-up…  2m  │ Quiet right now                                                  │
│ Add dup test  4m  │ 14 threads running · 0 errors · 48 PRs ready                     │
├───────────────────┤                                                                  │
│ you@host      ⚙   │                                                                  │
└───────────────────┴──────────────────────────────────────────────────────────────────┘
```
Keys: `j/k` move, `Enter` open, `a` primary action, `x` dismiss with reason, `g i` go to inbox.

**W2 Captain / thread view**
```
├────────────────┬──────────────────────────────────────────┬─────────────────────────┤
│ sidebar        │ Web ▾                $0.41 of $5.00 ▮▯▯▯ │ Overview Diffs Files PRs│
│                │ ──────────────────────────────────────── │ Needs you            1  │
│                │                       users say sign-up… │ ▌ Merge web#8357   now  │
│                │                                          │ In progress          2  │
│                │ ▸ Worked for 4s · 3 tools                │   Fix sign-up…     now  │
│                │ I filed ACM-128 and split it across      │   Add dup test     now  │
│                │ WEB-41, WEB-42 and WEB-43.               │ Pull requests        1  │
│                │ ✓ All 3 threads finished                 │   web#8357 +17 −35      │
│                │ ▌ Needs you: merge acme/web#8357         │                         │
│                │   Evidence: ✓ test run · diff · 2 shots  │                         │
│                │ ┌ web ▾ · Cloud ▾ · main ▾ ────────────┐ │                         │
│                │ │ Merge it                              │ │                         │
│                │ │ +  🔒  ⌁          Opus 5.5 · Med ▾  ↑ │ │                         │
│                │ └───────────────────────────────────────┘ │                         │
└────────────────┴──────────────────────────────────────────┴─────────────────────────┘
```
Budget bar `▮▯▯▯` is a 1px-tall bar in the real UI, with the cap as a hard stop.

**W3 Computer view and takeover**
```
│ Computer · Web                 Agent is driving                       [Take over]   │
│ ┌──────────────────────────────────────────────────────────────────────────────────┐│
│ │ ‹  ›  ⟳  https://dashboard.stripe.com/login                                     ││
│ │ ┌──────────────────────────────────────────────────────────────────────────────┐││
│ │ │          frame (1280x800 scaled to fit, 1px line border, no input)           │││
│ │ └──────────────────────────────────────────────────────────────────────────────┘││
│ └──────────────────────────────────────────────────────────────────────────────────┘│
│ Native browser dialogs are not shown. Credentials are never shown to the agent.     │
Taken over:
│ You're driving. The agent is paused.                                   [I'm done]   │
│ (frame with a 1px text.1 border; clicks, typing, scroll go to the computer)         │
Agent asks for you (orange):
│ ▌ The agent needs you to sign in.                                      [Take over]  │
```

**W4 Approval / permission card (replaces the composer)**
```
┌ Run a command? ─────────────────────────────────────────────────────────────────────┐
│ ▌ pnpm install --frozen-lockfile                              in web-41 · cloud     │
│ [Allow once] [Allow for this thread] [Always in web] [Deny]                         │
└─────────────────────────────────────────────────────────────────────────────────────┘
```
Sensitive paths and sign-in steps always ask and cannot be saved as rules.

**W5 Diffs tab**
```
│ Diffs                              3 files  +17 −35                  [Open on GitHub]│
│ ▾ src/signup/form.tsx                                                     +9  −21   │
│   41    │ const [email, setEmail] = useState('')                                    │
│   42  − │ setForm({})                                                               │
│   42  + │ setForm(prev => ({ ...prev, email }))                                     │
│ ▸ src/signup/form.test.tsx                                                +8   −0   │
```

**W6 New thread (start screen)**
```
│                                                                                     │
│                             What should we build?                                   │
│                                                                                     │
│          ┌ web ▾ · Cloud ▾ · main ▾ ──────────────────────────────────────┐         │
│          │ Describe the outcome…                                           │         │
│          │ +  🔒  ⌁                              Opus 5.5 · Med ▾        ↑ │         │
│          └──────────────────────────────────────────────────────────────────┘        │
```
One-line title, nothing grey under it.

---

## 8. Risks

| Risk | Label | Mitigation |
|---|---|---|
| **Wayland/Hyprland**: window may not map or may vanish at fractional scale | measured (issues), unverified on mehdi's machine | `native-20`: `doctor` command; env fallbacks (`WGPU_BACKEND=gl`, force X11 via XWayland); documented; the web UI is always the fallback; Devin logs what it could test under xvfb |
| **Vulkan missing** (VMs, Docker) | measured | `doctor` explains it in plain words; software Vulkan (lavapipe) for CI screenshots [guess] |
| **Windows** | measured stable upstream; untested by us | cross-check build in CI if allowed; mark `unverified`; mehdi runs it once |
| **Computer view** | measured | uses existing frames + WS input; document fps; later RFB |
| **GPUI churn** | measured | exact pin, lockfile, bump only in a dedicated unit |
| **Supply chain** (`gpui-pre` is a one-person republish) | inferred | spike compares to a git pin of Zed; `cargo vendor` option; `cargo deny` + `cargo audit` |
| **License leak** (GPL Zed crate) | measured | `cargo deny bans` allow-list; `cargo tree` snapshot in CI |
| **Text input / IME** | unverified | `native-11` includes IME and paste tests where possible; known gaps listed |
| **Accessibility** | partial upstream | roles + keyboard-only test; honest status in docs |
| **8GB M1 build time** | guess | CI builds; no local builds required |
| **Scope creep into server** | inferred | hard rule: no `apps/server` edits; gaps file |

## 9. Performance budget (targets, not measurements)

| Metric | Target | Notes |
|---|---|---|
| Cold start to first frame, M1 | ≤ 600 ms | [guess] Zuse's 0.6s claim is unverified |
| Cold start, Linux, discrete or integrated GPU | ≤ 1.0 s | [guess] |
| Idle memory, 100 threads in sidebar | ≤ 150 MB RSS | [guess] |
| Transcript scroll, 10,000 events | ≥ 60 fps, no frame over 20 ms | virtualized list |
| Frame-to-screen for the computer view | ≤ 1 server frame + 16 ms | server decides fps |
| Input to paint | ≤ 1 frame | |
| Binary size (stripped) | ≤ 80 MB | |
Devin reports **measured** values from the VM (clearly labelled "VM, software GPU") next to targets; M1 and Windows numbers stay "unverified" until mehdi runs `flotilla-desktop bench`.

## 10. Open decisions for mehdi

1. Replace the Tauri paste in the unblock session (text in `DEVIN-GOAL-NATIVE.md`).
2. Red/green diffs: default **no** (greys only).
3. OK to ship OFL fonts (Inter, JetBrains Mono)? default **yes**.
4. Option B (`gpui-component` via a third-party `gpui-pre` republish) vs Option A (git pin of Zed). Default B behind a facade; the spike reports.
5. Run the app once on Arch/Hyprland, Windows and the M1 and tell Devin what broke.
