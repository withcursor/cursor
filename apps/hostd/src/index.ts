import { createServer, type Server, type Socket } from 'node:net';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export type ComputeBackendName = 'fake' | 'docker-isolated' | 'lima';
export type Capacity = { cpus: number; memoryMb: number; diskGb: number };
export type ComputeSpec = { id: string; backend: ComputeBackendName; cpus: number; memoryMb: number; diskGb: number; image?: string; dataPath?: string };
export type ComputeState = { id: string; backend: ComputeBackendName; state: 'absent' | 'created' | 'running' | 'stopped'; transport?: string; cdpEndpoint?: string };
export type ComputeVerb = 'capacity' | 'create' | 'start' | 'stop' | 'snapshot' | 'restore' | 'recreate' | 'destroy' | 'transport' | 'cdpEndpoint';
export const computeVerbs = ['capacity','create','start','stop','snapshot','restore','recreate','destroy','transport','cdpEndpoint'] as const;
export type ComputeDriver = {
  capacity(): Promise<Capacity>;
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
export type HostdRequest = { token?: string; verb?: string; args?: Record<string, unknown> };
export type HostdResponse = { ok: boolean; result?: unknown; error?: string };

export function assertConfined(path: string, root: string): string {
  const r = resolve(root); const p = resolve(path);
  if (p !== r && !p.startsWith(`${r}${sep}`)) throw new Error('path outside hostd data dir refused');
  if (path.includes('\0')) throw new Error('invalid path');
  return p;
}
export function validateSpec(input: Record<string, unknown>, dataDir: string): ComputeSpec {
  if (typeof input.args === 'string' || typeof input.command === 'string') throw new Error('shell strings refused');
  const spec = input as never as ComputeSpec;
  if (!/^[a-z0-9][a-z0-9-]{1,60}$/.test(String(spec.id))) throw new Error('invalid computer id');
  if (!['fake','docker-isolated','lima'].includes(spec.backend)) throw new Error('unknown backend');
  for (const k of ['cpus','memoryMb','diskGb'] as const) if (!Number.isFinite(spec[k]) || spec[k] <= 0) throw new Error(`invalid ${k}`);
  if (spec.dataPath) assertConfined(spec.dataPath, dataDir);
  return spec;
}

export class FakeComputeBackend implements ComputeDriver {
  readonly states = new Map<string, ComputeState & { spec?: ComputeSpec; snapshotText?: string }>();
  constructor(private root = '/data/flotilla-computers') {}
  async capacity(): Promise<Capacity> { return { cpus: 8, memoryMb: 16384, diskGb: 256 }; }
  private state(id: string) { const x = this.states.get(id); if (!x) throw new Error('computer not found'); return x; }
  async create(spec: ComputeSpec): Promise<ComputeState> { if (spec.dataPath) assertConfined(spec.dataPath, this.root); const x = { id: spec.id, backend: spec.backend, state: 'created' as const, spec }; this.states.set(spec.id, x); return x; }
  async start(id: string) { const x = this.state(id); x.state = 'running'; x.transport = `fake-exec://${id}`; x.cdpEndpoint = `fake-cdp://${id}`; return x; }
  async stop(id: string) { const x = this.state(id); x.state = 'stopped'; return x; }
  async snapshot(id: string) { const x = this.state(id); x.snapshotText = `snap-${id}`; return { snapshot: x.snapshotText }; }
  async restore(id: string, snapshot: string) { const x = this.state(id); if (!snapshot) throw new Error('snapshot required'); x.snapshotText = snapshot; x.state = 'stopped'; return x; }
  async recreate(id: string) { const x = this.state(id); x.state = 'created'; return x; }
  async destroy(id: string) { if (!this.states.delete(id)) throw new Error('computer not found'); return { destroyed: true }; }
  async transport(id: string) { return { transport: this.state(id).transport ?? `fake-exec://${id}` }; }
  async cdpEndpoint(id: string) { return { endpoint: this.state(id).cdpEndpoint ?? `fake-cdp://${id}` }; }
}

export async function callDriver(driver: ComputeDriver, req: HostdRequest, dataDir: string): Promise<HostdResponse> {
  try {
    if (!(computeVerbs as readonly string[]).includes(String(req.verb))) throw new Error('unknown verb');
    const args = req.args ?? {};
    if (JSON.stringify(args).includes('$(`') || Object.values(args).some((x) => typeof x === 'string' && x.includes(';'))) throw new Error('shell strings refused');
    switch (req.verb as ComputeVerb) {
      case 'capacity': return { ok: true, result: await driver.capacity() };
      case 'create': return { ok: true, result: await driver.create(validateSpec(args, dataDir)) };
      case 'start': return { ok: true, result: await driver.start(String(args.id ?? '')) };
      case 'stop': return { ok: true, result: await driver.stop(String(args.id ?? '')) };
      case 'snapshot': return { ok: true, result: await driver.snapshot(String(args.id ?? '')) };
      case 'restore': return { ok: true, result: await driver.restore(String(args.id ?? ''), String(args.snapshot ?? '')) };
      case 'recreate': return { ok: true, result: await driver.recreate(String(args.id ?? '')) };
      case 'destroy': return { ok: true, result: await driver.destroy(String(args.id ?? ''), { keepDisk: args.keepDisk !== false }) };
      case 'transport': return { ok: true, result: await driver.transport(String(args.id ?? '')) };
      case 'cdpEndpoint': return { ok: true, result: await driver.cdpEndpoint(String(args.id ?? '')) };
    }
  } catch (err) { return { ok: false, error: err instanceof Error ? err.message : 'error' }; }
}

function tokenMatches(expected: string, got: string): boolean {
  const a = createHash('sha256').update(expected).digest(); const b = createHash('sha256').update(got).digest();
  return timingSafeEqual(a, b);
}
export function defaultSocketPath(): string { return process.env.FLOTILLA_HOSTD_SOCKET ?? '/run/flotilla/hostd.sock'; }
export async function createHostdServer(opts: { socketPath?: string; tokenFile: string; dataDir?: string; driver?: ComputeDriver }): Promise<Server> {
  const expected = (await readFile(opts.tokenFile, 'utf8')).trim();
  if (!expected) throw new Error('empty hostd token');
  const driver = opts.driver ?? new FakeComputeBackend(opts.dataDir ?? '/data/flotilla-computers');
  const dataDir = opts.dataDir ?? '/data/flotilla-computers';
  const server = createServer((socket: Socket) => {
    let raw = '';
    let queue = Promise.resolve();
    socket.on('data', (buf) => {
      raw += buf.toString();
      if (raw.length > 65536) { socket.destroy(); return; }
      const lines = raw.split('\n'); raw = lines.pop() ?? '';
      for (const line of lines) queue = queue.then(async () => {
        let out: HostdResponse;
        try {
          const req = JSON.parse(line) as HostdRequest;
          if (!req.token || !tokenMatches(expected, req.token)) out = { ok: false, error: 'unauthorized' };
          else out = await callDriver(driver, req, dataDir);
        } catch { out = { ok: false, error: 'invalid json-rpc message' }; }
        socket.write(`${JSON.stringify(out)}\n`);
      });
    });
  });
  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(opts.socketPath ?? defaultSocketPath(), () => resolveListen());
  });
  return server;
}
export function newHostdToken(): string { return randomBytes(32).toString('base64url'); }
