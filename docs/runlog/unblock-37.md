# unblock-37 thread image tools

ROWS: CAPY-206, CAPY-207, CAPY-208.

Measured fixture/static test:

```text
pnpm --filter @flotilla/server exec vitest run src/thread-image/thread-image.test.ts
Test Files  1 passed (1)
Tests  3 passed (3)
```

Measured local image build (Docker available in this VM): `docker build -f deploy/thread.Dockerfile -t flotilla-thread-u37-test .` exited 0. Measured inside the built image:

```text
go version go1.19.8 linux/amd64
rustc 1.63.0
cargo 1.65.0
openjdk version "17.0.21.1" 2026-11-17
ruby 3.1.2p20 (2022-04-12 revision 4491bb740a) [x86_64-linux-gnu]
Docker version 20.10.24+dfsg1, build 297e128
Docker Compose version v2.32.4
kubectl clientVersion buildDate: "2024-12-10T11:43:21Z"
psql (PostgreSQL) 15.20 (Debian 15.20-0+deb12u1)
mysql  Ver 15.1 Distrib 10.11.19-MariaDB
redis-cli 7.0.15
gh version 2.65.0 (2025-01-06)
```

Measured Node selection in the built image with `FLOTILLA_NODE_VERSION=20 bash -c 'node --version; command -v node'`:

```text
v20.20.2
/home/node/.nvm/versions/node/v20.20.2/bin/node
```

CAPY-206 and CAPY-207 are done. CAPY-208 is re-blocked with a sharper cause: enabling Docker/Compose inside a pool machine requires changing the hardened Docker machine driver security profile or adding sidecar daemon orchestration, both outside this unit's scope. A measured rootless launch inside the current nested Docker runtime fails before daemon startup: `newuidmap: write to uid_map failed: Operation not permitted` (and without relaxed seccomp, `fork/exec /proc/self/exe: operation not permitted`). This needs mehdi's security/product decision: relax pool isolation for an explicit machine option or redesign machine runtime/sidecars.

Unverified: rootless Docker/Kind/k3s behavior in a live pool machine. The compose binary is installed as a Docker CLI plugin, not a standalone `docker-compose` binary.
