# native-02 protocol runlog

Measured: `cargo test -p flotilla-protocol` exit 0, 3 passed. `cargo clippy -p flotilla-protocol --all-targets -- -D warnings` exit 0. Types cover Thread, Captain, Approval, Event, Budget, Frame, Input and Digest. Unknown event kinds/data are preserved through serde flattening rather than rejected.
