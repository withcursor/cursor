import { randomBytes } from 'node:crypto';
import type pg from 'pg';
import { KernelDenied } from '@flotilla/core/types';
import { crewLimitCheck } from '@flotilla/core/kernel/crewLimits';
import { ApiFailure } from '../api-platform/types.js';
import { EventStore } from '../events/store.js';

type Row = Record<string, any>;
const id = (p: string) => `${p}_${randomBytes(8).toString('hex')}`;
const zero = { usd: 0 };
export interface FolderView { id: string; ownerId: string; projectId: string | null; name: string; threadIds: string[] }
export interface FolderPromotion { captainId: string; crewThreadIds: string[]; removedFolderId: string }
export interface CrewMirror { captainId: string; kind: string; threadId: string; duplicate?: boolean }
export interface ChangeWork { title: string; prompt: string }
export type ChangeDetector = (input: { text: string; captainId: string }) => Promise<ChangeWork | null>;
export type RunnerLike = {
  createThread(input: Record<string, unknown>): Promise<Row>;
  message(threadId: string, text: string, mode?: 'queue' | 'interrupt', userId?: string): Promise<unknown>;
  stop?(threadId: string, userId?: string): Promise<unknown>;
};
export type MachineLike = { sleepNow(threadId: string): Promise<void>; prepareDestroy?(threadId: string): Promise<() => Promise<void>> };
export type SchedulerLike = { handleCrewEvent(captainId: string, event: { kind: string; payload?: Record<string, unknown> }): Promise<boolean> };
export type LifecycleDeps = {
  runner: RunnerLike;
  machines?: MachineLike;
  scheduler?: SchedulerLike;
  detector?: ChangeDetector;
  events?: EventStore;
};

/** Offline fallback: deliberately conservative, and replaceable by a model-backed detector in the runtime. */
export const heuristicChangeDetector: ChangeDetector = async ({ text }) => {
  const t = text.trim();
  if (t.length < 18 || t.length > 1200) return null;
  if (!/\b(can you|could you|please|we should|needs? to|fix|implement|add|investigate|repair)\b/i.test(t)) return null;
  return { title: t.replace(/\s+/g, ' ').slice(0, 80), prompt: t };
};

function validateFolderCrewRows(rows: Row[], userId: string, projectId: string | null): void {
  for (const t of rows) {
    if (t.owner_id !== userId) throw new ApiFailure('Conflict', 'crew refusal: owner');
    if ((t.project_id ?? null) !== projectId) throw new ApiFailure('Conflict', 'crew refusal: same project');
    if (t.parent_id) throw new ApiFailure('Conflict', 'crew refusal: subagent');
    if (t.role !== 'thread') throw new ApiFailure('Conflict', 'crew refusal: captain');
    if (t.crew_of) throw new ApiFailure('Conflict', 'crew refusal: crew');
  }
}

export class CaptainLifecycleStore {
  readonly events: EventStore;
  constructor(readonly pool: pg.Pool, readonly deps: LifecycleDeps) { this.events = deps.events ?? new EventStore(process.env.DATABASE_URL ?? 'postgres://postgres@postgres:5432/flotilla', pool); }
  private async q(sql: string, params: unknown[] = []): Promise<Row[]> { return (await this.pool.query(sql, params)).rows; }
  private async ownedCaptain(userId: string, captainId: string): Promise<Row> {
    const [t] = await this.q(`SELECT * FROM threads WHERE id=$1 AND owner_id=$2 AND role='captain'`, [captainId, userId]);
    if (!t) throw new ApiFailure('NotFound', 'captain not found');
    return t;
  }

