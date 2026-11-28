import type { Capacity, ComputeDriver, ComputeSpec, ComputeState } from '../../index.js';

type Inspect = { State?: { Running?: boolean } };
export type DockerContainerLike = {
  id: string;
  start(): Promise<unknown>;
  stop(): Promise<unknown>;
  remove(opts?: Record<string, unknown>): Promise<unknown>;
  inspect(): Promise<Inspect>;
  commit?(opts: Record<string, unknown>): Promise<unknown>;
};
export type DockerLike = {
  info(): Promise<{ NCPU?: number; MemTotal?: number; Runtimes?: string[] | Record<string, unknown> }>;
  createVolume(opts: { Name: string; Labels?: Record<string, string> }): Promise<unknown>;
  removeVolume?(name: string): Promise<unknown>;
  createContainer(opts: Record<string, unknown>): Promise<DockerContainerLike>;
  getContainer(id: string): DockerContainerLike;
};
export type IsolationReport = { ok: boolean; failures: string[]; runtime: string; diskEnforcement: string };

const mib = 1024 * 1024;
const volumeName = (id: string) => `flotilla-computer-${id}-data`;
export const containerName = (id: string) => `flotilla-computer-${id}`;

export function assertDockerIsolation(create: Record<string, unknown>): IsolationReport {
  const host = (create.HostConfig ?? {}) as Record<string, unknown>;
  const failures: string[] = [];
  const text = JSON.stringify(create);
  if (text.includes('/var/run/docker.sock') || text.includes('/run/docker.sock')) failures.push('docker socket mounted');
  if (host.Privileged === true) failures.push('privileged mode');
  if (host.NetworkMode === 'host') failures.push('host network');
  for (const mount of (host.Mounts ?? []) as Array<Record<string, unknown>>) if (mount.Type === 'bind') failures.push(`host bind mount ${String(mount.Source)}`);
  if (!host.NanoCpus || !host.Memory || host.MemorySwap !== host.Memory || !host.PidsLimit) failures.push('missing cpu/memory/swap/pid limits');
  if (!Array.isArray(host.CapDrop) || !(host.CapDrop as unknown[]).includes('ALL')) failures.push('capabilities not dropped');
  if (!Array.isArray(host.SecurityOpt) || !(host.SecurityOpt as unknown[]).includes('no-new-privileges')) failures.push('no-new-privileges missing');
  if (!host.ReadonlyRootfs) failures.push('root filesystem writable');
  return { ok: failures.length === 0, failures, runtime: String(host.Runtime ?? 'runc'), diskEnforcement: String(host.StorageOpt && (host.StorageOpt as Record<string, unknown>).size || 'backend-planned') };
}

