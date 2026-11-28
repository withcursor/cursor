export type IsolationAssertion = { ok: boolean; failures: string[] };
export type DockerComputerShape = {
  user?: string;
  hostConfig?: { networkMode?: string; privileged?: boolean; capDrop?: string[]; securityOpt?: string[]; mounts?: Array<{ type?: string; source?: string; target?: string }>; binds?: string[]; nanoCpus?: number; memoryBytes?: number; memorySwapBytes?: number; pidsLimit?: number };
};

export function assertIsolatedComputer(shape: DockerComputerShape): IsolationAssertion {
  const h = shape.hostConfig ?? {}; const failures: string[] = [];
  const mounts = [...(h.mounts ?? []).map((m) => `${m.type}:${m.source}`), ...(h.binds ?? [])];
  if (!shape.user || shape.user === '0' || shape.user === 'root') failures.push('root user');
  if (h.privileged) failures.push('privileged mode');
  if (h.networkMode === 'host' || !h.networkMode) failures.push('host or missing network');
  if (!(h.capDrop ?? []).includes('ALL')) failures.push('capabilities not dropped');
  if (!(h.securityOpt ?? []).includes('no-new-privileges')) failures.push('no-new-privileges missing');
  if (!h.nanoCpus || !h.memoryBytes || h.memorySwapBytes !== h.memoryBytes || !h.pidsLimit) failures.push('missing cpu/memory/swap/pid limits');
  for (const m of mounts) {
    if (m.includes('docker.sock')) failures.push('docker socket mounted');
    if (m.startsWith('bind:') || (!m.startsWith('volume:') && m.includes('/'))) failures.push(`host mount ${m}`);
  }
  return { ok: failures.length === 0, failures };
}

export type DockerGateNetworkPlan = { networkMode: string; gateAdminUrl: string; networkName: string; publicIpDirectEgress: 'refused-by-gate' };
export function dockerGateNetworkPlan(input: { networkName?: string; gateAdminUrl?: string } = {}): DockerGateNetworkPlan {
  const networkName = input.networkName ?? 'flotilla-internal';
  return { networkMode: networkName, gateAdminUrl: input.gateAdminUrl ?? 'http://flotilla-gate:8080', networkName, publicIpDirectEgress: 'refused-by-gate' };
}

export function limaNetworkYaml(networkName = 'flotilla-gate'): string {
  return `# unverified against live limactl network schema in unit tests
networks:
  - lima: ${networkName}
# flotilla-gate network intent: restrict=on; forwarding terminates at the Flotilla egress gate
`;
}
export function limaNetworkStatus(vmType: 'qemu' | 'vz'): { enforcement: 'guest-and-network' | 'network-only-weaker'; note: string } {
  return vmType === 'qemu'
    ? { enforcement: 'guest-and-network', note: 'qemu uses restrict=on plus gate forwarding' }
    : { enforcement: 'network-only-weaker', note: 'vz guest-enforced restrictions are weaker; gate forwarding is still required' };
}
export function assertLimaNetworkYaml(yaml: string): IsolationAssertion {
  const failures: string[] = [];
  if (!yaml.includes('restrict=on')) failures.push('restrict=on missing');
  if (!yaml.includes('flotilla-gate') && !yaml.includes('lima:')) failures.push('gate forwarding network missing');
  if (/0\.0\.0\.0|host network/.test(yaml)) failures.push('public or host networking');
  return { ok: failures.length === 0, failures };
}
