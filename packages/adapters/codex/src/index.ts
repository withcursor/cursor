import type { AdapterEvent, AgentAdapter, MachineCtx, ResumeInput, RunId, StartInput } from '@flotilla/core/types';
import { runJsonl } from '@flotilla/adapter-host';

type Json = Record<string, unknown>;
export function argvFor(input: StartInput | ResumeInput): string[] {
  const model = [...(input.model ? ['--model', input.model] : []), ...(input.contextWindow ? ['-c', `model_context_window=${input.contextWindow}`] : [])];
  if ('adapterSessionId' in input) return ['codex', 'exec', 'resume', input.adapterSessionId, '--json', '--dangerously-bypass-approvals-and-sandbox', ...model, input.prompt];
  return ['codex', 'exec', '--json', '--dangerously-bypass-approvals-and-sandbox', ...model, input.prompt];
}
const jsonText = (value: unknown): string => typeof value === 'string' ? value : JSON.stringify(value ?? '');
const mcpOutput = (item: Json): string => {
  const error = item.error as Json | undefined;
  if (error?.message) return String(error.message);
  const result = item.result as Json | undefined;
  if (!result) return '';
  if (result.structured_content != null) return JSON.stringify(result.structured_content);
  const content = Array.isArray(result.content) ? result.content as Json[] : [];
  return content.map((part) => typeof part.text === 'string' ? part.text : jsonText(part)).filter(Boolean).join('\n');
};
const fileChangeOutput = (item: Json): string => {
  const changes = Array.isArray(item.changes) ? item.changes as Json[] : [];
  return changes.map((change) => `${String(change.kind ?? 'change')} ${String(change.path ?? '')}`.trim()).join('\n') || String(item.status ?? '');
};
export function parseCodexLine(line: string): AdapterEvent[] {
  let row: Json;
  try { row = JSON.parse(line) as Json; } catch { return []; }
  const type = String(row.type ?? row.event ?? '');
  if ((type === 'session.started' || type === 'thread.started') && typeof (row.session_id ?? row.thread_id) === 'string') return [{ t: 'session', adapterSessionId: String(row.session_id ?? row.thread_id) }];
  if (type === 'error') return [{ t: 'done', stopReason: 'error', error: String(row.message ?? 'codex error') }];
  if (type === 'turn.failed') {
    const error = row.error as Json | undefined;
    return [{ t: 'done', stopReason: 'error', error: String(error?.message ?? row.message ?? 'codex turn failed') }];
  }
  if (type === 'item.started' || type === 'item.updated' || type === 'item.completed' || type === 'response_item') {
    const item = (row.item ?? row) as Json;
    const itemType = String(item.type ?? '');
    const status = String(item.status ?? '');
    if (itemType === 'message' || itemType === 'agent_message') return typeof item.text === 'string' ? [{ t: 'text', delta: item.text }] : [];
    if (itemType === 'reasoning' || itemType === 'todo_list' || itemType === 'web_search') return [];
    if (itemType === 'function_call' || itemType === 'tool_call') return [{ t: 'tool_call', id: String(item.id ?? item.call_id ?? ''), name: String(item.name ?? ''), input: item.arguments ?? item.input }];
    if (itemType === 'function_call_output' || itemType === 'tool_result') return [{ t: 'tool_result', id: String(item.call_id ?? item.id ?? ''), ok: item.is_error !== true, output: String(item.output ?? item.content ?? '') }];
    if (itemType === 'command_execution') {
      const id = String(item.id ?? '');
      if (typeof item.command === 'string' && status === 'in_progress') return [{ t: 'tool_call', id, name: 'shell', input: { command: item.command } }];
      if (status === 'completed' || status === 'failed' || status === 'declined' || 'aggregated_output' in item || 'output' in item || typeof item.exit_code === 'number') {
        return [{ t: 'tool_result', id, ok: status === 'completed' && Number(item.exit_code ?? 0) === 0, output: String(item.aggregated_output ?? item.output ?? '') }];
      }
      return [];
    }
    if (itemType === 'file_change') {
      const changes = Array.isArray(item.changes) ? item.changes : [];
      const call = { t: 'tool_call' as const, id: String(item.id ?? ''), name: 'file_change', input: { changes } };
      if (status === 'in_progress' || type === 'item.started') return [call];
      return [call, { t: 'tool_result', id: String(item.id ?? ''), ok: status !== 'failed', output: fileChangeOutput(item) }];
    }
    if (itemType === 'mcp_tool_call') {
      const id = String(item.id ?? '');
      const name = `mcp__${String(item.server ?? '')}__${String(item.tool ?? '')}`;
      if (status === 'in_progress' || type === 'item.started') return [{ t: 'tool_call', id, name, input: item.arguments ?? {} }];
      if (status === 'completed' || status === 'failed' || type === 'item.completed') return [{ t: 'tool_result', id, ok: status === 'completed' && !item.error, output: mcpOutput(item) }];
    }
  }
  if (type === 'turn.completed' || type === 'result') {
    const usage = (row.usage ?? {}) as Json;
    const out: AdapterEvent[] = [];
    if (Object.keys(usage).length) out.push({ t: 'usage', inputTokens: Math.max(0, Number(usage.input_tokens ?? usage.inputTokens ?? 0) - Number(usage.cached_input_tokens ?? usage.cached_tokens ?? usage.cacheTokens ?? 0)), outputTokens: Number(usage.output_tokens ?? usage.outputTokens ?? 0), cacheTokens: Number(usage.cached_input_tokens ?? usage.cached_tokens ?? usage.cacheTokens ?? 0), cumulative: true });
    out.push({ t: 'done', stopReason: row.is_error === true || row.error ? 'error' : 'end_turn', error: row.error ? String(row.error) : undefined });
    return out;
  }
  return [];
}
export function parseCodexJsonl(text: string): AdapterEvent[] {
  const events = text.split('\n').filter(Boolean).flatMap(parseCodexLine);
  if (!events.some((e) => e.t === 'done')) events.push({ t: 'done', stopReason: 'cancelled' });
  return events;
}
export class CodexAdapter implements AgentAdapter {
  private readonly cancels = new Map<RunId, () => Promise<void>>();
  manifest = {
    id: 'codex' as const, displayName: 'Codex', binary: 'codex', versionRange: 'unverified', transport: 'stdout-jsonl' as const,
    capabilities: { resume: true, cancel: true, steerMidTurn: false, nativeSubagents: false, vendorBudgetFlag: null, hardCapSupported: false, mcp: false, images: false, planMode: false, permissionModes: [] },
    auth: [{ kind: 'vendor-login' as const, command: ['codex', 'login'] }, { kind: 'api-key' as const, envVar: 'CODEX_API_KEY', baseUrlEnvVar: 'OPENAI_BASE_URL' }],
    costReporting: 'tokens' as const, egressHosts: ['api.openai.com']
  };
  async probe(ctx: MachineCtx) {
    const out = await ctx.exec(['codex', '--version'], { timeoutMs: 1000 });
    return { installed: out.code === 0, version: out.code === 0 ? out.stdout.trim().split(/\s+/).pop() ?? null : null, authed: 'unknown' as const };
  }
  start(input: StartInput): AsyncIterable<AdapterEvent> {
    const run = runJsonl(input.transport, argvFor(input), { cwd: input.cwd, env: input.env }, (line) => parseCodexLine(line));
    this.cancels.set(input.runId, run.cancel);
    return run.events;
  }
  resume(input: ResumeInput): AsyncIterable<AdapterEvent> { return this.start(input); }
  async cancel(runId: RunId): Promise<void> { await this.cancels.get(runId)?.(); }
}
export const codexAdapter = new CodexAdapter();
