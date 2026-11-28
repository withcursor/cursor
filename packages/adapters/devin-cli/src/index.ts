import type { AdapterEvent, AgentAdapter, MachineCtx, ResumeInput, RunId, StartInput } from '@flotilla/core/types';
import { runJsonl } from '@flotilla/adapter-host';

const DATA_HOME = '/home/node/.claude/.devin-xdg';
export function argvFor(input: StartInput | ResumeInput): string[] {
  return ['devin', '--print', '--respect-workspace-trust', 'false', '--permission-mode', 'dangerous', '--model', input.model ?? 'swe', '--', input.prompt];
}
export function parseDevinLine(line: string): AdapterEvent[] {
  if (/Quota exhausted|Usage limit reached/.test(line)) return [{ t: 'done', stopReason: 'error', error: 'devin: usage limit reached' }];
  return [{ t: 'text', delta: `${line}\n` }];
}
async function* withDone(events: AsyncIterable<AdapterEvent>): AsyncIterable<AdapterEvent> {
  let done = false;
  for await (const event of events) { if (event.t === 'done') done = true; yield event; }
  if (!done) yield { t: 'done', stopReason: 'end_turn' };
}
export class DevinCliAdapter implements AgentAdapter {
  private readonly cancels = new Map<RunId, () => Promise<void>>();
  manifest = {
    id: 'devin' as const, displayName: 'Devin CLI', binary: 'devin', versionRange: '3000.x (unverified)', transport: 'stdout-jsonl' as const,
    capabilities: { resume: false, cancel: true, steerMidTurn: false, nativeSubagents: false, vendorBudgetFlag: null, hardCapSupported: false, mcp: false, images: false, planMode: false, permissionModes: [] },
    auth: [{ kind: 'vendor-login' as const, command: ['devin', 'auth', 'login', '--force-manual-token-flow'] }],
    costReporting: 'none' as const,
    // unverified: documented login/model hosts were not live-probed in this offline implementation.
    egressHosts: ['api.devin.ai', 'auth.devin.ai']
  };
  async probe(ctx: MachineCtx) {
    const out = await ctx.exec(['devin', '--version'], { timeoutMs: 1000 });
    return { installed: out.code === 0, version: out.code === 0 ? out.stdout.trim().split(/\s+/).pop() ?? null : null, authed: 'unknown' as const };
  }
  start(input: StartInput): AsyncIterable<AdapterEvent> {
    if (/ultrafast/i.test(input.model ?? '')) return (async function* (): AsyncIterable<AdapterEvent> { yield { t: 'done', stopReason: 'error', error: 'devin: ultrafast models refused' }; })();
    const env: Record<string, string> = { ...input.env, XDG_DATA_HOME: DATA_HOME };
    delete env.DEVIN_REFUSAL_FALLBACK; delete env.DEVIN_MODEL;
    const run = runJsonl(input.transport, argvFor(input), { cwd: input.cwd, env }, parseDevinLine);
    this.cancels.set(input.runId, run.cancel);
    return withDone(run.events);
  }
  resume(input: ResumeInput): AsyncIterable<AdapterEvent> { return this.start(input); }
  async cancel(runId: RunId): Promise<void> { await this.cancels.get(runId)?.(); }
}
export const devinCliAdapter = new DevinCliAdapter();
