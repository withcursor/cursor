# Native gaps

- Direct HTTPS/TLS transport in `flotilla-client`: the blocking client implements direct `http://` for local/self-hosted servers and fake tests. Suggested follow-up: add a rustls-backed transport without changing the public client API.
- Live continuous SSE and real computer WebSocket end-to-end behavior against a running server: the client implements framing, resume cursors, CSRF subprotocol formatting, and fake-server tests; no real server endpoint is used in tests by design.
