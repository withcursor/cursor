export type NestedContainersMode = 'off' | 'sidecar-sysbox' | 'lima-vm';

export type HostNestedCapability =
  | { ok: true; runtime: 'sysbox-runc'; kernel: string; cgroupVersion: 'v2' }
  | { ok: false; reason: 'no-sysbox' | 'cgroup-v1' | 'kernel-too-old' | 'docker-unreachable'; detail?: string };

export type SidecarSpec = {
  threadId: string;
  code: string;
  name: string;
  runtime: 'sysbox-runc';
  image: string;
  networkName: string;
  socketVolume: string;
  dataVolume: string;
  socketPath: '/run/flotilla/docker.sock';
  cpus: number;
  memMb: number;
  pidsLimit: number;
  labels: { 'flotilla.thread': string; 'flotilla.sidecar': 'dockerd' };
};

export type NestedProbeInput = {
  dockerReachable: boolean;
  dockerRuntimes: string[];
  kernelRelease: string;
  cgroupVersion: 'v1' | 'v2' | 'unknown';
  minimumKernel?: [major: number, minor: number];
};

export type SidecarInspectShape = {
  Name?: string;
  Config?: { Labels?: Record<string, string>; User?: string };
  HostConfig?: {
    Runtime?: string; Privileged?: boolean; NetworkMode?: string; CapAdd?: string[]; CapDrop?: string[];
    SecurityOpt?: string[]; Binds?: string[]; Mounts?: { Type?: string; Source?: string; Destination?: string }[];
    Memory?: number; NanoCpus?: number; PidsLimit?: number | null;
  };
  NetworkSettings?: { Networks?: Record<string, unknown> };
};

export type NetworkInspectShape = { Internal?: boolean; Containers?: Record<string, { Name?: string }> };
export type ProbeNestedCapability = (input: NestedProbeInput) => HostNestedCapability;
export type SidecarCreateOptions<TCreateOptions = unknown> = (spec: SidecarSpec) => TCreateOptions;
export type AssertSidecarIsolated = (container: SidecarInspectShape, network: NetworkInspectShape) => void;
