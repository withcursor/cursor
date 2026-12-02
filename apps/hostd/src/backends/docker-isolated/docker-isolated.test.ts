import { describe, expect, it } from 'vitest';
import { DockerIsolatedBackend, assertDockerIsolation } from './index.js';

function fakeDocker() {
  const created: Record<string, unknown>[] = []; const volumes: string[] = []; const removedVolumes: string[] = []; const actions: string[] = [];
  const docker = {
    async info() { return { NCPU: 8, MemTotal: 16 * 1024 ** 3, Runtimes: ['runc', 'runsc'] }; },
    async createVolume(o: { Name: string }) { volumes.push(o.Name); },
    async removeVolume(n: string) { removedVolumes.push(n); },
    async createContainer(o: Record<string, unknown>) { created.push(o); return { id: 'abc', async start() { actions.push('start'); }, async stop() { actions.push('stop'); }, async remove() { actions.push('remove'); }, async inspect() { return { State: { Running: true } }; }, async commit() { actions.push('commit'); } }; },
    getContainer() { return { id: 'abc', async start() { actions.push('start'); }, async stop() { actions.push('stop'); }, async remove() { actions.push('remove'); }, async inspect() { return { State: { Running: true } }; }, async commit() { actions.push('commit'); } }; }
  };
  return { docker, created, volumes, removedVolumes, actions };
}
const spec = { id: 'cap-one', backend: 'docker-isolated' as const, cpus: 2, memoryMb: 2048, diskGb: 20 };
describe('docker isolated backend', () => {
  it('creates one constrained container with a persistent data volume', async () => {
    const f = fakeDocker(); const b = new DockerIsolatedBackend(f.docker);
    expect((await b.create(spec)).state).toBe('created');
    expect(f.volumes).toEqual(['flotilla-computer-cap-one-data']);
    const host = f.created[0].HostConfig as Record<string, unknown>;
    expect(host.Runtime).toBe('runsc'); expect(host.NetworkMode).toBe('flotilla-internal'); expect(host.Privileged).toBe(false);
    expect(host.Memory).toBe(2048 * 1024 * 1024); expect(host.MemorySwap).toBe(host.Memory); expect(host.NanoCpus).toBe(2_000_000_000);
    expect(assertDockerIsolation(f.created[0]).ok).toBe(true);
  });
  it('recreate replaces only the system container and destroy keeps disk by default', async () => {
    const f = fakeDocker(); const b = new DockerIsolatedBackend(f.docker); await b.create(spec);
    await b.start('cap-one'); await b.snapshot('cap-one'); await b.recreate('cap-one'); await b.destroy('cap-one');
    expect(f.actions.join(',')).toContain('start'); expect(f.actions.join(',')).toContain('commit'); expect(f.removedVolumes).toEqual([]);
    await b.create(spec); await b.destroy('cap-one', { keepDisk: false }); expect(f.removedVolumes).toEqual(['flotilla-computer-cap-one-data']);
  });
  it('refuses unsafe generated options', () => {
    const b = new DockerIsolatedBackend(fakeDocker().docker); const create = b.createOptions(spec, 'runc') as { HostConfig: Record<string, unknown> };
    create.HostConfig.Privileged = true;
    expect(assertDockerIsolation(create).failures).toContain('privileged mode');
  });
});
