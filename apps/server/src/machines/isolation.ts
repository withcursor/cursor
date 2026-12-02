import { KernelDenied } from '@flotilla/core/types';
import type { NetworkInspectShape, SidecarInspectShape } from '@flotilla/core/compute/nestedContainers';

type Inspect = {
  Name?: string;
  Config?: { User?: string };
  HostConfig?: {
    CapDrop?: string[]; SecurityOpt?: string[]; Binds?: string[]; Mounts?: { Source?: string; Destination?: string }[];
    PidsLimit?: number | null; Memory?: number; Privileged?: boolean;
  };
  NetworkSettings?: { Networks?: Record<string, unknown> };
};
type NetworkInspect = { Internal?: boolean; Containers?: Record<string, { Name?: string }> };

function deny(detail: string): never { throw new KernelDenied('isolation', detail); }

export function assertIsolated(container: Inspect, network: NetworkInspect): void {
  if (!container.Config?.User || container.Config.User === '0' || container.Config.User === 'root') deny('container runs as root');
  const host = container.HostConfig ?? {};
  if (!(host.CapDrop ?? []).includes('ALL')) deny('missing CapDrop ALL');
  if (!(host.SecurityOpt ?? []).some((x) => x.startsWith('no-new-privileges'))) deny('missing no-new-privileges');
  const mounts = [...(host.Binds ?? []), ...(host.Mounts ?? []).map((m) => `${m.Source}:${m.Destination}`)];
  if (mounts.some((m) => m.includes('/var/run/docker.sock'))) deny('docker socket mounted');
  if (!host.PidsLimit || host.PidsLimit <= 0) deny('missing pids limit');
  if (!host.Memory || host.Memory <= 0) deny('missing memory limit');
  if (host.Privileged) deny('privileged container');
  const networks = Object.keys(container.NetworkSettings?.Networks ?? {});
  if (networks.length !== 1) deny('container must have exactly one network');
  if (!network.Internal) deny('thread network is not internal');
  const members = Object.values(network.Containers ?? {}).map((c) => c.Name ?? '');
  const self = (container.Name ?? '').replace(/^\//, '');
  const sidecar = `${self}-dockerd`;
  const nonGate = members.filter((name) => !name.includes('gate') && name !== self && name !== sidecar);
  if (members.length > 3 || nonGate.length > 0) deny('unexpected network member');
}

export function assertSidecarIsolated(container: SidecarInspectShape, network: NetworkInspectShape): void {
  const name = (container.Name ?? '').replace(/^\//, '');
  if (!/^flt-[A-Za-z0-9-]+-dockerd$/.test(name)) deny('invalid sidecar name');
  const labels = container.Config?.Labels ?? {};
  if (labels['flotilla.sidecar'] !== 'dockerd' || !labels['flotilla.thread']) deny('missing sidecar label');
  const host = container.HostConfig ?? {};
  if (host.Runtime !== 'sysbox-runc') deny('sidecar must use sysbox-runc');
  if (host.Privileged) deny('privileged sidecar');
  if (host.NetworkMode === 'host') deny('sidecar host network');
  if ((host.CapAdd ?? []).length) deny('sidecar added capability');
  if ((host.SecurityOpt ?? []).some((x) => x.includes('unconfined'))) deny('sidecar unconfined profile');
  const binds = host.Binds ?? [];
  if (binds.length) deny(binds.some((m) => m.includes('/var/run/docker.sock')) ? 'docker socket mounted' : 'sidecar host bind mount');
  for (const mount of host.Mounts ?? []) {
    if (mount.Type !== 'volume') deny('sidecar host mount');
    if (`${mount.Source}:${mount.Destination}`.includes('/var/run/docker.sock')) deny('docker socket mounted');
  }
  if (!host.Memory || host.Memory <= 0) deny('missing memory limit');
  if (!host.NanoCpus || host.NanoCpus <= 0) deny('missing cpu limit');
  if (!host.PidsLimit || host.PidsLimit <= 0) deny('missing pids limit');
  const networks = Object.keys(container.NetworkSettings?.Networks ?? {});
  if (networks.length !== 1) deny('sidecar must have exactly one network');
  if (!network.Internal) deny('thread network is not internal');
  const members = Object.values(network.Containers ?? {}).map((c) => c.Name ?? '');
  if (!members.includes(name)) deny('sidecar is not on the thread network');
}
