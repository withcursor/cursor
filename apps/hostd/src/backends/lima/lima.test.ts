import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LimaBackend, assertLimaIsolation, renderLimaYaml } from './index.js';

const spec = { id: 'cap-one', backend: 'lima' as const, cpus: 2, memoryMb: 2048, diskGb: 20 };
function fixture(vmType: 'qemu' | 'vz' = 'qemu') {
  const calls: string[][] = []; const dataDir = mkdtempSync(join(tmpdir(), 'lima-'));
  const backend = new LimaBackend({ dataDir, vmType, run: async (argv) => { calls.push(argv); return { code: 0, stdout: '', stderr: '' }; } });
  return { calls, dataDir, backend };
}
describe('lima backend', () => {
  it('renders golden isolated yaml with no host mounts', () => {
    const yaml = renderLimaYaml(spec, 'qemu');
    expect(yaml).toContain('mounts: []'); expect(yaml).toContain('vmType: qemu'); expect(assertLimaIsolation(yaml)).toEqual([]);
  });
  it('uses argv arrays for lifecycle and qemu snapshots', async () => {
    const f = fixture('qemu'); expect((await f.backend.create(spec)).state).toBe('created'); await f.backend.start('cap-one'); await f.backend.snapshot('cap-one');
    expect(f.calls[0][0]).toBe('limactl'); expect(f.calls.every((x) => Array.isArray(x))).toBe(true); expect(f.calls.some((x) => x.join(' ').includes('snapshot create'))).toBe(true);
    expect(readFileSync(f.backend.yamlPath('cap-one'), 'utf8')).toContain('memory: 2048MiB');
  });
  it('uses stop plus data-copy semantics for vz snapshots', async () => {
    const f = fixture('vz'); await f.backend.create(spec); await import('node:fs/promises').then(fs => fs.writeFile(join(f.dataDir, 'cap-one', 'data.qcow2'), 'disk')); const snap = await f.backend.snapshot('cap-one');
    expect(snap.snapshot).toMatch(/^snap-/); expect(f.calls.some((x) => x.join(' ') === 'limactl stop cap-one')).toBe(true); expect(f.calls.some((x) => x.includes('snapshot'))).toBe(false);
  });
  it('refuses unsafe argv', async () => {
    const f = fixture(); await expect(f.backend.exec(['limactl', 'start', 'x;rm'])).rejects.toThrow('unsafe');
  });
});