export class DockerIsolatedBackend implements ComputeDriver {
  private readonly specs = new Map<string, ComputeSpec>();
  constructor(private docker: DockerLike, private opts: { network?: string; image?: string; diskEnforcement?: 'xfs-project-quota' | 'fixed-loopback-ext4' | 'unverified' } = {}) {}
  async capacity(): Promise<Capacity> {
    const info = await this.docker.info().catch(() => ({ NCPU: undefined, MemTotal: undefined, Runtimes: undefined }));
    return { cpus: Math.max(1, Number(info.NCPU ?? 1)), memoryMb: Math.max(256, Math.floor(Number(info.MemTotal ?? 268435456) / mib)), diskGb: 64 };
  }
  private async runtime(): Promise<string> {
    const info = await this.docker.info().catch(() => ({ NCPU: undefined, MemTotal: undefined, Runtimes: undefined }));
    const runtimes = Array.isArray(info.Runtimes) ? info.Runtimes : Object.keys(info.Runtimes ?? {});
    return runtimes.includes('runsc') ? 'runsc' : 'runc';
  }
  createOptions(spec: ComputeSpec, runtime: string): Record<string, unknown> {
    const memory = Math.floor(spec.memoryMb * mib);
    const create = {
      name: containerName(spec.id), Image: spec.image ?? this.opts.image ?? 'flotilla-computer-isolated:dev', User: '1000:1000', WorkingDir: '/home/agent', Env: ['DISPLAY=:0'],
      HostConfig: {
        Runtime: runtime, NetworkMode: this.opts.network ?? 'flotilla-internal', NanoCpus: Math.floor(spec.cpus * 1_000_000_000), Memory: memory, MemorySwap: memory, PidsLimit: 256,
        CapDrop: ['ALL'], SecurityOpt: ['no-new-privileges'], Privileged: false, ReadonlyRootfs: true, Tmpfs: { '/tmp': 'rw,noexec,nosuid,size=256m' },
        Mounts: [{ Type: 'volume', Source: volumeName(spec.id), Target: '/home/agent' }], StorageOpt: { size: `${spec.diskGb}G` }, RestartPolicy: { Name: 'unless-stopped' }
      },
      Labels: { 'flotilla.compute': '1', 'flotilla.computer': spec.id }
    };
    const isolation = assertDockerIsolation(create);
    if (!isolation.ok) throw new Error(`isolation refused: ${isolation.failures.join(', ')}`);
    return create;
  }
  async create(spec: ComputeSpec): Promise<ComputeState> {
    await this.docker.createVolume({ Name: volumeName(spec.id), Labels: { 'flotilla.compute': '1', 'flotilla.computer': spec.id } });
    const c = await this.docker.createContainer(this.createOptions(spec, await this.runtime()));
    this.specs.set(spec.id, spec);
    return { id: spec.id, backend: 'docker-isolated', state: 'created', transport: `docker-exec://${c.id}` };
  }
  private container(id: string): DockerContainerLike { return this.docker.getContainer(containerName(id)); }
  async start(id: string): Promise<ComputeState> { const c = this.container(id); await c.start(); return { id, backend: 'docker-isolated', state: 'running', transport: `docker-exec://${c.id}`, cdpEndpoint: `cdp://${containerName(id)}:9222` }; }
  async stop(id: string): Promise<ComputeState> { await this.container(id).stop(); return { id, backend: 'docker-isolated', state: 'stopped' }; }
  async snapshot(id: string): Promise<{ snapshot: string }> {
    const snapshot = `flotilla-computer-snapshot/${id}:${Date.now()}`;
    const c = this.container(id);
    if (!c.commit) throw new Error('docker commit unsupported');
    await c.commit({ repo: snapshot.split(':')[0], tag: snapshot.split(':')[1] });
    return { snapshot };
  }
  async restore(id: string, snapshot: string): Promise<ComputeState> {
    const spec = this.specs.get(id); if (!spec) throw new Error('computer not found');
    await this.container(id).remove({ force: true }).catch(() => undefined);
    return this.create({ ...spec, image: snapshot });
  }
  async recreate(id: string): Promise<ComputeState> {
    const spec = this.specs.get(id); if (!spec) throw new Error('computer not found');
    await this.container(id).remove({ force: true }).catch(() => undefined);
    return this.create(spec);
  }
  async destroy(id: string, opts: { keepDisk?: boolean } = {}): Promise<{ destroyed: boolean }> {
    await this.container(id).remove({ force: true }).catch(() => undefined);
    if (opts.keepDisk === false) { if (!this.docker.removeVolume) throw new Error('disk removal unsupported by docker adapter'); await this.docker.removeVolume(volumeName(id)); }
    this.specs.delete(id);
    return { destroyed: true };
  }
  async transport(id: string): Promise<{ transport: string }> { return { transport: `docker-exec://${this.container(id).id}` }; }
  async cdpEndpoint(id: string): Promise<{ endpoint: string }> { return { endpoint: `cdp://${containerName(id)}:9222` }; }
  async status(): Promise<{ runtime: string; diskEnforcement: string }> { return { runtime: await this.runtime(), diskEnforcement: this.opts.diskEnforcement ?? 'unverified' }; }
}