  private async sleepCrewMachine(threadId: string): Promise<void> {
    if (!this.deps.machines) return;
    for (let attempt = 0; ; attempt++) {
      try { await this.deps.machines.sleepNow(threadId); return; }
      catch (err) {
        const busy = err instanceof ApiFailure && err.kind === 'Conflict' || /busy/.test(String((err as Error)?.message ?? err));
        if (!busy || attempt >= 20) throw err;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
  }

  async createFolder(userId: string, input: Record<string, unknown>): Promise<FolderView> {
    const name = String(input.name ?? '').trim();
    if (!name || name.length > 80) throw new ApiFailure('ValidationFailed', 'folder must be 1-80 characters');
    const projectId = input.projectId == null ? null : String(input.projectId);
    if (projectId && !(await this.q('SELECT 1 FROM projects WHERE id=$1 AND owner_id=$2', [projectId, userId])).length) throw new ApiFailure('NotFound', 'project not found');
    const fid = id('fld');
    const [r] = await this.q('INSERT INTO folders (id,owner_id,project_id,name) VALUES ($1,$2,$3,$4) ON CONFLICT (owner_id,name) DO UPDATE SET project_id=COALESCE(folders.project_id,EXCLUDED.project_id) RETURNING *', [fid, userId, projectId, name]);
    return this.folder(userId, r.id);
  }
  async folder(userId: string, folderId: string): Promise<FolderView> {
    const [f] = await this.q('SELECT * FROM folders WHERE id=$1 AND owner_id=$2', [folderId, userId]);
    if (!f) throw new ApiFailure('NotFound', 'folder not found');
    const ids = (await this.q('SELECT thread_id FROM (SELECT thread_id FROM folder_threads WHERE folder_id=$1 UNION SELECT id AS thread_id FROM threads WHERE owner_id=$2 AND folder=$3) members ORDER BY thread_id', [folderId, userId, f.name])).map((x) => String(x.thread_id));
    return { id: f.id, ownerId: f.owner_id, projectId: f.project_id ?? null, name: f.name, threadIds: ids };
  }
  async addFolderThread(userId: string, folderId: string, threadId: string): Promise<FolderView> {
    const f = await this.folder(userId, folderId);
    const [t] = await this.q('SELECT id,project_id FROM threads WHERE id=$1 AND owner_id=$2', [threadId, userId]);
    if (!t) throw new ApiFailure('NotFound', 'thread not found');
    if (f.projectId && (t.project_id ?? null) !== f.projectId) throw new ApiFailure('Conflict', 'folder and thread projects differ');
    await this.pool.query('INSERT INTO folder_threads (folder_id,thread_id) VALUES ($1,$2) ON CONFLICT (thread_id) DO UPDATE SET folder_id=$1', [folderId, threadId]);
    await this.pool.query('UPDATE threads SET folder=$2,updated_at=now() WHERE id=$1', [threadId, f.name]);
    return this.folder(userId, folderId);
  }

  async promoteFolder(userId: string, folderId: string, input: Record<string, unknown> = {}): Promise<FolderPromotion> {
    const f = await this.folder(userId, folderId);
    const legacy = (await this.q('SELECT id FROM threads WHERE owner_id=$1 AND folder=$2', [userId, f.name])).map((x) => String(x.id));
    const threadIds = [...new Set([...f.threadIds, ...legacy])];
    if (!threadIds.length) throw new ApiFailure('ValidationFailed', 'folder has no threads to crew');
    const rows = await this.q(`SELECT id,owner_id,project_id,role,parent_id,crew_of FROM threads WHERE id=ANY($1::text[])`, [threadIds]);
    if (rows.length !== threadIds.length) throw new ApiFailure('NotFound', 'folder thread not found');
    const projectId = f.projectId ?? rows[0]?.project_id ?? null;
    validateFolderCrewRows(rows, userId, projectId);
    const title = String(input.title ?? f.name).trim() || f.name;
    const prompt = String(input.prompt ?? `You are Captain ${title}. Coordinate the former ${f.name} folder.`);
    const thread = await this.deps.runner.createThread({ ownerId: userId, projectId, title, prompt, draft: true });
    const captainId = String(thread.id);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const locked = (await client.query('SELECT id,owner_id,project_id,role,parent_id,crew_of FROM threads WHERE id=ANY($1::text[]) FOR UPDATE', [threadIds])).rows as Row[];
      validateFolderCrewRows(locked, userId, projectId);
      await client.query(`WITH u AS (UPDATE threads SET role='captain',updated_at=now() WHERE id=$1 RETURNING id) INSERT INTO captains (thread_id,purpose,crew_runs_on,max_concurrent_crew,digest_md,wake_policy) SELECT u.id,$2,'pool',5,'',$3 FROM u ON CONFLICT (thread_id) DO NOTHING`, [captainId, prompt, JSON.stringify({ heartbeatSec: [600, 7200], coalesceSec: 30 })]);
      await client.query('UPDATE threads SET crew_of=$2,updated_at=now() WHERE id=ANY($1::text[])', [threadIds, captainId]);
      await client.query('UPDATE threads SET folder=NULL,updated_at=now() WHERE id=ANY($1::text[])', [threadIds]);
      await client.query('DELETE FROM folders WHERE id=$1', [folderId]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      await this.pool.query('DELETE FROM threads WHERE id=$1', [captainId]).catch(() => undefined);
      throw err;
    } finally { client.release(); }
    await this.deps.runner.message(captainId, prompt, 'queue');
    return { captainId, crewThreadIds: threadIds, removedFolderId: folderId };
  }

  async archiveCaptain(userId: string, captainId: string): Promise<{ captainId: string; sleptThreadIds: string[] }> {
    const captain = await this.ownedCaptain(userId, captainId);
    if (['queued', 'working'].includes(String(captain.status)) && this.deps.runner.stop) await this.deps.runner.stop(captainId, userId);
    const crew = await this.q('SELECT id,status FROM threads WHERE crew_of=$1 ORDER BY created_at', [captainId]);
    const slept: string[] = [];
    for (const t of crew) {
      if (['queued', 'working'].includes(String(t.status)) && this.deps.runner.stop) await this.deps.runner.stop(String(t.id), userId);
      if (this.deps.machines) { await this.sleepCrewMachine(String(t.id)); slept.push(String(t.id)); }
    }
    await this.pool.query(`UPDATE threads SET archived_from=status,status='archived',archived_at=now(),updated_at=now() WHERE id=$1 AND status<>'archived'`, [captainId]);
    return { captainId, sleptThreadIds: slept };
  }
  async unarchiveCaptain(userId: string, captainId: string): Promise<{ captainId: string; status: string }> {
    await this.ownedCaptain(userId, captainId);
    const [r] = await this.q(`UPDATE threads SET status=COALESCE(archived_from,'idle'),archived_from=NULL,archived_at=NULL,updated_at=now() WHERE id=$1 RETURNING status`, [captainId]);
    return { captainId, status: r?.status ?? 'idle' };
  }
  async demoteCaptain(userId: string, captainId: string): Promise<{ threadId: string; releasedCrewThreadIds: string[] }> {
    await this.ownedCaptain(userId, captainId);
    const crew = (await this.q('SELECT id FROM threads WHERE crew_of=$1', [captainId])).map((x) => String(x.id));
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE threads SET crew_of=NULL,parent_id=NULL,updated_at=now() WHERE crew_of=$1', [captainId]);
      await client.query(`UPDATE threads SET role='thread',updated_at=now() WHERE id=$1`, [captainId]);
      await client.query('DELETE FROM captains WHERE thread_id=$1', [captainId]);
      await client.query('DELETE FROM captain_wakes WHERE captain_id=$1', [captainId]);
      await client.query('DELETE FROM captain_scheduler_state WHERE captain_id=$1', [captainId]);
      await client.query('COMMIT');
    } catch (err) { await client.query('ROLLBACK').catch(() => undefined); throw err; } finally { client.release(); }
    return { threadId: captainId, releasedCrewThreadIds: crew };
  }
  async deleteCaptain(userId: string, captainId: string, confirm: unknown): Promise<{ deleted: true; crewThreadIds: string[] }> {
    if (confirm !== true) throw new ApiFailure('Conflict', 'delete requires confirmation');
    const captain = await this.ownedCaptain(userId, captainId);
    if (['queued', 'working'].includes(String(captain.status)) && this.deps.runner.stop) await this.deps.runner.stop(captainId, userId);
    const crew = (await this.q('SELECT id FROM threads WHERE crew_of=$1', [captainId])).map((x) => String(x.id));
    const cleanup = this.deps.machines?.prepareDestroy ? await this.deps.machines.prepareDestroy(captainId) : null;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('UPDATE threads SET crew_of=NULL,parent_id=NULL,updated_at=now() WHERE crew_of=$1', [captainId]);
      await client.query('UPDATE threads SET parent_id=NULL,updated_at=now() WHERE parent_id=$1', [captainId]);
      await client.query('UPDATE approvals SET captain_id=NULL WHERE captain_id=$1', [captainId]);
      await client.query('INSERT INTO machine_cleanups (thread_id,container_id) VALUES ($1,(SELECT container_id FROM machine_leases WHERE thread_id=$1)) ON CONFLICT (thread_id) DO NOTHING', [captainId]);
      await client.query(`DELETE FROM secrets WHERE scope='thread' AND scope_id=$1`, [captainId]);
      await client.query('DELETE FROM threads WHERE id=$1', [captainId]);
      await client.query('COMMIT');
    } catch (err) { await client.query('ROLLBACK').catch(() => undefined); throw err; } finally { client.release(); }
    if (cleanup) await cleanup();
    return { deleted: true, crewThreadIds: crew };
  }

