import { randomBytes } from 'node:crypto';
import type Docker from 'dockerode';
import { createThreadNetwork } from './network.js';
import { assertSidecarIsolated } from './isolation.js';
import { DockerExecTransport } from './transport.js';
import { gateClient } from '../gateClient/index.js';
import { KernelDenied, type ProcessTransport } from '@flotilla/core/types';

export type StartThreadInput = {
  threadId: string; code: string; image: string; cpus: number; memMb: number; env: Record<string, string>;
  roMounts?: { source: string; target: string }[]; cliHome?: { userVolume: string; threadVolume: string };
  egressAllow?: string[]; gate?: { adminUrl: string; token: string }; platform?: string;
  /** Shared placement: mount this thread's workspace read-only instead of a fresh volume. */
  workspaceFrom?: string;
  nestedContainers?: 'off' | 'sidecar-sysbox';
};

export const DOCKERD_SIDECAR_IMAGE = 'docker:27.5.1-dind@sha256:aa3df78ecf320f5fafdce71c659f1629e96e9de0968305fe1de670e0ca9176ce';
export type NestedContainerStatus = { mode: 'off' | 'sidecar-sysbox'; active: boolean; reason?: 'no-sysbox' | 'cgroup-v1' | 'kernel-too-old' | 'docker-unreachable' | 'sidecar-start-failed'; detail?: string };
type DockerInfoShape = { Runtimes?: Record<string, unknown>; CgroupVersion?: string; KernelVersion?: string };

function kernelTuple(release: string): [number, number] { const m = release.match(/^(\d+)\.(\d+)/); return m ? [Number(m[1]), Number(m[2])] : [0, 0]; }
function nestedBudget(memMb: number, cpus: number) {
  const mem = memMb >= 1024 ? Math.max(256, Math.floor(memMb / 4)) : Math.max(1, Math.floor(memMb / 4));
  const cpu = Math.min(1, Math.max(0.25, cpus / 4));
  return { sidecarMemMb: mem, sidecarCpus: cpu, threadMemMb: Math.max(1, memMb - mem), threadCpus: Math.max(0.1, cpus - cpu) };
}

export class DockerMachineDriver {
  static readonly platforms = ['linux'] as const;
  constructor(readonly docker: Docker) {}
  private readonly nested = new Map<string, NestedContainerStatus>();
  nestedContainerStatus(threadId: string): NestedContainerStatus { return this.nested.get(threadId) ?? { mode: 'off', active: false }; }

  private async hostNestedCapability(): Promise<{ ok: true } | { ok: false; reason: 'no-sysbox' | 'cgroup-v1' | 'kernel-too-old' | 'docker-unreachable'; detail: string }> {
    let info: DockerInfoShape;
    try { info = await this.docker.info() as unknown as DockerInfoShape; } catch (err) { return { ok: false, reason: 'docker-unreachable', detail: (err as Error).message }; }
    if (!Object.keys(info.Runtimes ?? {}).includes('sysbox-runc')) return { ok: false, reason: 'no-sysbox', detail: 'sysbox-runc is not registered with Docker' };
    if (String(info.CgroupVersion ?? '') !== '2') return { ok: false, reason: 'cgroup-v1', detail: `cgroup version is ${String(info.CgroupVersion ?? 'unknown')}` };
    const kernel = String(info.KernelVersion ?? 'unknown'); const got = kernelTuple(kernel);
    if (got[0] < 5 || (got[0] === 5 && got[1] < 4)) return { ok: false, reason: 'kernel-too-old', detail: `kernel ${kernel} is older than 5.4` };
    return { ok: true };
  }

  private async ensureImage(image: string): Promise<void> {
    const present = await this.docker.getImage(image).inspect().then(() => true).catch(() => false);
    if (present) return;
    const stream = await this.docker.pull(image);
    await new Promise<void>((resolve, reject) => this.docker.modem.followProgress(stream, (err: Error | null) => err ? reject(err) : resolve()));
  }

