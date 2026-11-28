# vms-06 runlog

Implemented a hostd-owned Lima backend rendering per-Captain YAML for qemu/vz with empty mounts, no writable home mount, argv-only `limactl` invocation, qemu `limactl snapshot`, vz stop+data-copy snapshot semantics, and golden/unit coverage. QEMU remains an external user-installed program; Flotilla does not bundle or link it.

Unverified: live Lima boot, exact Lima schema compatibility, macOS vz data-disk filename, real guest networking. No `/dev/kvm` or macOS boot was attempted.

```text
$ pnpm --filter @flotilla/hostd test
Test Files  2 passed (2)
Tests  8 passed (8)

$ pnpm -r typecheck
exit 0

$ make check
exit 0
```