  /** Mirrors a durable crew event beside the Captain chat, then feeds the existing coalescing Captain wake scheduler. */
  async observeCrewEvent(input: { id: string; pos?: number; threadId: string; runId?: string | null; kind: string; payload?: Row }): Promise<CrewMirror | null> {
    const [t] = await this.q('SELECT id,title,owner_id,crew_of FROM threads WHERE id=$1', [input.threadId]);
    if (!t?.crew_of) return null;
    const captainId = String(t.crew_of);
    const [captain] = await this.q('SELECT status FROM threads WHERE id=$1', [captainId]);
    let kind: string | null = null; let schedulerEvent: { kind: string; payload?: Row } | null = null; const payload: Row = { sourceEventId: input.id, threadId: input.threadId, threadTitle: t.title };
    if (input.kind === 'run.ended' && ['completed', 'failed'].includes(String(input.payload?.state ?? ''))) {
      kind = 'crew.turn_ended'; payload.state = input.payload?.state; schedulerEvent = { kind: 'run.ended', payload: { state: input.payload?.state } };
    } else if (input.kind === 'approval.requested') {
      kind = 'crew.need'; payload.question = input.payload?.question; payload.approvalId = input.payload?.approvalId; schedulerEvent = { kind: 'crew.status', payload: { status: 'needs-decision' } };
    } else if (input.kind === 'crew.status' && ['needs-decision', 'blocked', 'failed'].includes(String(input.payload?.status ?? ''))) {
      kind = 'crew.need'; payload.status = input.payload?.status; schedulerEvent = { kind: 'crew.status', payload: { status: input.payload?.status } };
    } else if (['agent.message', 'agent.delta'].includes(input.kind)) {
      let key: string | null = null;
      if (input.runId) {
        const [item] = await this.q('SELECT by_user FROM thread_inbox WHERE thread_id=$1 AND run_id=$2 ORDER BY delivered_at DESC NULLS LAST LIMIT 1', [input.threadId, input.runId]);
        if (item) {
          if (item.by_user !== t.owner_id) return null;
          key = String(input.runId);
        }
      }
      if (!key) {
        const [u] = await this.q(`SELECT id,payload FROM events WHERE thread_id=$1 AND kind='user.message' AND source='user' AND pos<COALESCE($2,9223372036854775807) ORDER BY pos DESC LIMIT 1`, [input.threadId, input.pos ?? null]);
        const by = u?.payload?.by == null ? t.owner_id : u.payload.by;
        if (!u || by !== t.owner_id) return null;
        key = String(input.runId ?? u.id);
      }
      kind = 'crew.answered_user'; payload.answerKey = key; schedulerEvent = { kind: 'crew.status', payload: { status: 'resolved' } };
    }
    if (!kind || !schedulerEvent) return null;
    const requestId = kind === 'crew.answered_user' ? `crew-answered:${input.threadId}:${payload.answerKey}` : `crew-mirror:${input.id}`;
    await this.events.appendEvents(captainId as never, [{ runId: null, kind: kind as never, source: 'captain', trust: 'trusted', payload }] as never, { requestId });
    if (this.deps.scheduler && captain?.status !== 'archived') await this.deps.scheduler.handleCrewEvent(captainId, schedulerEvent);
    return { captainId, kind, threadId: input.threadId };
  }

