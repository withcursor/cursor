export type ComputeBackendName = 'docker' | 'docker-isolated' | 'lima';
export type ComputeCapacity = { cpus: number; memoryMb: number; diskGb: number };
export type ComputeSpec = { id: string; backend: ComputeBackendName; cpus: number; memoryMb: number; diskGb: number; image?: string; dataPath?: string; ownerCaptainId?: string };
export type ComputeState = { id: string; backend: ComputeBackendName; state: 'absent' | 'created' | 'running' | 'stopped'; transport?: string; cdpEndpoint?: string };
export type ComputeDriver = {
  capacity(): Promise<ComputeCapacity>;
  create(spec: ComputeSpec): Promise<ComputeState>;
  start(id: string): Promise<ComputeState>;
  stop(id: string): Promise<ComputeState>;
  snapshot(id: string): Promise<{ snapshot: string }>;
  restore(id: string, snapshot: string): Promise<ComputeState>;
  recreate(id: string): Promise<ComputeState>;
  destroy(id: string, opts?: { keepDisk?: boolean }): Promise<{ destroyed: boolean }>;
  transport(id: string): Promise<{ transport: string }>;
  cdpEndpoint(id: string): Promise<{ endpoint: string }>;
};
export const computeDriverVerbs = ['capacity','create','start','stop','snapshot','restore','recreate','destroy','transport','cdpEndpoint'] as const;
export type ComputeErrorKind = 'backend-missing' | 'verb-unimplemented' | 'isolation-off';
export class ComputeError extends Error { constructor(readonly kind: ComputeErrorKind, message: string) { super(message); this.name = 'ComputeError'; } }
export type ComputeMode = 'off' | 'isolated';
export type ComputeRoute = { mode: ComputeMode; captainId: string; computerId?: string; threadId: string; workspacePath: string; linuxUser?: string };
export function isolatedWorkspace(captainId: string, threadId: string): string {
  const clean = (x: string) => x.replace(/[^a-zA-Z0-9_-]/g, '-');
  return `/home/agent/workspaces/${clean(captainId)}/${clean(threadId)}`;
}
export function routeForThread(input: { captainId: string; threadId: string; crewOf?: string | null; mode?: ComputeMode; computerId?: string }): ComputeRoute {
  const owner = input.crewOf ?? input.captainId;
  const mode = input.mode ?? 'off';
  return { mode, captainId: owner, computerId: mode === 'isolated' ? input.computerId : undefined, threadId: input.threadId, workspacePath: mode === 'isolated' ? isolatedWorkspace(owner, input.threadId) : '/workspace', linuxUser: mode === 'isolated' ? 'agent' : undefined };
}