  private async removeNestedArtifacts(threadId: string, bootId?: string): Promise<void> {
    for (const row of await this.docker.listContainers({ all: true, filters: { label: [`flotilla.thread=${threadId}`, 'flotilla.sidecar=dockerd'] } })) {
      if (bootId && row.Labels?.['flotilla.machine-boot'] !== bootId) continue;
      await this.docker.getContainer(row.Id).remove({ force: true }).catch(() => undefined);
    }
    const names = new Set<string>();
    if (!bootId) for (const name of [`flt-docker-sock-${threadId}`, `flt-docker-data-${threadId}`]) names.add(name);
    if (typeof this.docker.listVolumes === 'function') {
      const listed = await this.docker.listVolumes({ filters: { label: [`flotilla.thread=${threadId}`, 'flotilla.sidecar=dockerd'] } }).catch(() => ({ Volumes: [] }));
      for (const volume of listed.Volumes ?? []) {
        const labels = (volume as { Labels?: Record<string, string> }).Labels ?? {};
        if (!bootId || labels['flotilla.machine-boot'] === bootId) names.add((volume as { Name: string }).Name);
      }
    }
    if (bootId) for (const name of [`flt-docker-sock-${threadId}-${bootId}`, `flt-docker-data-${threadId}-${bootId}`]) names.add(name);
    for (const name of names) await this.docker.getVolume(name).remove({ force: true }).catch(() => undefined);
  }

  private async waitNestedDocker(sidecar: Docker.Container): Promise<boolean> {
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      try {
        const exec = await sidecar.exec({ Cmd: ['docker', '-H', 'unix:///run/flotilla-docker/docker.sock', 'info'], AttachStdout: true, AttachStderr: true });
        const stream = await exec.start({ hijack: true, stdin: false });
        stream.resume(); stream.end();
        await new Promise((resolve, reject) => { stream.on('end', resolve); stream.on('close', resolve); stream.on('error', reject); });
        if ((await exec.inspect()).ExitCode === 0) return true;
      } catch { /* daemon is still starting */ }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return false;
  }

  private async startNestedSidecar(input: StartThreadInput, networkId: string, memMb: number, cpus: number, bootId: string): Promise<boolean> {
    const capability = await this.hostNestedCapability();
    if (!capability.ok) { this.nested.set(input.threadId, { mode: 'sidecar-sysbox', active: false, reason: capability.reason, detail: capability.detail }); return false; }
    const budget = nestedBudget(memMb, cpus);
    const socketVolume = `flt-docker-sock-${input.threadId}-${bootId}`; const dataVolume = `flt-docker-data-${input.threadId}-${bootId}`;
    try {
      await this.removeNestedArtifacts(input.threadId).catch(() => undefined);
      for (const Name of [socketVolume, dataVolume]) await this.docker.createVolume({ Name, Labels: { 'flotilla.thread': input.threadId, 'flotilla.sidecar': 'dockerd', 'flotilla.machine-boot': bootId } }).catch(() => undefined);
      await this.ensureImage(DOCKERD_SIDECAR_IMAGE);
      const sidecar = await this.docker.createContainer({
        name: `flt-${input.code}-dockerd`, Image: DOCKERD_SIDECAR_IMAGE,
        Env: [`HTTPS_PROXY=http://gate:3128`, `HTTP_PROXY=http://gate:3128`, 'DOCKER_TLS_CERTDIR='],
        Cmd: ['sh', '-c', 'addgroup -g 1000 flotilla-docker 2>/dev/null || true; exec dockerd --host=unix:///run/flotilla-docker/docker.sock --group=flotilla-docker'],
        Labels: { 'flotilla.thread': input.threadId, 'flotilla.sidecar': 'dockerd', 'flotilla.machine-boot': bootId },
        HostConfig: {
          Runtime: 'sysbox-runc', Privileged: false, SecurityOpt: ['no-new-privileges'], PidsLimit: 512,
          Memory: budget.sidecarMemMb * 1024 * 1024, MemorySwap: budget.sidecarMemMb * 1024 * 1024, NanoCpus: Math.round(budget.sidecarCpus * 1e9),
          NetworkMode: networkId,
          Mounts: [
            { Type: 'volume', Source: socketVolume, Target: '/run/flotilla-docker' },
            { Type: 'volume', Source: dataVolume, Target: '/var/lib/docker' }
          ]
        }
      });
      await sidecar.start();
      if (!(await this.waitNestedDocker(sidecar))) throw new Error('dockerd sidecar did not become ready');
      assertSidecarIsolated(await sidecar.inspect() as never, await this.docker.getNetwork(networkId).inspect() as never);
      this.nested.set(input.threadId, { mode: 'sidecar-sysbox', active: true });
      return true;
    } catch (err) {
      await this.removeNestedArtifacts(input.threadId, bootId).catch(() => undefined);
      this.nested.set(input.threadId, { mode: 'sidecar-sysbox', active: false, reason: 'sidecar-start-failed', detail: (err as Error).message });
      return false;
    }
  }