  /** Watches Captain chat for a passing change mention and starts exactly one budget-checked crew thread for it. */
  async observeCaptainMessage(input: { id: string; threadId: string; text: string; by?: string | null }): Promise<{ crewThreadId: string } | null> {
    const [cap] = await this.q(`SELECT * FROM threads WHERE id=$1 AND role='captain'`, [input.threadId]);
    if (!cap || cap.status === 'archived' || input.by !== cap.owner_id) return null;
    const detector = this.deps.detector ?? heuristicChangeDetector;
    const work = await detector({ text: input.text, captainId: input.threadId });
    if (!work) return null;
    const marker = await this.pool.query('INSERT INTO captain_lifecycle_observations (event_id,captain_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [input.id, input.threadId]);
    if (!marker.rowCount) return null;
    try {
      const active = Number((await this.q(`SELECT count(*)::int n FROM threads WHERE crew_of=$1 AND status IN ('queued','working','paused')`, [input.threadId]))[0]?.n ?? 0);
      const meta = (await this.q('SELECT max_concurrent_crew FROM captains WHERE thread_id=$1', [input.threadId]))[0] ?? {};
      const policy = cap.budget ?? {}; const spent = cap.spent ?? zero;
      const crewSpent = Number((await this.q(`SELECT COALESCE(sum((spent->>'usd')::numeric),0)::float8 AS usd FROM threads WHERE crew_of=$1`, [input.threadId]))[0]?.usd ?? 0);
      const remaining = policy.maxUsd == null ? 0 : Math.max(0, Number(policy.maxUsd) - Number(spent.usd ?? 0) - crewSpent);
      crewLimitCheck({ active, max: meta.max_concurrent_crew ?? 5, subtreeRemaining: remaining, requested: policy.maxUsd == null ? 0 : remaining, sameProject: true, alreadyCrew: false });
      if (policy.maxUsd != null && remaining <= 0) {
        await this.pool.query(`INSERT INTO approvals (id,thread_id,kind,question,options,blocking,state) VALUES ($1,$2,'budget','Captain subtree budget exhausted; raise the cap or stop',$3,true,'open')`, [id('apr'), input.threadId, JSON.stringify([{ id: 'raise', label: 'Raise budget' }, { id: 'stop', label: 'Stop' }])]);
        throw new KernelDenied('budget', 'captain subtree budget exhausted');
      }
      const child = await this.deps.runner.createThread({ ownerId: cap.owner_id, projectId: cap.project_id, title: work.title, prompt: work.prompt, engine: cap.engine, maxUsd: policy.maxUsd == null ? null : remaining, draft: true });
      const childId = String(child.id);
      try {
        await this.pool.query('UPDATE threads SET crew_of=$2,parent_id=$2 WHERE id=$1', [childId, input.threadId]);
        await this.pool.query('UPDATE captain_lifecycle_observations SET crew_thread_id=$2 WHERE event_id=$1', [input.id, childId]);
        await this.deps.runner.message(childId, work.prompt, 'queue');
      } catch (err) {
        await this.pool.query('DELETE FROM threads WHERE id=$1', [childId]).catch(() => undefined);
        throw err;
      }
      return { crewThreadId: childId };
    } catch (err) {
      await this.pool.query('DELETE FROM captain_lifecycle_observations WHERE event_id=$1', [input.id]).catch(() => undefined);
      throw err;
    }
  }

  /** Durable scanner used by the unit module; positions make restart recovery deterministic. */
  async scanEvents(limit = 100): Promise<number> {
    await this.pool.query(`INSERT INTO captain_lifecycle_state (captain_id,last_event_pos) SELECT c.thread_id,COALESCE((SELECT max(e.pos) FROM events e WHERE e.at<c.created_at),0) FROM captains c JOIN threads t ON t.id=c.thread_id ON CONFLICT DO NOTHING`);
    const rows = await this.q(`SELECT e.id,e.pos,e.thread_id,e.run_id,e.kind,e.payload,e.source,t.role,t.crew_of,coalesce(t.crew_of,t.id) AS captain_id
      FROM events e JOIN threads t ON t.id=e.thread_id
      JOIN captain_lifecycle_state st ON st.captain_id=coalesce(t.crew_of,t.id) AND e.pos>st.last_event_pos
      WHERE (t.crew_of IS NOT NULL OR t.role='captain') ORDER BY e.pos LIMIT $1`, [limit]);
    let n = 0;
    for (const row of rows) {
      try {
        if (row.crew_of) await this.observeCrewEvent({ id: row.id, pos: Number(row.pos), threadId: row.thread_id, runId: row.run_id, kind: row.kind, payload: row.payload });
        else if (row.kind === 'user.message' && row.source === 'user') await this.observeCaptainMessage({ id: row.id, threadId: row.thread_id, text: String(row.payload?.text ?? ''), by: row.payload?.by == null ? null : String(row.payload.by) });
      } catch (err) {
        if (!(err instanceof ApiFailure) && !(err instanceof KernelDenied)) throw err;
      }
      await this.pool.query('UPDATE captain_lifecycle_state SET last_event_pos=$2,updated_at=now() WHERE captain_id=$1', [row.captain_id, row.pos]);
      n++;
    }
    return n;
  }
}
