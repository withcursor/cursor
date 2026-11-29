# CAPY-208 sidecar nested-containers design

Status: approved direction, mehdi decision 2026-11-29. Redesign only; pool isolation is not relaxed.

## Goal

A thread that explicitly enables nested containers can use Docker and Docker Compose inside its pool machine. The default machine remains unchanged and hardened. Docker availability is host-dependent; unsupported hosts produce a typed reason and a needs-you notice instead of a weakened container.

## Threat model

The thread container is untrusted. It must not gain host root, host Docker, extra capabilities, host networking, relaxed seccomp/AppArmor, or bind-mounted host paths. The nested-Docker daemon is therefore a separate host-created sidecar, not a daemon inside the thread container. The sidecar is powerful enough to run nested containers, so it must be treated as part of the thread's machine boundary and constrained to the same private internal network and resource budget.

## Design

`NestedContainersMode` is `off` by default. A thread/machine option may select `sidecar-sysbox`; `lima-vm` is reserved as a later backend shape and is out of scope unless it costs less than one unit.

When `sidecar-sysbox` is selected:

1. hostd or the server-side host probe verifies Docker reachability, `sysbox-runc` in Docker runtimes, cgroup v2, and a sufficiently new Linux kernel.
2. `DockerMachineDriver` creates the normal hardened thread container exactly as today.
3. The same driver creates one sidecar named `flt-<code>-dockerd` on the real host Docker with runtime `sysbox-runc`.
4. The sidecar runs the official pinned Docker-in-Docker image entrypoint. It is not privileged, has no host bind mounts, no host Docker socket, no host network, no added capabilities beyond the sysbox container defaults (the daemon needs its in-user-namespace capabilities), `no-new-privileges` if compatible with sysbox, memory/cpu/pids limits, and labels `flotilla.sidecar=dockerd` and `flotilla.thread=<id>`.
5. A dedicated per-thread socket volume is mounted at `/run/flotilla-docker` in both containers; `/run/flotilla/docker.sock` is a symlink into it. `/run/flotilla` itself is not shared because it can contain secrets and runtime configuration. The thread receives `DOCKER_HOST=unix:///run/flotilla/docker.sock`.
6. The sidecar attaches only to the thread's internal network. Nested containers therefore use the sidecar/network path and cannot bypass the egress gate.
7. Sleep/wake, stop, remove, reaper, thread deletion, and failed startup clean up sidecar containers, socket/data volumes, network membership, and gate rules together.

## Isolation guards

`assertIsolated` remains unchanged in effect for ordinary thread containers: exactly one network, internal network, no Docker socket mount, non-root, `CapDrop ALL`, no-new-privileges, memory/pids limits, no unexpected network member.

The network member assertion gains one narrow exception: the sidecar whose name and labels exactly match the thread. `assertSidecarIsolated` separately denies privileged mode, host network, host bind mounts, host Docker socket mounts, missing labels, missing runtime, missing limits, or attachment to any network other than the thread network. Tests prove forbidden shapes fail.

## Fallback matrix

| Host state | Behavior |
|---|---|
| sysbox-runc present, cgroup v2, supported kernel, Docker reachable | create sidecar; Docker available in thread |
| sysbox-runc absent | thread starts without nested Docker; typed reason `no-sysbox`; needs-you notice |
| cgroup v1 | typed reason `cgroup-v1`; no sidecar |
| kernel too old | typed reason `kernel-too-old`; no sidecar |
| Docker unreachable | typed reason `docker-unreachable`; no sidecar |
| lima VM backend available | optional future `lima-vm`; skipped unless cheap |

Never fall back to privileged Docker-in-Docker, rootless-in-thread Docker, host Docker sockets, host networking, or relaxed seccomp/AppArmor.

## Budget split

The sidecar's cpu/memory/pids allocation is part of the selected machine size, not additional free capacity. Initial split: sidecar receives at most 25% of memory and 1 cpu or 25% of cpus, whichever is smaller, with a floor of 256 MiB when the selected size permits; the thread container keeps the remainder. If the size cannot provide the minimum sidecar allocation, nested containers are unavailable with typed reason. Machine-second billing continues to use the thread's machine size.

## Egress

The thread network remains `Internal: true`; only the gate provides controlled egress. The sidecar has no host network and no second network. Nested containers must use the sidecar's docker bridge inside the sidecar network namespace, which egresses through the thread network/gate path. Kind/k3s clusters created inside the sidecar inherit these constraints.

## Cleanup

Every sidecar object carries `flotilla.thread` and `flotilla.sidecar=dockerd` labels. Removal order is: nested daemon container, nested data volume, socket volume, thread network membership/network, gate rules. Orphan reconciliation treats unlabelled or cross-thread members as violations and fails closed.

## Kind/k3s caveats

`kubectl` remains a client tool. Kind/k3s may require additional cgroup, overlay, iptables, or storage behavior inside sysbox. Support is best-effort and must be verified on a real host. The implementation documents exact caveats and never weakens isolation for Kubernetes.

## Licensing

Sysbox is not bundled or installed by Flotilla. It is an optional external host runtime. Its license was measured from the upstream repository license file as Apache-2.0 on 2026-11-29. It is recorded in `THIRD_PARTY_NOTICES.md`.
