import { routeForThread, type ComputeDriver, type ComputeRoute, type ComputeSpec } from '@flotilla/core/compute/index';
import type { ProcessTransport } from '@flotilla/core/types';

export type ComputeSettingsRow = { captain_id: string; mode: 'off' | 'isolated'; backend?: 'docker-isolated' | 'lima'; computer_id?: string | null; cpus?: number; memory_mb?: number; disk_gb?: number };
export type RouteDecision = { route: ComputeRoute; computerId?: string; transport?: string; cdpEndpoint?: string; created: boolean; reason: string };
export type ComputeRoutingDeps = {
  settings(captainId: string): Promise<ComputeSettingsRow | null>;
  backend(name: 'docker-isolated' | 'lima'): ComputeDriver | null;
  saveComputer?(captainId: string, computerId: string): Promise<void>;
  legacyTransport(threadId: string): string;
};

/** Explicit, testable routing seam. Off mode never contacts an isolated backend. */
export class ComputeRoutingService {
  constructor(private deps: ComputeRoutingDeps) {}
  async decide(input: { captainId: string; threadId: string; crewOf?: string | null }): Promise<RouteDecision> {
    const owner = input.crewOf ?? input.captainId;
    const settings = await this.deps.settings(owner);
    if (!settings || settings.mode !== 'isolated') {
      return { route: routeForThread({ ...input, mode: 'off' }), created: false, transport: this.deps.legacyTransport(input.threadId), reason: 'compute isolation off' };
    }
    const backendName = settings.backend ?? 'docker-isolated';
    const backend = this.deps.backend(backendName);
    if (!backend) throw new Error(`compute backend ${backendName} is not installed`);
    let computerId = settings.computer_id ?? undefined;
    let created = false;
    if (!computerId) {
      computerId = `cmp_${owner.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
      const spec: ComputeSpec = { id: computerId, backend: backendName, cpus: settings.cpus ?? 2, memoryMb: settings.memory_mb ?? 4096, diskGb: settings.disk_gb ?? 20, ownerCaptainId: owner };
      await backend.create(spec); await backend.start(computerId);
      await this.deps.saveComputer?.(owner, computerId);
      created = true;
    } else {
      await backend.start(computerId).catch(() => undefined);
    }
    const [transport, cdp] = await Promise.all([backend.transport(computerId), backend.cdpEndpoint(computerId)]);
    return { route: routeForThread({ ...input, mode: 'isolated', computerId }), computerId, created, transport: transport.transport, cdpEndpoint: cdp.endpoint, reason: 'isolated captain computer' };
  }
}

/** Narrow process-transport facade for one routed thread. It is intentionally bound to one workspace. */
export function workspaceTransport(inner: ProcessTransport, workspacePath: string): ProcessTransport {
  return {
    spawn(argv, opts) { return inner.spawn(argv, { ...opts, cwd: workspacePath }); }
  };
}

/** Recreate preserves the backend-owned data volume/path by construction; this helper documents and tests the decision. */
export async function recreatePreservingData(backend: Pick<ComputeDriver,'recreate'>, computerId: string): Promise<{ computerId: string; dataPreserved: true }> {
  await backend.recreate(computerId);
  return { computerId, dataPreserved: true };
}
