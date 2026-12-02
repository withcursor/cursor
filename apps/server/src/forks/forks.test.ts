import { execFile, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fakeAdapter } from '@flotilla/adapter-fake';
import type { AdapterEvent, AgentAdapter, ProcessHandle, StartInput } from '@flotilla/core/types';
import { migrate } from '../db/migrate.js';
import { EventStore } from '../events/store.js';
import { ThreadRunner } from '../runner/runner.js';
import { ApiFailure, apiError } from '../api-platform/types.js';
import { createForksRoute } from '../routes/forks.route.js';
import { ForkStore, forkCwd } from './index.js';

const exec = promisify(execFile);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const workspace = mkdtempSync(join(tmpdir(), 'flt-fork-workspace-'));
const starts: Record<string, unknown>[] = [];
const inputs: (StartInput & { adapterSessionId?: string; resumed?: boolean })[] = [];
const boots: string[] = [];
const releases: string[] = [];
const copies: string[][] = [];
const mapPath = (x: string) => x.split('/workspace').join(workspace);
const lines = async function* (stream: NodeJS.ReadableStream): AsyncIterable<string> { let rest = ''; for await (const chunk of stream) { rest += String(chunk); const parts = rest.split('\n'); rest = parts.pop() ?? ''; for (const line of parts) yield line; } if (rest) yield rest; };
function localSpawn(argv: string[], opts: { cwd: string; env: Record<string, string> }): ProcessHandle {
  const mapped = argv.map((x) => x.split('/workspace').join(workspace));
  const child = spawn(argv[0], mapped.slice(1), { cwd: argv[0] === 'sh' || argv[0] === 'bash' ? '/' : mapPath(opts.cwd), env: { PATH: process.env.PATH!, ...opts.env }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  return { stdout: lines(child.stdout!), stderr: lines(child.stderr!), exit: new Promise((r) => child.once('exit', (code, signal) => r({ code, signal }))), signal: async (sig) => { if (child.pid) process.kill(-child.pid, sig); } };
}
const driver = {
  startThreadContainer: async (input: Record<string, unknown>) => { starts.push(input); return { containerId: `ctr-${input.threadId}` }; },
  transport: () => ({ spawn: localSpawn }), copyIn: async () => undefined, copyOut: async () => Buffer.from(''), stop: async () => undefined
};
const adapter: AgentAdapter = { manifest: fakeAdapter.manifest, probe: fakeAdapter.probe.bind(fakeAdapter), async cancel() {},
  start(input: StartInput) { inputs.push(input); return events(input); },
  resume(input: StartInput & { adapterSessionId: string }) { inputs.push({ ...input, resumed: true }); return events(input); }
} as AgentAdapter;
function events(input: StartInput): AsyncIterable<AdapterEvent> {
  return (async function* () {
    yield { t: 'session', adapterSessionId: `${input.threadId}-session` } as AdapterEvent;
    yield { t: 'text', delta: `answer for ${input.prompt.slice(0, 30)}` } as AdapterEvent;
    yield { t: 'done', stopReason: 'end_turn' } as AdapterEvent;
  })();
}
const engine = { adapter: 'forkfake', model: null, effort: null, connectionId: null };

let container = ''; let pool: pg.Pool; let runner: ThreadRunner; let store: ForkStore; let api: Hono; let uninstall = () => {};
const leases = new Map<string, string>();
const machines = {
  boot: async (threadId: string, _projectId: string | null, start: (memMb?: number, cpus?: number) => Promise<{ containerId: string }>, _driver: unknown, seed?: (containerId: string, fresh: boolean) => Promise<void>) => {
    boots.push(threadId);
    if (!leases.has(threadId)) { const machine = await start(); leases.set(threadId, machine.containerId); await seed?.(machine.containerId, true); }
    return { containerId: leases.get(threadId)!, fresh: false, woke: false };
  },
  release: async (threadId: string) => { releases.push(threadId); }
};
const call = async (method: string, path: string, body?: unknown, user = 'usr_f') => {
  const r = await api.request(`/api/v1${path}`, { method, headers: { 'content-type': 'application/json', 'x-user': user }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: await r.json() as any };
};
async function until<T>(fn: () => Promise<T>, ok: (v: T) => boolean): Promise<T> { let v = await fn(); for (let i = 0; i < 100 && !ok(v); i++) { await sleep(50); v = await fn(); } return v; }
async function settled(id: string): Promise<void> {
  await until(async () => !runner.running.has(id) && !['queued', 'working'].includes((await pool.query('SELECT status FROM threads WHERE id=$1', [id])).rows[0]?.status), Boolean);
}
async function parentThread(): Promise<string> {
  const t = await runner.createThread({ ownerId: 'usr_f', projectId: 'prj_f', title: 'Investigate checkout', prompt: 'parent task', engine: engine as never });
  await settled(t.id as string);
  return t.id as string;
}

beforeAll(async () => {
  container = (await exec('docker', ['run', '-d', '--rm', '-p', '127.0.0.1::5432', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:16'])).stdout.trim();
  const port = (await exec('docker', ['port', container, '5432/tcp'])).stdout.trim().split(':').pop(); const url = `postgres://postgres@127.0.0.1:${port}/postgres`;
  for (let i = 0; i < 40; i++) { try { const c = new pg.Client({ connectionString: url }); await c.connect(); await c.end(); break; } catch { await sleep(250); } }
  await migrate(url); const eventsStore = new EventStore(url); pool = eventsStore.pool;
  runner = new ThreadRunner({ store: eventsStore, driver: driver as never, adapters: new Map([['forkfake', adapter]]), machines: machines as never });
  store = new ForkStore({ runner, copyWorkspace: async (source, child) => { copies.push([source, child]); } });
  uninstall = store.install();
  await pool.query(`INSERT INTO users (id,email,role) VALUES ('usr_f','f@x','admin')`);
  await pool.query(`INSERT INTO projects (id,owner_id,name,repo,trust,budget) VALUES ('prj_f','usr_f','app','{"provider":"github","fullName":"/nonexistent/app","baseBranch":"main"}','untrusted','{}'),('prj_empty','usr_f','empty','null'::jsonb,'untrusted','{}')`);
  api = new Hono(); api.use('*', async (c, next) => { c.set('userId' as never, c.req.header('x-user') as never); await next(); });
  api.onError((err, c) => (err instanceof ApiFailure ? apiError(c, err.kind, err.message) : apiError(c, 'Internal', String(err)))); api.route('/api/v1', createForksRoute(() => store).app);
}, 30_000);
afterAll(async () => { uninstall(); await runner.drain(); await pool.end(); if (container) await exec('docker', ['rm', '-f', container]).catch(() => undefined); });

describe('forks and side chats', () => {
  it('CAPY-063: /side copies the conversation, session and uncommitted workspace onto the same machine and opens as a tab', async () => {
    const parent = await parentThread();
    mkdirSync(join(workspace, 'repo'), { recursive: true }); writeFileSync(join(workspace, 'repo', 'wip.txt'), 'uncommitted work\n');
    const beforeStarts = starts.length;
    const made = await runner.message(parent, '/side why did the checkout break?', 'queue', 'usr_f');
    const child = made.sideThreadId!;
    expect(child).toBeTruthy(); await settled(child);
    const view = (await call('GET', `/forks/${child}`)).json;
    expect(view).toMatchObject({ parentId: parent, kind: 'side', machine: 'same', copiedSession: true, workspaceCopied: true, openAs: 'tab' });
    expect(starts.length).toBe(beforeStarts);
    expect(starts[0]?.threadId).toBe(parent);
    const input = inputs.find((x) => x.threadId === child)!;
    expect(input.resumed).toBe(true); expect(input.adapterSessionId).toBe(`${parent}-session`);
    expect(input.cwd).toBe(forkCwd(child, true)); expect(input.prompt).toContain('why did the checkout break?');
    expect(readFileSync(join(workspace, '.flotilla-forks', child, 'repo', 'wip.txt'), 'utf8')).toBe('uncommitted work\n');
    const rows = (await pool.query(`SELECT kind,payload FROM events WHERE thread_id=$1 ORDER BY seq`, [child])).rows;
    expect(rows.some((r) => r.kind === 'user.message' && r.payload.text === 'parent task')).toBe(true);
    expect(rows.some((r) => r.kind === 'agent.delta' && String(r.payload.text).includes('answer for parent task'))).toBe(true);
    expect(rows.at(-1)?.kind).toBe('run.ended');
    expect(releases).toContain(parent);

    const emptyParent = await runner.createThread({ ownerId: 'usr_f', projectId: 'prj_empty', title: 'Empty project', prompt: 'empty parent', engine: engine as never });
    await settled(emptyParent.id as string);
    const emptySide = (await runner.message(emptyParent.id as string, '/side empty question', 'queue', 'usr_f')).sideThreadId!;
    await settled(emptySide);
    expect(inputs.find((x) => x.threadId === emptySide)?.cwd).toBe(forkCwd(emptySide, false));
  }, 20_000);

  it('CAPY-064: /fork makes an idle full copy on a fresh machine and /fork-summary starts from a summary prompt', async () => {
    const parent = await parentThread();
    const full = (await runner.message(parent, '/fork', 'queue', 'usr_f')).sideThreadId!;
    await sleep(250);
    const frow = (await pool.query('SELECT t.title,t.status,f.machine FROM threads t JOIN thread_forks f ON f.child_id=t.id WHERE t.id=$1', [full])).rows[0];
    expect(frow).toMatchObject({ title: 'Fork of Investigate checkout', status: 'idle', machine: 'fresh' });
    expect(copies).toContainEqual([parent, full]);
    expect((await pool.query('SELECT count(*)::int n FROM runs WHERE thread_id=$1', [full])).rows[0].n).toBeGreaterThan(0);
    expect((await pool.query(`SELECT count(*)::int n FROM events WHERE thread_id=$1 AND kind='user.message' AND payload->>'text'='parent task'`, [full])).rows[0].n).toBe(1);
    const summary = (await runner.message(parent, '/fork-summary', 'queue', 'usr_f')).sideThreadId!;
    await settled(summary);
    expect(copies).toContainEqual([parent, summary]);
    const users = (await pool.query(`SELECT payload->>'text' text FROM events WHERE thread_id=$1 AND kind='user.message' ORDER BY seq`, [summary])).rows.map((r) => r.text);
    expect(users).toHaveLength(1); expect(users[0]).toContain('Summary of the source thread'); expect(users[0]).toContain('User asked: parent task');
    expect((await pool.query('SELECT source_session_id FROM thread_forks WHERE child_id=$1', [summary])).rows[0].source_session_id).toBeNull();
    expect((await pool.query('SELECT title FROM threads WHERE id=$1', [summary])).rows[0].title).toBe('Fork of Investigate checkout');
  }, 20_000);

  it('CAPY-065: a selected passage can start either a fork or a side chat whose first prompt quotes it', async () => {
    const parent = await parentThread();
    const secret = 'ghp_abcdefghijklmnopqrstuvwxyz123456'; const passage = `select this exact passage ${secret}`;
    const fork = await call('POST', `/threads/${parent}/forks`, { kind: 'fork', passage });
    expect(fork.status).toBe(201); await settled(fork.json.id);
    const side = await call('POST', `/threads/${parent}/forks`, { kind: 'side', passage });
    expect(side.status).toBe(201); await settled(side.json.id);
    for (const id of [fork.json.id, side.json.id]) {
      const firstPrompt = inputs.find((x) => x.threadId === id)?.prompt;
      expect(firstPrompt).toContain(`> select this exact passage ${secret}`);
      const stored=(await pool.query(`SELECT payload->>'text' text FROM events WHERE thread_id=$1 AND kind='user.message' ORDER BY seq`, [id])).rows.at(-1).text;
      expect(stored).toContain('> select this exact passage'); expect(stored).not.toContain(secret);
      expect((await call('GET', `/forks/${id}`)).json.passage).not.toContain(secret);
    }
    expect((await call('POST', `/threads/${parent}/forks`, { kind: 'fork', passage }, 'usr_o')).status).toBe(404);
  }, 20_000);
});
