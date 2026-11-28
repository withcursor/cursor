import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg';
import { Hono } from 'hono';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { migrate } from '../db/migrate.js';
import { ApiFailure, apiError } from '../api-platform/types.js';
import { EventStore } from '../events/store.js';
import { CaptainScheduler } from '../captain/scheduler/index.js';
import { promoteCaptain } from '../captain-create-crew/index.js';
import { AutomationStore } from '../automations-core/index.js';
import { CaptainLifecycleStore } from './index.js';
import { createCaptainLifecycleRoute } from '../routes/captain-lifecycle.route.js';

const exec = promisify(execFile);
let container = ''; let pool: pg.Pool; let databaseUrl = ''; let app: Hono; let store: CaptainLifecycleStore; let events: EventStore;
const created: string[] = []; const messages: string[] = []; const stopped: string[] = []; const slept: string[] = [];
const runner = {
  async createThread(input: Record<string, unknown>) {
    const threadId = `thr_new${created.length + 1}`; created.push(JSON.stringify(input));
    await insertThread(threadId, { ownerId: input.ownerId, projectId: input.projectId, title: input.title, engine: input.engine ?? { adapter: 'fake' }, budget: input.maxUsd == null ? {} : { maxUsd: input.maxUsd } });
    return { id: threadId };
  },
  async message(threadId: string, text: string) { messages.push(`${threadId}:${text}`); },
  async stop(threadId: string) { stopped.push(threadId); }
};
async function insertThread(threadId: string, over: Record<string, unknown> = {}): Promise<void> {
  await pool.query(`INSERT INTO threads (id,code,project_id,role,parent_id,crew_of,owner_id,title,status,engine,budget,spent) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`, [threadId, `LIF-${threadId}`, over.projectId ?? 'prj_l', over.role ?? 'thread', over.parentId ?? null, over.crewOf ?? null, over.ownerId ?? 'usr_l', over.title ?? threadId, over.status ?? 'idle', JSON.stringify(over.engine ?? { adapter: 'fake', model: 'm' }), JSON.stringify(over.budget ?? {}), JSON.stringify(over.spent ?? {})]);
}
async function insertCaptain(threadId: string, over: Record<string, unknown> = {}): Promise<void> {
  await insertThread(threadId, { ...over, role: 'captain' });
  await pool.query(`INSERT INTO captains (thread_id,purpose,crew_runs_on,max_concurrent_crew,digest_md,wake_policy) VALUES ($1,'purpose','pool',5,'','{}')`, [threadId]);
  await pool.query('INSERT INTO captain_scheduler_state (captain_id) VALUES ($1) ON CONFLICT DO NOTHING', [threadId]);
}
const call = async (method: string, path: string, body?: unknown) => {
  const r = await app.request(`http://local/api/v1/captain-lifecycle${path}`, { method, headers: { 'content-type': 'application/json', 'x-user': 'usr_l' }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => null) as any };
};