  async startThreadContainer(input: StartThreadInput): Promise<{ containerId: string }> {
    if (input.platform && input.platform !== 'linux') throw new KernelDenied('scope', `pool machines are Linux containers only; run ${input.platform} on a paired device (BYOM)`);
    for (const old of await this.docker.listContainers({ all: true, filters: { name: [`flt-${input.code}`] } })) {
      const exact = old.Names?.includes(`/flt-${input.code}`) && old.Labels?.['flotilla.thread'] === input.threadId;
      if (exact) await this.docker.getContainer(old.Id).remove({ force: true }).catch(() => undefined);
    }
    const network = await createThreadNetwork(this.docker, input.threadId);
    const volumeName = `flt-workspace-${input.workspaceFrom ?? input.threadId}`;
    if (!input.workspaceFrom) await this.docker.createVolume({ Name: volumeName, Labels: { 'flotilla.thread': input.threadId } }).catch(() => undefined);
    const requestedNested = input.nestedContainers === 'sidecar-sysbox';
    const bootId = randomBytes(6).toString('hex');
    const nestedActive = requestedNested ? await this.startNestedSidecar(input, network.id, input.memMb, input.cpus, bootId) : false;
    if (requestedNested && !nestedActive && !this.nested.get(input.threadId)) this.nested.set(input.threadId, { mode: 'sidecar-sysbox', active: false, reason: 'docker-unreachable', detail: 'nested sidecar did not start' });
    const budget = nestedActive ? nestedBudget(input.memMb, input.cpus) : { threadMemMb: input.memMb, threadCpus: input.cpus };
    const env = { ...input.env, ...(nestedActive ? { FLOTILLA_NESTED_CONTAINERS: '1' } : {}), HTTPS_PROXY: 'http://gate:3128', HTTP_PROXY: 'http://gate:3128', NO_PROXY: 'flotilla-tools' };
    let container: Docker.Container;
    try {
      container = await this.docker.createContainer({
        name: `flt-${input.code}`, Image: input.image, User: 'node', Tty: false, Cmd: ['sleep', 'infinity'],
        Env: Object.entries(env).map(([k, v]) => `${k}=${v}`), WorkingDir: '/workspace',
        Labels: { 'flotilla.thread': input.threadId, 'flotilla.machine-boot': bootId },
        HostConfig: {
          Init: true, CapDrop: ['ALL'], SecurityOpt: ['no-new-privileges'], Privileged: false,
          PidsLimit: 256, Memory: budget.threadMemMb * 1024 * 1024, MemorySwap: budget.threadMemMb * 1024 * 1024, OomKillDisable: false, NanoCpus: Math.round(budget.threadCpus * 1e9),
          NetworkMode: network.id,
          Mounts: [
            { Type: 'volume', Source: volumeName, Target: '/workspace', ReadOnly: Boolean(input.workspaceFrom) },
            ...(nestedActive ? [{ Type: 'volume' as const, Source: `flt-docker-sock-${input.threadId}-${bootId}`, Target: '/run/flotilla-docker' }] : []),
            ...(input.cliHome ? [{ Type: 'volume' as const, Source: input.cliHome.threadVolume, Target: '/home/node/.claude' }] : []),
            ...(input.roMounts ?? []).map((m) => ({ Type: 'bind' as const, Source: m.source, Target: m.target, ReadOnly: true }))
          ]
        }
      });
      await container.start();
    } catch (err) {
      if (nestedActive) await this.removeNestedArtifacts(input.threadId, bootId).catch(() => undefined);
      throw err;
    }
    if (input.egressAllow) {
      const inspect = await network.inspect().catch(() => null);
      const gateIds = new Set((await this.docker.listContainers({ all: true, filters: { label: ['flotilla.role=gate'] } })).map((x) => x.Id));
      const gateIp = Object.entries(inspect?.Containers ?? {}).find(([id]) => gateIds.has(id))?.[1]?.IPv4Address?.split('/')[0];
      await gateClient(input.gate?.adminUrl, input.gate?.token).putNetwork(`flt-${input.threadId}`, input.egressAllow, gateIp).catch(() => undefined);
    }
    return { containerId: container.id };
  }

