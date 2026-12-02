# setup-05 desktop auto-connect

## What changed
`flotilla-client` now has `connect_local()` and `healthz()`. Desktop startup keeps the saved-session path first; with no saved session it reads `local.json`, exchanges the local token for a cookie/CSRF session when the server is healthy, saves it through the existing keyring/file credential path, and opens the Inbox. If the server is down but `home` is known, it spawns `<home>/flotilla up --no-open` in the background, opens a `Starting Flotilla…` route, retries native sign-in for up to 90 seconds in the UI startup task, then either enters the Inbox or shows Connect with `Run ./flotilla up in the Flotilla folder, then reopen.` (backticks omitted in prose here). If neither path exists it opens Connect with the same guidance.

## Verification

`PATH="$HOME/.cargo/bin:$PATH" cargo test -j 4 -p flotilla-desktop` passed four focused tests against a tiny local HTTP server or a closed port:

```text
running 4 tests
test tests::no_usable_local_install_shows_connect ... ok
test tests::saved_session_opens_inbox_without_local_install ... ok
test tests::healthy_local_install_connects_saves_and_opens_inbox ... ok
test tests::down_server_with_home_starts_flotilla_and_shows_starting ... ok

test result: ok. 4 passed; 0 failed
```

The tests cover all four startup paths: saved session, healthy local install/native sign-in, down server with a spawned `flotilla up --no-open`, and no usable install. The tiny server observed the `POST /api/v1/auth/local/session` request. **measured**

Full desktop suite:

```text
$ cd apps/desktop && PATH="$HOME/.cargo/bin:$PATH" cargo test -j 4
exit=0
test result summaries: 16 ok, 0 failed
```

Visible non-zero suites: 7, 2, 4, 1, 3, 14, 5 and 2 passed tests respectively. `cargo fmt -- --check` exited 0. **measured**

Implementation diff is 213 changed lines excluding the appended Rust test module; the test module accounts for the remaining diff. **measured**

## Unverified
The real GPUI window transition from Starting to Inbox against the real server is deferred to the final desktop proof because it needs a display. **unverified here**
