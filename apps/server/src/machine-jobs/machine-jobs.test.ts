import { execFile, spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { fakeAdapter } from '@flotilla/adapter-fake';
import type { AgentAdapter, ProcessHandle, ProcessTransport } from '@flotilla/core/types';
import { migrate } from '../db/migrate.js';
import { EventStore } from '../events/store.js';
import { ThreadRunner, onAfterRun, onBeforeRun } from '../runner/runner.js';
import { MachineCore, MACHINE_SIZES, machineCapFromEnv } from '../machines/machine-core.js';
import { AutomationStore } from '../automations-core/index.js';
import { DriveStore } from '../drive-core/store.js';
import { tar, untar } from '../drive-core/types.js';
import { WakeRouter } from '../wakes/router.js';
import { environmentStore } from '../environments/store.js';
import { MachineJobsStore, machineJobExecutor, machineJobUsdPerSec } from './index.js';

const exec = promisify(execFile);
function lines(stream: NodeJS.ReadableStream): AsyncIterable<string> { return (async function* () { let rest = ''; for await (const c of stream) { rest += c.toString(); const p = rest.split('\n'); rest = p.pop()!; for (const x of p) yield x; } if (rest) yield rest; })(); }
const local: ProcessTransport = { spawn(argv, opts) { const child = spawn(argv[0], argv.slice(1), { cwd: process.cwd(), env: { ...process.env, ...opts.env }, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }); return { stdout: lines(child.stdout!), stderr: lines(child.stderr!), exit: new Promise((r) => child.once('exit', (code, signal) => r({ code, signal }))), signal: async (sig) => { try { if (child.pid) process.kill(-child.pid, sig); } catch { /* exited */ } } } satisfies ProcessHandle; } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let fail = false;
const controlled: AgentAdapter = Object.assign(Object.create(fakeAdapter), { start: (input: Parameters<AgentAdapter['start']>[0]) => fail ? (async function* () { yield { t: 'text', delta: 'partial output' }; yield { t: 'done', stopReason: 'error', error: 'fixture boom' }; })() : fakeAdapter.start(input) });

let container = ''; let pool: pg.Pool; let runner: ThreadRunner; let core: MachineCore; let router: WakeRouter; let automations: AutomationStore; let drive: DriveStore; let jobs: MachineJobsStore; let dir = ''; let url = '';
const starts: Record<string, unknown>[] = []; const copied: Buffer[] = []; const copyOutPaths: string[] = []; let machineOut: Buffer = Buffer.alloc(0);
let n = 0;
const driver = {
  async startThreadContainer(input: Record<string, unknown>) { starts.push(input); return { containerId: `c${++n}` }; },
  transport: () => local,
  async copyIn(_id: string, _dir: string, t: Buffer) { copied.push(Buffer.from(t)); },
  async copyOut(_id: string, path: string) { copyOutPaths.push(path); return machineOut; },
  async stop() { return undefined; }, async remove() { return undefined; }
};
const offs: (() => void)[] = [];
async function waitFor(sql: string, args: unknown[], n = 1) { for (let i = 0; i < 100; i++) { const r = await pool.query(sql, args); if (r.rows.length >= n) return r.rows; await sleep(75); } return (await pool.query(sql, args)).rows; }
async function automationFinished(id: string) { return (await waitFor(`SELECT * FROM automation_runs WHERE automation_id=$1 AND status IN ('completed','failed','cancelled') ORDER BY created_at DESC`, [id]))[0]; }

beforeAll(async () => {
  container = (await exec('docker', ['run', '-d', '--rm', '-p', '127.0.0.1::5432', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:16'])).stdout.trim();
  const port = (await exec('docker', ['port', container, '5432/tcp'])).stdout.trim().split(':').pop(); url = `postgres://postgres@127.0.0.1:${port}/postgres`;
  for (let i = 0; i < 40; i++) { try { const c = new pg.Client({ connectionString: url }); await c.connect(); await c.end(); break; } catch { await sleep(250); } }
  await migrate(url); const store = new EventStore(url); pool = store.pool;
  core = new MachineCore(url, { cap: { ...machineCapFromEnv({}), ramMb: 32768, windDownMs: 1, keepAwakeMs: 10_000 }, secondMs: 1 });
  runner = new ThreadRunner({ store, driver: driver as never, adapters: new Map([['fake', controlled]]), machines: core });
  core.attach({ driver: driver as never, emit: async () => undefined });
  jobs = new MachineJobsStore(url);
  automations = new AutomationStore(url, { startRun: async ({ threadId, prompt }) => (await runner.message(threadId, prompt, 'queue')).item?.id });
  router = new WakeRouter({ runner, executor: machineJobExecutor({ runner: runner as never, machines: core }), usdPerSec: (threadId) => machineJobUsdPerSec(core, threadId) });
  core.attach({ heldAwake: (threadId) => router.keepAwake(threadId) });
  dir = await mkdtemp(join(tmpdir(), 'flotilla-u13-drive-')); drive = new DriveStore(url, dir);
  offs.push(onBeforeRun((ctx) => drive.mount(ctx)));
  offs.push(onAfterRun(async (ctx) => { await drive.writeBack(ctx); }));
  offs.push(onAfterRun(async ({ thread, runId, state }) => { await jobs.automationRunFinished({ threadId: String(thread.id), runId, state }).catch(() => undefined); }));
  await pool.query(`INSERT INTO users (id,email,role) VALUES ('usr_u13','u13@x','admin'),('usr_other','other@x','member')`);
  await pool.query(`INSERT INTO projects (id,owner_id,name,repo,trust,budget,machine_size) VALUES ('prj_u13','usr_u13','u13',NULL,'untrusted','{}','small')`);
}, 60_000);
afterAll(async () => { while (offs.length) offs.pop()!(); await runner?.drain(); await pool?.end(); await core?.pool.end(); await jobs?.pool.end(); await drive?.pool.end(); await environmentStore(url).pool.end(); await (automations as any)?.pool?.end(); if (dir) await rm(dir, { recursive: true, force: true }); if (container) await exec('docker', ['rm', '-f', container]).catch(() => undefined); });

it('CAPY-046: machine executor runs the job on the pool machine and keepAwake blocks idle sleep until exit', async () => {
  const thread = await runner.createThread({ ownerId: 'usr_u13', title: 'job machine', prompt: 'hello', projectId: 'prj_u13' });
  await waitFor(`SELECT 1 FROM runs WHERE thread_id=$1 AND state='completed'`, [thread.id]);
  const quick = await router.startJob(String(thread.id), { kind: 'command', argv: ['sh', '-c', 'printf job-ok'] });
  await router.jobs.get(quick.id);
  expect((await pool.query(`SELECT payload->>'reason' reason FROM wake_watches WHERE id=$1`, [quick.id])).rows[0].reason).toBe('exit');
  expect((await pool.query(`SELECT 1 FROM events WHERE thread_id=$1 AND kind='user.message' AND payload->>'text' LIKE '%job-ok%'`, [thread.id])).rows.length).toBe(1);
  await waitFor(`SELECT 1 FROM runs WHERE thread_id=$1 AND state IN ('completed','failed','cancelled') AND NOT EXISTS (SELECT 1 FROM runs r WHERE r.thread_id=$1 AND r.state IN ('running','starting'))`, [thread.id]);
  await router.putSettings('user', 'usr_u13', { responses: { job: 'ignore' } });

  const long = await router.startJob(String(thread.id), { kind: 'command', argv: ['sh', '-c', 'sleep 0.5; printf done'] });
  expect(await router.keepAwake(String(thread.id))).toBe(true);
  await pool.query(`UPDATE machine_leases SET idle_since=$2 WHERE thread_id=$1`, [thread.id, new Date(Date.now() - 3_600_000)]);
  await core.tick();
  expect((await core.state(String(thread.id))).state).toBe('awake');
  await router.jobs.get(long.id);
  expect(await router.keepAwake(String(thread.id))).toBe(false);
  await waitFor(`SELECT 1 FROM runs WHERE thread_id=$1 AND state IN ('completed','failed','cancelled') AND NOT EXISTS (SELECT 1 FROM runs r WHERE r.thread_id=$1 AND r.state IN ('running','starting'))`, [thread.id]);
  await pool.query(`UPDATE machine_leases SET idle_since=$2 WHERE thread_id=$1`, [thread.id, new Date(Date.now() - 3_600_000)]);
  await core.tick();
  expect((await core.state(String(thread.id))).state).toBe('sleeping');
  const capped = await router.startJob(String(thread.id), { kind: 'command', argv: ['sh', '-c', 'sleep 5'], maxUsd: 0.000000001 });
  await router.jobs.get(capped.id);
  expect((await pool.query(`SELECT payload->>'reason' reason FROM wake_watches WHERE id=$1`, [capped.id])).rows[0].reason).toBe('cap');
  await expect(router.startJob(String(thread.id), { kind: 'command', argv: ['true'], timeoutSec: 6 * 3600 + 1 })).rejects.toThrow(/21600/);
}, 30_000);

it('CAPY-171/172: automation drive state persists between runs and machine_size sizes the machine; invalid size is rejected', async () => {
  await expect(automations.create('usr_u13', 'prj_u13', { name: 'bad', prompt: 'x', triggers: [{ type: 'manual' }], machineSize: 'xlarge' })).rejects.toThrow(/machineSize/);
  const a = await automations.create('usr_u13', 'prj_u13', { name: 'stateful', prompt: 'use state', triggers: [{ type: 'manual' }], threadMode: 'standing', machineSize: 'medium', driveScope: { drive: 'automation', path: '/state' } });
  starts.length = 0;
  machineOut = tar([{ name: `drive/automation/${a.id}/state/value.txt`, data: Buffer.from('written-in-run-1') }]);
  const first = await automations.trigger('usr_u13', a.id, {});
  await automationFinished(a.id);
  expect(first.threadId).toBeTruthy();
  expect(starts[0]).toMatchObject({ memMb: MACHINE_SIZES.medium.memMb, cpus: MACHINE_SIZES.medium.cpus });
  await waitFor(`SELECT 1 FROM drive_items WHERE scope_kind='automation' AND scope_id=$1 AND path='state/value.txt'`, [a.id]);
  copied.length = 0;
  await automations.trigger('usr_u13', a.id, {});
  await waitFor(`SELECT 1 FROM automation_runs WHERE automation_id=$1 AND status='completed'`, [a.id], 2);
  const names = copied.flatMap((buf) => untar(buf).map((e) => [e.name, e.data.toString('utf8')] as const));
  expect(names).toContainEqual([`flotilla/drive/automation/${a.id}/state/value.txt`, 'written-in-run-1']);
  const other = await automations.create('usr_u13', 'prj_u13', { name: 'other', prompt: 'other state', triggers: [{ type: 'manual' }], threadMode: 'existing', existingThreadId: first.threadId, machineSize: 'small', driveScope: { drive: 'automation', path: '/state' } });
  machineOut = tar([{ name: 'drive/automation/state/value.txt', data: Buffer.from('residue-from-previous-automation') }]);
  await automations.trigger('usr_u13', other.id, {});
  await automationFinished(other.id);
  expect((await pool.query(`SELECT 1 FROM drive_items WHERE scope_kind='automation' AND scope_id=$1 AND path='state/value.txt'`, [other.id])).rows.length).toBe(0);
  expect(copyOutPaths).toContain(`/run/flotilla/drive/automation/${other.id}`);
  expect(copyOutPaths).not.toContain('/run/flotilla/drive');
  machineOut = Buffer.alloc(0);
  const [automationThread] = (await pool.query('SELECT * FROM threads WHERE id=$1', [first.threadId])).rows;
  expect((await drive.view({ ...automationThread, owner_id: 'usr_other' })).mounts.some((m) => m.scope.kind === 'automation')).toBe(false);
}, 30_000);

it('CAPY-175: a failed automation run keeps its thread and records final output and error', async () => {
  fail = true;
  const a = await automations.create('usr_u13', 'prj_u13', { name: 'fails', prompt: 'fail', triggers: [{ type: 'manual' }], machineSize: 'small' });
  const triggered = await automations.trigger('usr_u13', a.id, {});
  const done = await automationFinished(a.id);
  fail = false;
  expect(done.status).toBe('failed');
  expect(done.thread_id).toBe(triggered.threadId);
  expect(done.output.finalOutput).toContain('partial output');
  expect(done.output.error).toContain('fixture boom');
  const [thread] = (await pool.query('SELECT id,status FROM threads WHERE id=$1', [triggered.threadId])).rows;
  expect(thread).toMatchObject({ id: triggered.threadId, status: 'failed' });
}, 30_000);