  transport(containerId: string): ProcessTransport { return new DockerExecTransport(this.docker, containerId); }

  async copyIn(containerId: string, dir: string, tar: Buffer): Promise<void> {
    await this.docker.getContainer(containerId).putArchive(tar, { path: dir });
  }

  async copyOut(containerId: string, path: string, maxBytes = Infinity): Promise<Buffer> {
    const stream = await this.docker.getContainer(containerId).getArchive({ path });
    const chunks: Buffer[] = []; let size = 0;
    for await (const chunk of stream) { size += chunk.length; if (size > maxBytes) { (stream as NodeJS.ReadableStream & { destroy(): void }).destroy(); throw new Error(`${path} is larger than ${maxBytes} bytes`); } chunks.push(Buffer.from(chunk)); }
    return Buffer.concat(chunks);
  }

  async stop(containerId: string): Promise<void> { await this.docker.getContainer(containerId).stop({ t: 5 }).catch(() => undefined); }

  async remove(containerId: string): Promise<void> {
    const container = this.docker.getContainer(containerId);
    const info = await container.inspect().catch(() => null);
    await container.remove({ force: true }).catch(() => undefined);
    const threadId = info?.Config?.Labels?.['flotilla.thread'] as string | undefined;
    const boot = info?.Config?.Labels?.['flotilla.machine-boot'] as string | undefined;
    if (threadId) await this.removeNestedArtifacts(threadId, boot).catch(() => undefined);
    const gateIds = new Set((await this.docker.listContainers({ all: true, filters: { label: ['flotilla.role=gate'] } })).map((x) => x.Id));
    for (const name of Object.keys(info?.NetworkSettings?.Networks ?? {})) {
      const network = this.docker.getNetwork(name);
      const serverRef = process.env.HOSTNAME;
      const serverId = serverRef ? await this.docker.getContainer(serverRef).inspect().then((x) => x.Id).catch(() => null) : null;
      let inspect = await network.inspect().catch(() => null);
      let attached = Object.entries(inspect?.Containers ?? {});
      const hasWorkload = () => attached.some(([id]) => !gateIds.has(id) && id !== serverId);
      if (!hasWorkload() && serverRef) {
        await network.disconnect({ Container: serverRef, Force: true }).catch(() => undefined);
        inspect = await network.inspect().catch(() => null);
        attached = Object.entries(inspect?.Containers ?? {});
      }
      // A wake may have started the replacement on the same thread network while the old
      // container was being removed. Leave that network, its gate rules, and any active
      // desktop attachment to the replacement intact.
      if (hasWorkload()) continue;
      await gateClient().deleteNetwork(name).catch(() => undefined);
      for (const [attachedId] of attached) await network.disconnect({ Container: attachedId, Force: true }).catch(() => undefined);
      await network.remove().catch(() => undefined);
    }
  }

