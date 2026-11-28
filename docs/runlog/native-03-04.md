# native-03/native-04 runlog

measured:
```text
cargo test -p flotilla-client -p flotilla-fake
client: 4 passed; 0 failed
fake login/rest/401: 1 passed; 0 failed
cargo test -p flotilla-store
4 passed; 0 failed
```

The blocking client currently supports direct `http://` server URLs only. Direct TLS termination on the native client is recorded as a platform gap; ordinary self-hosted deployments behind plain local HTTP or an SSH tunnel are covered by the fake-server contract.
