import pg from 'pg';
import type { ProcessTransport } from '@flotilla/core/types';
import { ApiFailure } from '../api-platform/types.js';
import { MACHINE_SIZES, type MachineCore } from '../machines/machine-core.js';
import type { JobExecutor } from '../wakes/types.js';

type Row = Record<string, any>;
type Driver = { transport(containerId: string): ProcessTransport };
type RunnerLike = { wakeMachine(threadId: string): Promise<void>; deps: { driver: Driver } };

async function collect(stream: AsyncIterable<string>, parts: string[]): Promise<void> {
  for await (const line of stream) {
    parts.push(line);
    if (parts.join('\n').length > 64 * 1024) parts.splice(0, parts.length - 20);
  }
}


/** Awake-machine cost in USD/sec for wake-job spending caps; zero when no sized lease exists yet. */
export async function machineJobUsdPerSec(machines: MachineCore, threadId: string): Promise<number> {
  const [lease] = (await machines.pool.query('SELECT size FROM machine_leases WHERE thread_id=$1', [threadId])).rows as Row[];
  const rate = lease?.size ? MACHINE_SIZES[lease.size as keyof typeof MACHINE_SIZES]?.microUsdPerHour : undefined;
  return rate ? rate / 1_000_000 / 3600 : 0;
}

/** Runs a wake job's argv inside the thread's awake pool machine; aborting the job signals its process group. */
export function machineJobExecutor(deps: { runner: RunnerLike; machines: MachineCore }): JobExecutor {
  return async (threadId, spec, signal) => {
    await deps.runner.wakeMachine(threadId);
    const [lease] = (await deps.machines.pool.query(`SELECT container_id FROM machine_leases WHERE thread_id=$1 AND state='awake'`, [threadId])).rows as Row[];
    if (!lease?.container_id) throw new ApiFailure('Conflict', 'machine is not awake');
    const transport = deps.runner.deps.driver.transport(String(lease.container_id));
    const handle = transport.spawn(spec.argv, { cwd: '/workspace', env: {} });
    const parts: string[] = [];
    const reading = Promise.all([collect(handle.stdout, parts).catch(() => undefined), collect(handle.stderr, parts).catch(() => undefined)]);
    let killTimer: NodeJS.Timeout | null = null;
    const abort = () => {
      void handle.signal('SIGTERM').catch(() => undefined);
      killTimer ??= setTimeout(() => { void handle.signal('SIGKILL').catch(() => undefined); }, 1_000);
      killTimer.unref?.();
    };
    if (signal.aborted) abort(); else signal.addEventListener('abort', abort, { once: true });
    const exited = await handle.exit;
    signal.removeEventListener('abort', abort);
    if (killTimer) clearTimeout(killTimer);
    await reading;
    return { code: exited.code, output: parts.join('\n').slice(-64 * 1024) };
  };
}

/** Marks the automation run whose thread run just ended, preserving the thread and final output/error in `automation_runs.output`. */
export class MachineJobsStore {
  readonly pool: pg.Pool;
  constructor(databaseUrl: string) { this.pool = new pg.Pool({ connectionString: databaseUrl, max: 2 }); }
  private async q(sql: string, params: unknown[] = []): Promise<Row[]> { return (await this.pool.query(sql, params)).rows; }
  async automationRunFinished(input: { threadId: string; runId: string; state: string }): Promise<void> {
    if (!['completed', 'failed', 'cancelled'].includes(input.state)) return;
    const [automationRun] = await this.q(
      `SELECT ar.* FROM automation_runs ar
       JOIN thread_inbox ti ON ti.id=ar.output->>'inboxItemId'
       WHERE ar.thread_id=$1 AND ti.run_id=$2 AND ar.status IN ('queued','running')
       ORDER BY ar.created_at DESC LIMIT 1`, [input.threadId, input.runId]);
    if (!automationRun) return;
    const [text] = await this.q(`SELECT string_agg(payload->>'text', '' ORDER BY seq) AS output FROM events WHERE thread_id=$1 AND run_id=$2 AND kind='agent.delta'`, [input.threadId, input.runId]);
    const [run] = await this.q('SELECT error FROM runs WHERE id=$1', [input.runId]);
    const error = run?.error && typeof run.error === 'object' ? String((run.error as Row).message ?? '') : run?.error ? String(run.error) : null;
    const status = input.state === 'completed' ? 'completed' : input.state === 'cancelled' ? 'cancelled' : 'failed';
    await this.q(
      `UPDATE automation_runs SET status=$2, output=output||jsonb_build_object('threadRunId',$3::text,'finalOutput',$4::text,'error',$5::text), updated_at=now()
       WHERE id=$1 AND status IN ('queued','running')`, [automationRun.id, status, input.runId, String(text?.output ?? '').slice(-64 * 1024), error]);
  }
}

const stores = new Map<string, MachineJobsStore>();
export function machineJobsStore(databaseUrl = process.env.DATABASE_URL ?? 'postgres://postgres@postgres:5432/flotilla'): MachineJobsStore {
  let s = stores.get(databaseUrl); if (!s) stores.set(databaseUrl, (s = new MachineJobsStore(databaseUrl))); return s;
}
