import pg from 'pg';
import { CaptainScheduler } from '../captain/scheduler/index.js';
import { CaptainLifecycleStore, heuristicChangeDetector } from '../captain-lifecycle/index.js';
import { machineCore } from '../machines/machine-core.js';
import { defaultRunner } from '../routes/threads.route.js';

/** Captain lifecycle observer. It uses durable event positions, mirrored Captain events and the existing wake coalescer. */
export default {
  name: 'captain-lifecycle',
  async start({ log, env }: { log: Pick<Console, 'info' | 'warn' | 'error'>; env: NodeJS.ProcessEnv }) {
    if (env.FLOTILLA_CAPTAIN_LIFECYCLE === '0') return async () => undefined;
    const pool = new pg.Pool({ connectionString: env.DATABASE_URL ?? 'postgres://postgres@postgres:5432/flotilla' });
    const scheduler = new CaptainScheduler({ pool, wake: async (threadId, text) => { await defaultRunner().message(threadId, text, 'queue'); } });
    const store = new CaptainLifecycleStore(pool, { runner: defaultRunner() as never, machines: machineCore(), scheduler, detector: heuristicChangeDetector });
    const tick = () => void store.scanEvents().catch((err) => log.warn(`captain lifecycle scan failed: ${String((err as Error).message ?? err)}`));
    const timer = setInterval(tick, 5_000); timer.unref();
    const first = setTimeout(tick, 1_000); first.unref();
    return async () => { clearInterval(timer); clearTimeout(first); await pool.end(); };
  }
};
