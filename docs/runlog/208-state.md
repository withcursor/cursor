# CAPY-208 baseline state

Measured on 2026-11-29 in the fresh `flotilla/plan-208` worktree.

- Head SHA: `15589e0` (`unblock-52: final progress state (#201)`).
- `pnpm install --frozen-lockfile`: `install=0`.
- `make check`: `check=0`; server `122` test files passed, `447 passed | 1 skipped`; web `46` files passed, `89` tests passed; typecheck completed.
- Kernel: `6.8.0-1060-aws` (measured).
- cgroup filesystem: `cgroup2fs`; Docker reports `CgroupVersion=2`, driver `systemd` (measured).
- Docker runtimes: `runc` and `io.containerd.runc.v2`; no `sysbox-runc` runtime is installed in this VM (measured).
- Current thread image: Docker CLI/compose plugin are present; `thread-init` still contains the measured-broken rootlesskit path behind `FLOTILLA_NESTED_CONTAINERS=1` (measured from source).
- Surprises: none beyond the expected absence of sysbox. This VM can run host-level Docker because Docker is available to the server/VM; that does not imply Docker can run inside a hardened thread container.

Relevant measured blocker from `docs/runlog/unblock-37.md`: rootless dockerd in the hardened container fails before daemon startup: `newuidmap: write to uid_map failed: Operation not permitted` and, without relaxed seccomp, `fork/exec /proc/self/exe: operation not permitted`.