  /** Runs a bounded read-only helper against the persisted workspace volume. This never starts or wakes the thread machine. */
  private async workspaceCapture(threadId: string, cmd: string[]): Promise<string> {
    const container = await this.docker.createContainer({
      Image: process.env.FLOTILLA_THREAD_IMAGE ?? 'flotilla-thread:dev', Cmd: cmd, User: 'node', Tty: false,
      Labels: { 'flotilla.thread': threadId, 'flotilla.workspace-reader': '1' },
      HostConfig: { NetworkMode: 'none', Mounts: [{ Type: 'volume', Source: `flt-workspace-${threadId}`, Target: '/workspace', ReadOnly: true }] }
    });
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; void container.kill().catch(() => undefined); }, 10_000);
    timer.unref();
    try {
      await container.start();
      const stream = await container.logs({ stdout: true, stderr: true, follow: true });
      const { PassThrough } = await import('node:stream');
      const out = new PassThrough(); const err = new PassThrough();
      this.docker.modem.demuxStream(stream, out, err);
      stream.on('end', () => { out.end(); err.end(); });
      stream.on('close', () => { out.end(); err.end(); });
      const collect = async (s: NodeJS.ReadableStream) => { const chunks: Buffer[] = []; let size = 0; for await (const c of s) { const b = Buffer.from(c); size += b.length; if (size <= 300_000) chunks.push(b); } return Buffer.concat(chunks).toString('utf8'); };
      const [text, errors] = await Promise.all([collect(out), collect(err)]);
      const result = await container.wait();
      if (timedOut) throw new Error('workspace read timed out');
      if ((result as { StatusCode?: number }).StatusCode !== 0) throw new Error(errors.trim() || `workspace read failed with exit ${(result as { StatusCode?: number }).StatusCode}`);
      return text;
    } finally {
      clearTimeout(timer);
      await container.remove({ force: true }).catch(() => undefined);
    }
  }
  async listWorkspaceFiles(threadId: string, path = ''): Promise<{ path: string; size: number }[]> {
    const text = await this.workspaceCapture(threadId, ['sh', '-c', 'cd /workspace && cd -- "$1" && find . -maxdepth 3 -type f -printf "%p\\t%s\\n" | sort | head -200', 'sh', path || '.']);
    return text.split('\n').filter(Boolean).map((line) => { const [p, size] = line.split('\t'); return { path: p.replace(/^\.\//, ''), size: Number(size) || 0 }; });
  }
  async readWorkspaceFile(threadId: string, path: string): Promise<string> {
    return this.workspaceCapture(threadId, ['sh', '-c', 'cd /workspace && test -f "$1" && test "$(wc -c <"$1")" -le 262144 && cat -- "$1"', 'sh', path]);
  }

  /** Deletes the persisted workspace volume after MachineCore's pre-delete backup hook succeeds. */
  async deleteWorkspace(threadId: string): Promise<void> {
    if (!/^[A-Za-z0-9_-]+$/.test(threadId)) throw new KernelDenied('scope', 'invalid thread id');
    await this.docker.getVolume(`flt-workspace-${threadId}`).remove({ force: true });
  }

  /** Finds the primary thread container, never its dockerd sidecar. */
  async findContainer(threadId: string): Promise<string | null> {
    const rows = await this.docker.listContainers({ all: true, filters: { label: [`flotilla.thread=${threadId}`] } });
    return rows.find((r) => r.Labels?.['flotilla.sidecar'] !== 'dockerd')?.Id ?? null;
  }

  /** Removes the deterministic per-thread network even when the container record is already gone. */
  async removeThreadNetwork(threadId: string): Promise<void> {
    await this.removeNestedArtifacts(threadId).catch(() => undefined);
    const name = `flt-${threadId}`;
    const gateIds = new Set((await this.docker.listContainers({ all: true, filters: { label: ['flotilla.role=gate'] } })).map((x) => x.Id));
    for (const row of await this.docker.listNetworks({ filters: { label: [`flotilla.thread=${threadId}`] } })) {
      const network = this.docker.getNetwork(row.Id);
      const serverRef = process.env.HOSTNAME;
      const serverId = serverRef ? await this.docker.getContainer(serverRef).inspect().then((x) => x.Id).catch(() => null) : null;
      let inspect = await network.inspect().catch(() => null);
      let attached = Object.entries(inspect?.Containers ?? {});
      const hasWorkload = () => attached.some(([id]) => !gateIds.has(id) && id !== serverId);
      if (!hasWorkload() && serverRef) {
        await network.disconnect({ Container: serverRef, Force: true }).catch(() => undefined);
        inspect = await network.inspect().catch(() => null);
        attached = Object.entries(inspect?.Containers ?? {});
      }
      if (hasWorkload()) throw new Error(`network ${name} is still in use`);
      await gateClient().deleteNetwork(inspect?.Name ?? name).catch(() => undefined);
      for (const [attachedId] of attached) await network.disconnect({ Container: attachedId, Force: true }).catch(() => undefined);
      await network.remove();
    }
  }

}
