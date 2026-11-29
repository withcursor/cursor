import type { AdapterEvent, AgentAdapter, MachineCtx, ResumeInput, RunId, StartInput } from '@flotilla/core/types';
import { runJsonl } from '@flotilla/adapter-host';

type Json = Record<string, unknown>;
export type MediaKind = 'image' | 'audio' | 'video' | 'file';
export type MediaCapabilities = { images: boolean; audio: boolean; video: boolean };
const ext = (path: string) => path.split('?')[0]?.split('#')[0]?.split('.').pop()?.toLowerCase() ?? '';
export function attachmentKind(path: string): MediaKind {
  const e = ext(path);
  if (['png','jpg','jpeg','gif','webp','bmp','svg'].includes(e)) return 'image';
  if (['mp3','wav','m4a','aac','ogg','flac'].includes(e)) return 'audio';
  if (['mp4','mov','webm','mkv','avi','m4v'].includes(e)) return 'video';
  return 'file';
}
export function mediaCapabilities(manifest: AgentAdapter['manifest']): MediaCapabilities {
  const media = (manifest.capabilities as { media?: Partial<MediaCapabilities> }).media ?? {};
  return { images: manifest.capabilities.images || media.images === true, audio: media.audio === true, video: media.video === true };
}
export function assertAttachmentsAccepted(manifest: AgentAdapter['manifest'], attachments: string[]): void {
  const media = mediaCapabilities(manifest);
  for (const path of attachments) {
    const kind = attachmentKind(path);
    if ((kind === 'video' && !media.video) || (kind === 'audio' && !media.audio) || (kind === 'image' && !media.images)) throw new Error(`${manifest.id} does not accept ${kind} attachments`);
  }
}
export function argvFor(input: StartInput | ResumeInput): string[] {
  const argv = ['gemini', '--output-format', 'stream-json'];
  if (input.model) argv.push('--model', input.model);
  if ('adapterSessionId' in input) argv.push('--resume', input.adapterSessionId);
  for (const file of input.attachments) argv.push('--file', file);
  argv.push(input.prompt);
  return argv;
}
export function parseGeminiLine(line: string): AdapterEvent[] {
  let row: Json;
  try { row = JSON.parse(line) as Json } catch { return [] }
  const type = String(row.type ?? '');
  if (type === 'init' || type === 'session.started') return typeof row.session_id === 'string' || typeof row.sessionId === 'string' ? [{ t: 'session', adapterSessionId: String(row.session_id ?? row.sessionId) }] : [];
  if (type === 'message' || type === 'assistant') {
    const delta = String(row.delta ?? row.text ?? (row.message as Json | undefined)?.content ?? '');
    return delta ? [{ t: 'text', delta }] : [];
  }
  if (type === 'tool_use' || type === 'tool_call') return [{ t: 'tool_call', id: String(row.id ?? row.tool_id ?? ''), name: String(row.name ?? row.tool_name ?? ''), input: row.input ?? row.args ?? {} }];
  if (type === 'tool_result') return [{ t: 'tool_result', id: String(row.id ?? row.tool_id ?? ''), ok: row.is_error !== true, output: String(row.output ?? row.content ?? '') }];
  if (type === 'result' || type === 'turn.completed') {
    const usage = (row.usage ?? {}) as Json;
    const out: AdapterEvent[] = [];
    if (Object.keys(usage).length) out.push({ t: 'usage', inputTokens: Number(usage.input_tokens ?? usage.inputTokens ?? 0), outputTokens: Number(usage.output_tokens ?? usage.outputTokens ?? 0), cacheTokens: Number(usage.cached_tokens ?? usage.cacheTokens ?? 0), cumulative: true });
    out.push({ t: 'done', stopReason: row.error ? 'error' : 'end_turn', error: row.error ? String(row.error) : undefined });
    return out;
  }
  return [];
}
export function parseGeminiJsonl(text: string): AdapterEvent[] {
  const events = text.split('\n').filter(Boolean).flatMap(parseGeminiLine);
  if (!events.some((e) => e.t === 'done')) events.push({ t: 'done', stopReason: 'cancelled' });
  return events;
}
export class GeminiAdapter implements AgentAdapter {
  private readonly cancels = new Map<RunId, () => Promise<void>>();
  manifest = {
    id: 'gemini' as const,
    displayName: 'Gemini',
    binary: 'gemini',
    versionRange: 'unverified',
    transport: 'stdout-jsonl' as const,
    capabilities: {
      resume: true,
      cancel: true,
      steerMidTurn: false,
      nativeSubagents: false,
      vendorBudgetFlag: null,
      hardCapSupported: false,
      mcp: true,
      images: true,
      planMode: false,
      permissionModes: [],
      media: { audio: true, video: true }
    },
    auth: [{ kind: 'vendor-login' as const, command: ['gemini', 'auth', 'login'] }, { kind: 'api-key' as const, envVar: 'GEMINI_API_KEY' }],
    costReporting: 'tokens' as const,
    egressHosts: ['generativelanguage.googleapis.com']
  };
  async probe(ctx: MachineCtx) {
    const out = await ctx.exec(['gemini', '--version'], { timeoutMs: 1000 });
    return { installed: out.code === 0, version: out.code === 0 ? out.stdout.trim().split(/\s+/).pop() ?? null : null, authed: 'unknown' as const };
  }
  start(input: StartInput): AsyncIterable<AdapterEvent> {
    assertAttachmentsAccepted(this.manifest, input.attachments);
    const run = runJsonl(input.transport, argvFor(input), { cwd: input.cwd, env: input.env }, parseGeminiLine);
    this.cancels.set(input.runId, run.cancel);
    return run.events;
  }
  resume(input: ResumeInput): AsyncIterable<AdapterEvent> { return this.start(input) }
  async cancel(runId: RunId): Promise<void> { await this.cancels.get(runId)?.() }
}
export const geminiAdapter = new GeminiAdapter();
