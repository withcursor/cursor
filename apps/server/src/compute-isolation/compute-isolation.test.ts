import { describe, expect, it } from 'vitest';
import { assertIsolatedComputer, assertLimaNetworkYaml, dockerGateNetworkPlan, limaNetworkStatus, limaNetworkYaml } from './index.js';

const good = { user: '1000:1000', hostConfig: { networkMode: 'flotilla-internal', privileged: false, capDrop: ['ALL'], securityOpt: ['no-new-privileges'], mounts: [{ type: 'volume', source: 'data', target: '/home/agent' }], nanoCpus: 1, memoryBytes: 10, memorySwapBytes: 10, pidsLimit: 20 } };
describe('compute network isolation', () => {
  it('accepts constrained docker computers and rejects host access', () => {
    expect(assertIsolatedComputer(good)).toEqual({ ok: true, failures: [] });
    const bad = structuredClone(good); bad.hostConfig.mounts.push({ type: 'bind', source: '/var/run/docker.sock', target: '/docker.sock' });
    expect(assertIsolatedComputer(bad).failures.join(' ')).toContain('docker socket');
    bad.hostConfig.networkMode = 'host'; expect(assertIsolatedComputer(bad).failures).toContain('host or missing network');
  });
  it('routes docker egress through the internal gate network', () => {
    expect(dockerGateNetworkPlan()).toMatchObject({ networkMode: 'flotilla-internal', publicIpDirectEgress: 'refused-by-gate' });
  });
  it('validates lima gate-forwarding intent and labels vz weaker enforcement', () => {
    const yaml = limaNetworkYaml(); expect(assertLimaNetworkYaml(yaml)).toEqual({ ok: true, failures: [] });
    expect(limaNetworkStatus('vz').enforcement).toBe('network-only-weaker');
  });
});
