import { ComputeError, routeForThread, type ComputeCapacity, type ComputeDriver, type ComputeRoute, type ComputeSpec, type ComputeState } from '@flotilla/core/compute/index';
import type { MachineDriver } from '../machines/machine-core.js';

export type BackendRegistry = Partial<Record<'docker' | 'docker-isolated' | 'lima', ComputeDriver>>;
export function isolationEnabled(env: Record<string,string|undefined> = process.env): boolean {
  return env.FLOTILLA_COMPUTE_ISOLATION === '1' || env.FLOTILLA_COMPUTE_ISOLATION === 'true';
}
/** Default/off resolution returns the legacy adapter without contacting hostd or an isolated backend. */
export function resolveComputeDriver(env: Record<string,string|undefined>, backends: BackendRegistry, legacy: ComputeDriver): ComputeDriver {
  if (!isolationEnabled(env)) return legacy;
  const name = (env.FLOTILLA_COMPUTE_BACKEND ?? 'docker-isolated') as keyof BackendRegistry;
  const backend = backends[name];
  if (!backend) throw new ComputeError('backend-missing', `compute backend ${String(name)} is not installed`);
  return backend;
}
export function unimplemented<T>(name: string): Promise<T> { return Promise.reject(new ComputeError('verb-unimplemented', `${name} is not implemented by this compute driver`)); }
/** Thin compatibility wrapper for today's MachineDriver behavior; creation/start remain owned by existing runner code. */
export class MachineComputeAdapter implements ComputeDriver {
  constructor(private machine: MachineDriver) {}
  capacity(): Promise<ComputeCapacity> { return unimplemented('capacity'); }
  create(_spec: ComputeSpec): Promise<ComputeState> { return unimplemented('create'); }
  start(_id: string): Promise<ComputeState> { return unimplemented('start'); }
  async stop(id: string) { await this.machine.stop(id); return { id, backend: 'docker' as const, state: 'stopped' as const }; }
  snapshot(_id: string): Promise<{ snapshot: string }> { return unimplemented('snapshot'); }
  restore(_id: string, _snapshot: string): Promise<ComputeState> { return unimplemented('restore'); }
  recreate(_id: string): Promise<ComputeState> { return unimplemented('recreate'); }
  async destroy(id: string) { await this.machine.remove?.(id); return { destroyed: true }; }
  async transport(id: string) { void this.machine.transport(id); return { transport: `machine-exec://${id}` }; }
  cdpEndpoint(_id: string): Promise<{ endpoint: string }> { return unimplemented('cdpEndpoint'); }
}
export function routeIsolatedThread(input: { captainId: string; threadId: string; crewOf?: string | null; mode?: 'off' | 'isolated'; computerId?: string }): ComputeRoute { return routeForThread(input); }