beforeAll(async () => {
  container = (await exec('docker', ['run', '-d', '--rm', '-p', '127.0.0.1::5432', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', 'postgres:16'])).stdout.trim();
  const port = (await exec('docker', ['port', container, '5432/tcp'])).stdout.trim().split(':').pop();
  databaseUrl = `postgres://postgres@127.0.0.1:${port}/postgres`;
  for (let i = 0; i < 40; i++) { try { const c = new pg.Client({ connectionString: databaseUrl }); await c.connect(); await c.end(); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
  await migrate(databaseUrl); pool = new pg.Pool({ connectionString: databaseUrl });
  await pool.query(`INSERT INTO users (id,email,role) VALUES ('usr_l','l@x','member')`);
  await pool.query(`INSERT INTO projects (id,owner_id,name,repo,trust,budget) VALUES ('prj_l','usr_l','life','{}','untrusted','{}')`);
  events = new EventStore(databaseUrl, pool);
  const detector = async ({ text }: { text: string }) => text.includes('fix') ? { title: 'Passing change', prompt: `Work item: ${text}` } : null;
  store = new CaptainLifecycleStore(pool, { runner: runner as never, machines: { sleepNow: async (threadId) => { slept.push(threadId); } }, detector, events });
  app = new Hono(); app.use('*', async (c, next) => { c.set('userId' as never, c.req.header('x-user') as never); await next(); }); app.onError((err, c) => err instanceof ApiFailure ? apiError(c, err.kind, err.message) : apiError(c, 'Internal', String(err)));
  app.route('/api/v1/captain-lifecycle', createCaptainLifecycleRoute(pool, { runner: runner as never, machines: { sleepNow: async (threadId) => { slept.push(threadId); } }, detector, events }).app);
}, 30_000);
afterAll(async () => { await pool?.end(); if (container) await exec('docker', ['rm', '-f', container]).catch(() => undefined); });

it('CAPY-069: folder entities promote their held threads into a new Captain crew and the folder is removed', async () => {
  await insertThread('thr_f1'); await insertThread('thr_f2');
  const folder = await call('POST', '/folders', { name: 'Inbox', projectId: 'prj_l' });
  expect(folder.status).toBe(201); expect(folder.json.threadIds).toEqual([]);
  expect((await call('POST', `/folders/${folder.json.id}/threads`, { threadId: 'thr_f1' })).json.threadIds).toEqual(['thr_f1']);
  expect((await call('POST', `/folders/${folder.json.id}/threads`, { threadId: 'thr_f2' })).json.threadIds).toEqual(['thr_f1', 'thr_f2']);
  const promoted = await call('POST', `/folders/${folder.json.id}/promote`, { title: 'Inbox Captain' });
  expect(promoted.status).toBe(201); expect(promoted.json.removedFolderId).toBe(folder.json.id);
  expect(promoted.json.crewThreadIds).toEqual(['thr_f1', 'thr_f2']);
  const rows = (await pool.query(`SELECT id,crew_of,folder FROM threads WHERE id IN ('thr_f1','thr_f2') ORDER BY id`)).rows;
  expect(rows).toEqual([{ id: 'thr_f1', crew_of: promoted.json.captainId, folder: null }, { id: 'thr_f2', crew_of: promoted.json.captainId, folder: null }]);
  expect((await pool.query('SELECT count(*)::int n FROM folders WHERE id=$1', [folder.json.id])).rows[0].n).toBe(0);
  expect((await pool.query(`SELECT role FROM threads WHERE id=$1`, [promoted.json.captainId])).rows[0].role).toBe('captain');
  expect((await pool.query(`SELECT count(*)::int n FROM captains WHERE thread_id=$1`, [promoted.json.captainId])).rows[0].n).toBe(1);
  expect(messages.some((x) => x.startsWith(`${promoted.json.captainId}:`))).toBe(true);
});

it('CAPY-072: archive sleeps crew machines, unarchive restores, delete releases crew, and demote makes a plain thread', async () => {
  await insertCaptain('cap_life'); await insertThread('thr_c1', { crewOf: 'cap_life', status: 'working' }); await insertThread('thr_c2', { crewOf: 'cap_life' });
  const archived = await call('POST', '/captains/cap_life/archive');
  expect(archived.status).toBe(200); expect(new Set(archived.json.sleptThreadIds)).toEqual(new Set(['thr_c1', 'thr_c2']));
  expect(stopped).toContain('thr_c1');
  expect((await pool.query(`SELECT status,archived_from FROM threads WHERE id='cap_life'`)).rows[0]).toMatchObject({ status: 'archived', archived_from: 'idle' });
  expect((await call('POST', '/captains/cap_life/unarchive')).json.status).toBe('idle');
  await insertThread('thr_side_life', { parentId: 'cap_life' });
  await pool.query(`INSERT INTO approvals (id,thread_id,captain_id,kind,question,options,blocking,state) VALUES ('apr_life_delete','thr_c1','cap_life','decision','approve plan','[]',true,'open')`);
  const deleted = await call('DELETE', '/captains/cap_life', { confirm: true });
  expect(deleted.status).toBe(200); expect(deleted.json.crewThreadIds).toEqual(['thr_c1', 'thr_c2']);
  expect((await pool.query(`SELECT count(*)::int n FROM threads WHERE id='cap_life'`)).rows[0].n).toBe(0);
  expect((await pool.query(`SELECT crew_of FROM threads WHERE id='thr_c1'`)).rows[0].crew_of).toBeNull();
  expect((await pool.query(`SELECT parent_id FROM threads WHERE id='thr_side_life'`)).rows[0].parent_id).toBeNull();
  expect((await pool.query(`SELECT captain_id FROM approvals WHERE id='apr_life_delete'`)).rows[0].captain_id).toBeNull();

  await insertCaptain('cap_demote'); await insertThread('thr_cd', { crewOf: 'cap_demote' });
  const demoted = await call('POST', '/captains/cap_demote/demote');
  expect(demoted.status).toBe(200); expect(demoted.json.threadId).toBe('cap_demote');
  expect((await pool.query(`SELECT role FROM threads WHERE id='cap_demote'`)).rows[0].role).toBe('thread');
  expect((await pool.query(`SELECT crew_of FROM threads WHERE id='thr_cd'`)).rows[0].crew_of).toBeNull();
  expect((await pool.query(`SELECT count(*)::int n FROM captains WHERE thread_id='cap_demote'`)).rows[0].n).toBe(0);
});

it('CAPY-076/077: crew turn end, need, and direct answers appear beside the Captain chat and coalesce into one wake', async () => {
  await insertCaptain('cap_obs'); await insertThread('thr_obs', { crewOf: 'cap_obs', title: 'Observed crew' });
  await pool.query(`INSERT INTO runs (id,thread_id,ordinal,trigger,state,usage) VALUES ('run_obs','thr_obs',1,'{}','running','{}')`);
  await pool.query(`INSERT INTO thread_inbox (id,thread_id,root_id,mode,text,by_user,state,run_id,delivered_at) VALUES ('inbox_obs','thr_obs','inbox_obs','queue','please inspect','usr_l','delivered','run_obs',now())`);
  const wakes: string[] = [];
  const scheduler = new CaptainScheduler({ pool, now: () => 1_000, wake: async (id, text) => { wakes.push(`${id}:${text}`); } });
  const observing = new CaptainLifecycleStore(pool, { runner: runner as never, scheduler, events });
  const user = (await events.appendEvents('thr_obs' as never, [{ kind: 'user.message', source: 'user', trust: 'trusted', payload: { text: 'please inspect', by: 'usr_l' }, runId: null }] as never))[0];
  const answer = (await events.appendEvents('thr_obs' as never, [{ kind: 'agent.delta', source: 'adapter', trust: 'untrusted', payload: { text: 'answer' }, runId: 'run_obs' as never }] as never))[0];
  const end = (await events.appendEvents('thr_obs' as never, [{ kind: 'run.ended', source: 'kernel', trust: 'trusted', payload: { state: 'completed' }, runId: 'run_obs' as never }] as never))[0];
  const need = (await events.appendEvents('thr_obs' as never, [{ kind: 'approval.requested', source: 'kernel', trust: 'trusted', payload: { question: 'Allow deploy?', approvalId: 'apr_obs' }, runId: 'run_obs' as never }] as never))[0];
  expect(user).toBeTruthy();
  expect((await observing.observeCrewEvent({ id: end.id, threadId: 'thr_obs', runId: 'run_obs', kind: 'run.ended', payload: { state: 'completed' } }))?.kind).toBe('crew.turn_ended');
  expect((await observing.observeCrewEvent({ id: need.id, threadId: 'thr_obs', runId: 'run_obs', kind: 'approval.requested', payload: { question: 'Allow deploy?', approvalId: 'apr_obs' } }))?.kind).toBe('crew.need');
  expect((await observing.observeCrewEvent({ id: answer.id, threadId: 'thr_obs', runId: 'run_obs', kind: 'agent.delta', payload: { text: 'answer' } }))?.kind).toBe('crew.answered_user');
  expect((await observing.observeCrewEvent({ id: answer.id, threadId: 'thr_obs', runId: 'run_obs', kind: 'agent.delta', payload: { text: 'answer' } }))?.kind).toBe('crew.answered_user');
  await pool.query(`INSERT INTO runs (id,thread_id,ordinal,trigger,state,usage) VALUES ('run_captain_obs','thr_obs',2,'{}','running','{}')`);
  await pool.query(`INSERT INTO thread_inbox (id,thread_id,root_id,mode,text,by_user,state,run_id,delivered_at) VALUES ('inbox_captain_obs','thr_obs','inbox_captain_obs','queue','captain instruction',NULL,'delivered','run_captain_obs',now())`);
  expect(await observing.observeCrewEvent({ id: 'evt_captain_answer', threadId: 'thr_obs', runId: 'run_captain_obs', kind: 'agent.delta', payload: { text: 'captain answer' } })).toBeNull();
  const mirrored = (await pool.query(`SELECT kind,payload FROM events WHERE thread_id='cap_obs' ORDER BY seq`)).rows;
  expect(mirrored.map((x) => x.kind)).toEqual(['crew.turn_ended', 'crew.need', 'crew.answered_user']);
  expect(mirrored[2].payload).toMatchObject({ threadId: 'thr_obs', threadTitle: 'Observed crew' });
  expect(await scheduler.pollDue()).toBe(1);
  expect(wakes).toHaveLength(1); expect(wakes[0]).toContain('cap_obs');
});

it('CAPY-099: a passing Captain chat mention starts one budget-checked crew thread; ordinary chat starts none', async () => {
  await insertCaptain('cap_change', { budget: { maxUsd: 10 }, spent: { usd: 2 }, engine: { adapter: 'fake', model: 'captain-model' } });
  await insertThread('thr_prior_budget', { crewOf: 'cap_change', spent: { usd: 5 } });
  const before = created.length;
  const none = await store.observeCaptainMessage({ id: 'evt_no_change', threadId: 'cap_change', by: 'usr_l', text: 'I was only thinking out loud about the weather.' });
  expect(none).toBeNull(); expect(created.length).toBe(before);
  const first = await store.observeCaptainMessage({ id: 'evt_change', threadId: 'cap_change', by: 'usr_l', text: 'can you fix the flaky login redirect soon' });
  expect(first?.crewThreadId).toMatch(/^thr_new/);
  const second = await store.observeCaptainMessage({ id: 'evt_change', threadId: 'cap_change', by: 'usr_l', text: 'can you fix the flaky login redirect soon' });
  expect(second).toBeNull();
  const input = JSON.parse(created.at(-1)!);
  expect(input).toMatchObject({ ownerId: 'usr_l', projectId: 'prj_l', title: 'Passing change', maxUsd: 3, draft: true });
  expect(input.engine).toMatchObject({ model: 'captain-model' });
  expect((await pool.query(`SELECT crew_of,parent_id FROM threads WHERE id=$1`, [first!.crewThreadId])).rows[0]).toMatchObject({ crew_of: 'cap_change', parent_id: 'cap_change' });
  expect(messages.at(-1)).toBe(`${first!.crewThreadId}:Work item: can you fix the flaky login redirect soon`);
});

it('CAPY-095: scheduled automations target a Captain thread and trigger tickets are handed to that Captain', async () => {
  await insertCaptain('cap_auto');
  const starts: string[] = [];
  const automations = new AutomationStore(databaseUrl, { startRun: async ({ threadId, prompt }) => { starts.push(`${threadId}:${prompt}`); }, resolveModel: async (name) => name ?? 'free-default' });
  const automation = await automations.create('usr_l', 'prj_l', { name: 'Captain tickets', prompt: 'run schedule', triggers: [{ type: 'schedule', cron: '*/5 * * * *', timezone: 'UTC' }, { type: 'github', event: 'pr-opened' }], threadMode: 'existing', existingThreadId: 'cap_auto', model: { pinned: false } });
  const minute = new Date(Math.ceil(Date.now() / 300_000) * 300_000);
  const due = (await automations.dueSchedules(minute)).filter((x) => x.automationId === automation.id);
  expect(due[0]).toMatchObject({ status: 'queued', threadId: 'cap_auto' });
  expect(starts.at(-1)).toBe('cap_auto:run schedule');
  await automations.triggerGithub('usr_l', automation.id, 'pr-opened', { repo: 'acme/api', branch: 'main', labels: ['ticket'], text: 'Ticket: repair onboarding', author: 'alice', secretToken: 'do-not-copy', raw: { secret: 'do-not-copy' } });
  expect(starts.at(-1)).toContain('cap_auto:run schedule');
  expect(starts.at(-1)).toContain('Trigger context:'); expect(starts.at(-1)).toContain('Ticket: repair onboarding'); expect(starts.at(-1)).not.toContain('do-not-copy');
  await automations.close();
});

it('CAPY-099 regression: promoting an existing thread does not rerun pre-promotion chat as new work', async () => {
  await insertThread('thr_before_promote');
  const before = await events.appendEvents('thr_before_promote' as never, [{ kind: 'user.message', source: 'user', trust: 'trusted', payload: { text: 'please fix the old checkout bug', by: 'usr_l' }, runId: null }] as never);
  expect(before).toHaveLength(1);
  await promoteCaptain(pool, 'usr_l', 'thr_before_promote');
  await events.appendEvents('thr_before_promote' as never, [{ kind: 'user.message', source: 'user', trust: 'trusted', payload: { text: 'please fix the new checkout bug', by: 'usr_l' }, runId: null }] as never);
  await pool.query(`INSERT INTO events (id,thread_id,seq,kind,source,trust,payload,pos,at)
    SELECT 'evt_stale_order','thr_before_promote',900,'thread.status','kernel','trusted','{}',(SELECT max(pos)+1 FROM events),(SELECT created_at - interval '1 second' FROM captains WHERE thread_id='thr_before_promote')`);
  await pool.query(`UPDATE event_order SET next_pos=GREATEST(next_pos,(SELECT max(pos)+1 FROM events)) WHERE id=true`);
  await store.scanEvents();
  expect((await pool.query(`SELECT count(*)::int n FROM threads WHERE crew_of='thr_before_promote'`)).rows[0].n).toBe(1);
});

it('CAPY-076/099 wiring: the durable scanner consumes Captain and crew events once from persisted positions', async () => {
  await pool.query(`INSERT INTO captain_lifecycle_state (captain_id,last_event_pos) SELECT thread_id,900000000 FROM captains ON CONFLICT (captain_id) DO UPDATE SET last_event_pos=900000000`);
  await insertCaptain('cap_scan'); await insertThread('thr_scan_crew', { crewOf: 'cap_scan', title: 'Scanner crew' });
  await events.appendEvents('cap_scan' as never, [{ kind: 'user.message', source: 'user', trust: 'trusted', payload: { text: 'can you fix scanner wiring', by: 'usr_l' }, runId: null }] as never);
  await events.appendEvents('thr_scan_crew' as never, [{ kind: 'run.ended', source: 'kernel', trust: 'trusted', payload: { state: 'completed' }, runId: null }] as never);
  const scanned = await store.scanEvents();
  expect(scanned).toBeGreaterThanOrEqual(2);
  expect((await pool.query(`SELECT count(*)::int n FROM threads WHERE crew_of='cap_scan' AND parent_id='cap_scan'`)).rows[0].n).toBe(1);
  expect((await pool.query(`SELECT count(*)::int n FROM events WHERE thread_id='cap_scan' AND kind='crew.turn_ended'`)).rows[0].n).toBe(1);
  const pos = (await pool.query(`SELECT last_event_pos FROM captain_lifecycle_state WHERE captain_id='cap_scan'`)).rows[0].last_event_pos;
  expect(Number(pos)).toBeGreaterThan(0);
});
