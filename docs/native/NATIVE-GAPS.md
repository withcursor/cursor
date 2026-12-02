# Native gaps

- Live continuous SSE and real computer WebSocket end-to-end behavior against a running server: the client implements secure reqwest-style HTTP transport, framing, resume cursors, CSRF subprotocol formatting, and fake-server tests; no real server endpoint is used in tests by design.

- Native image paste currently detects clipboard images and records them as composer attachments, but no image/binary upload client endpoint has been implemented; thread create/message attachment ids are therefore not wired for pasted images.
