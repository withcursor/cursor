import Docker from 'dockerode';
import type { ProcessTransport } from '@flotilla/core/types';
import { ApiFailure } from '../api-platform/types.js';
import { defaultRunner } from '../routes/threads.route.js';
import { scrub, scrubString } from '@flotilla/core/kernel/scrub';
import { onBeforeRun, onPlacement, onThreadCommand, type RunPlacement, type ThreadRunner } from '../runner/runner.js';
import { threadLifecycle } from '../thread-lifecycle/store.js';

type Row = Record<string, any>;
export type ForkKind = 'side' | 'fork' | 'fork-summary';
export type ForkInput = { kind: ForkKind; passage?: string; question?: string };
export type ForkView = { id: string; parentId: string; kind: ForkKind; machine: 'same' | 'fresh'; title: string; passage: string | null; copiedSession: boolean; workspaceCopied: boolean; openAs: 'tab' };
type CopyWorkspace = (sourceThreadId: string, childThreadId: string) => Promise<void>;
type CopySideWorkspace = CopyWorkspace;
const validId = (id: string) => /^[A-Za-z0-9_-]+$/.test(id);
const quotePassage = (text: string) => text.trim().split('\n').slice(0, 80).map((line) => `> ${line}`).join('\n');
const clip = (text: string, n = 500) => text.replace(/\s+/g, ' ').trim().slice(0, n);
const slug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'work';
const forkRoot = (childId: string) => `/workspace/.flotilla-forks/${childId}`;
export const forkCwd = (childId: string, hasRepo: boolean) => hasRepo ? `${forkRoot(childId)}/repo` : `${forkRoot(childId)}/workspace`;

/** Copies a persisted workspace volume without starting either thread machine. */
export async function copyWorkspaceVolume(sourceThreadId: string, childThreadId: string, docker = new Docker()): Promise<void> {
  if (!validId(sourceThreadId) || !validId(childThreadId)) throw new ApiFailure('ValidationFailed', 'invalid thread id');
  const source = `flt-workspace-${sourceThreadId}`; const dest = `flt-workspace-${childThreadId}`;
  await docker.createVolume({ Name: dest, Labels: { 'flotilla.thread': childThreadId, 'flotilla.forked-from': sourceThreadId } }).catch(() => undefined);
  const container = await docker.createContainer({
    Image: process.env.FLOTILLA_THREAD_IMAGE ?? 'flotilla-thread:dev', User: 'node', Tty: false,
    Cmd: ['bash', '-c', 'set -o pipefail; cd /source && tar -cf - . | tar -xf - -C /workspace'],
    Labels: { 'flotilla.fork-copy': childThreadId },
    HostConfig: { NetworkMode: 'none', CapDrop: ['ALL'], SecurityOpt: ['no-new-privileges'], PidsLimit: 64, Memory: 256 * 1024 * 1024, MemorySwap: 256 * 1024 * 1024, Mounts: [
      { Type: 'volume', Source: source, Target: '/source', ReadOnly: true },
      { Type: 'volume', Source: dest, Target: '/workspace', ReadOnly: false }
    ] }
  });
  try { await container.start(); const result = await container.wait(); if (result.StatusCode !== 0) throw new Error(`workspace copy exited ${result.StatusCode}`); }
  finally { await container.remove({ force: true }).catch(() => undefined); }
}

/** Moves a lazily-created same-machine side-chat copy into the child's own volume before the source is deleted. */
export async function copySideWorkspaceVolume(sourceThreadId: string, childThreadId: string, docker = new Docker()): Promise<void> {
  if (!validId(sourceThreadId) || !validId(childThreadId)) throw new ApiFailure('ValidationFailed', 'invalid thread id');
  const source = `flt-workspace-${sourceThreadId}`; const dest = `flt-workspace-${childThreadId}`;
  await docker.createVolume({ Name: dest, Labels: { 'flotilla.thread': childThreadId, 'flotilla.forked-from': sourceThreadId } }).catch(() => undefined);
  const childPath = `/source/.flotilla-forks/${childThreadId}`;
  const script = `set -eu
if [ -d '${childPath}/repo' ]; then mkdir -p /workspace/repo; tar -C '${childPath}/repo' -cf - . | tar -C /workspace/repo -xf -;
elif [ -d '${childPath}/workspace' ]; then tar -C '${childPath}/workspace' -cf - . | tar -C /workspace -xf -;
elif [ -d /source/repo ]; then mkdir -p /workspace/repo; tar -C /source/repo -cf - . | tar -C /workspace/repo -xf -;
else tar -C /source --exclude='./.flotilla-forks' -cf - . | tar -C /workspace -xf -; fi`;
  const container = await docker.createContainer({
    Image: process.env.FLOTILLA_THREAD_IMAGE ?? 'flotilla-thread:dev', User: 'node', Tty: false,
    Cmd: ['bash', '-c', `set -o pipefail; ${script}`], Labels: { 'flotilla.fork-copy': childThreadId },
    HostConfig: { NetworkMode: 'none', CapDrop: ['ALL'], SecurityOpt: ['no-new-privileges'], PidsLimit: 64, Memory: 256 * 1024 * 1024, MemorySwap: 256 * 1024 * 1024, Mounts: [
      { Type: 'volume', Source: source, Target: '/source', ReadOnly: true },
      { Type: 'volume', Source: dest, Target: '/workspace', ReadOnly: false }
    ] }
  });
  try { await container.start(); const result = await container.wait(); if (result.StatusCode !== 0) throw new Error(`side workspace copy exited ${result.StatusCode}`); }
  finally { await container.remove({ force: true }).catch(() => undefined); }
}

async function shell(transport: ProcessTransport, script: string, env: Record<string, string> = {}): Promise<void> {
  const h = transport.spawn(['sh', '-c', script], { cwd: '/', env });
  const out: string[] = []; const err: string[] = [];
  const [exit] = await Promise.all([h.exit, (async () => { for await (const x of h.stdout) out.push(x); })(), (async () => { for await (const x of h.stderr) err.push(x); })()]);
  if (exit.code !== 0) throw new Error(err.join('\n') || out.join('\n') || `workspace copy exited ${exit.code}`);
}

/** Fork and side-chat lifecycle. Full copies duplicate conversation rows and workspace state; summary forks carry only a deterministic local summary. */
export class ForkStore {
  constructor(readonly deps: { runner: ThreadRunner; copyWorkspace?: CopyWorkspace; copySideWorkspace?: CopySideWorkspace }) {}
  get pool() { return this.deps.runner.pool; }

  install(): () => void {
    const offs = [
      onPlacement((thread) => this.placement(thread.id as string)),
      onBeforeRun((input) => this.copyIntoSharedMachine(input.thread.id as string, input.project, input.transport)),
      onThreadCommand(async (thread, userId, kind, body) => {
        const fork = await this.create(thread.id as string, userId, { kind, question: body });
        return { threadId: fork.id };
      })
    ];
    threadLifecycle().onDelete(async (threadId) => {
      const rows = (await this.pool.query(`WITH RECURSIVE side AS (SELECT child_id FROM thread_forks WHERE parent_id=$1 AND machine='same' UNION SELECT f.child_id FROM thread_forks f JOIN side s ON f.parent_id=s.child_id WHERE f.machine='same') SELECT child_id FROM side`, [threadId])).rows as Row[];
      if (rows.length) {
        const active = (await this.pool.query(`SELECT count(*)::int n FROM threads WHERE id=ANY($1) AND status IN ('queued','working')`, [rows.map((r) => r.child_id)])).rows[0].n as number;
        if (active) throw new ApiFailure('Conflict', 'stop running side chats before deleting their source thread');
      }
      for (const row of rows) await (this.deps.copySideWorkspace ?? copySideWorkspaceVolume)(threadId, row.child_id as string);
      if (rows.length) await this.pool.query(`UPDATE thread_forks SET machine='fresh',workspace_copied=true WHERE child_id=ANY($1)`, [rows.map((r) => r.child_id)]);
      return undefined;
    });
    return () => offs.forEach((off) => off());
  }

  async create(parentId: string, userId: string, input: ForkInput): Promise<ForkView> {
    if (!['side', 'fork', 'fork-summary'].includes(input.kind)) throw new ApiFailure('ValidationFailed', 'kind must be side, fork or fork-summary');
    if (input.passage !== undefined && typeof input.passage !== 'string') throw new ApiFailure('ValidationFailed', 'passage must be text');
    if (input.question !== undefined && typeof input.question !== 'string') throw new ApiFailure('ValidationFailed', 'question must be text');
    const rawPassage = input.passage?.trim() ? input.passage.trim().slice(0, 8000) : null;
    const rawQuestion = input.question?.trim() ? input.question.trim().slice(0, 4000) : null;
    const secrets = this.deps.runner.deps.secrets ?? {};
    const passage = rawPassage ? scrubString(rawPassage, secrets) : null;
    const question = rawQuestion ? scrubString(rawQuestion, secrets) : null;
    const parent = await this.deps.runner.assertOwner(parentId, userId);
    if (input.kind === 'side' && (await this.pool.query(`SELECT 1 FROM thread_forks WHERE child_id=$1 AND machine='same'`, [parentId])).rows[0]) throw new ApiFailure('Conflict', 'create nested side chats as fresh forks');
    const sourceSession = input.kind === 'fork-summary' ? null : (await this.pool.query(`SELECT adapter_session_id FROM runs WHERE thread_id=$1 AND adapter_session_id IS NOT NULL ORDER BY ordinal DESC LIMIT 1`, [parentId])).rows[0]?.adapter_session_id as string | null ?? null;
    const fullCopy = input.kind !== 'fork-summary';
    const title = input.kind === 'side' ? `btw: ${(question ?? passage ?? 'side chat').slice(0, 60)}` : `Fork of ${parent.title}`;
    const prompt = input.kind === 'fork-summary' ? `${await this.summary(parentId)}\n\nContinue from this summary.` : rawPassage ? `${rawQuestion ?? 'Continue from this selected passage.'}\n\nSelected passage:\n${quotePassage(rawPassage)}` : rawQuestion;
    const child = await this.deps.runner.createThread({ ownerId: userId, parentId, projectId: parent.project_id as string | null, title, prompt: prompt ?? 'fork', engine: parent.engine as never, maxUsd: (parent.budget as { maxUsd: number | null } | null)?.maxUsd ?? null, draft: true });
    const childId = child.id as string;
    const branch = await this.forkBranch(child, userId);
    if (branch !== child.branch) await this.pool.query('UPDATE threads SET branch=$2 WHERE id=$1', [childId, branch]);
    try {
      await this.pool.query(`INSERT INTO thread_forks (child_id,parent_id,kind,machine,passage,source_session_id) VALUES ($1,$2,$3,$4,$5,$6)`, [childId, parentId, input.kind, input.kind === 'side' ? 'same' : 'fresh', passage, sourceSession]);
      if (fullCopy) await this.copyConversation(parentId, childId);
      if (input.kind !== 'side') await (this.deps.copyWorkspace ?? copyWorkspaceVolume)(parentId, childId);
      if (prompt) {
        await this.recordFirstPrompt(childId, userId, prompt);
        await this.pool.query(`UPDATE threads SET status='queued',updated_at=now() WHERE id=$1`, [childId]);
        this.deps.runner.kick(childId);
      }
      return this.get(childId, userId);
    } catch (err) {
      await this.pool.query('DELETE FROM threads WHERE id=$1', [childId]).catch(() => undefined);
      throw err;
    }
  }

  async get(childId: string, userId: string): Promise<ForkView> {
    const f = (await this.pool.query(`SELECT f.*,t.title,t.owner_id FROM thread_forks f JOIN threads t ON t.id=f.child_id WHERE f.child_id=$1`, [childId])).rows[0] as Row | undefined;
    if (!f || f.owner_id !== userId) throw new ApiFailure('NotFound', 'fork not found');
    return { id: f.child_id, parentId: f.parent_id, kind: f.kind, machine: f.machine, title: f.title, passage: f.passage, copiedSession: !!f.source_session_id, workspaceCopied: f.workspace_copied, openAs: 'tab' };
  }

  async list(parentId: string, userId: string): Promise<ForkView[]> {
    await this.deps.runner.assertOwner(parentId, userId);
    const rows = (await this.pool.query(`SELECT child_id FROM thread_forks WHERE parent_id=$1 ORDER BY created_at,child_id`, [parentId])).rows as Row[];
    return Promise.all(rows.map((r) => this.get(r.child_id, userId)));
  }

  private async forkBranch(child: Row, userId: string): Promise<string> {
    const settings = await this.pool.query('SELECT branch_prefix FROM pull_request_settings WHERE user_id=$1', [userId]).then((r) => r.rows[0]).catch(() => null);
    const prefix = typeof settings?.branch_prefix === 'string' ? settings.branch_prefix : 'flotilla';
    return (child.branch as string | null) ?? `${prefix}/${child.code}-${slug(child.title as string)}`;
  }

  /** A side chat runs in its source machine, but in a private copied directory. A fresh fork uses its copied volume normally. */
  async placement(threadId: string): Promise<RunPlacement | null> {
    const f = (await this.pool.query(`SELECT f.*,t.project_id,p.repo FROM thread_forks f JOIN threads t ON t.id=f.child_id LEFT JOIN projects p ON p.id=t.project_id WHERE f.child_id=$1`, [threadId])).rows[0] as Row | undefined;
    if (!f) return null;
    let resumeSessionId: string | null = null;
    if (f.source_session_id && !f.session_consumed) {
      const claimed = await this.pool.query(`UPDATE thread_forks SET session_consumed=true WHERE child_id=$1 AND session_consumed=false RETURNING source_session_id`, [threadId]);
      resumeSessionId = claimed.rows[0]?.source_session_id ?? null;
    }
    const base: RunPlacement = resumeSessionId ? { resumeSessionId } : {};
    if (f.machine !== 'same') return base;
    let host = f.parent_id as string;
    for (let depth = 0; depth < 10; depth++) {
      const up = (await this.pool.query(`SELECT parent_id FROM thread_forks WHERE child_id=$1 AND machine='same'`, [host])).rows[0] as Row | undefined;
      if (!up) break;
      host = up.parent_id;
    }
    return { ...base, sameMachine: host, cwd: forkCwd(threadId, !!f.repo) };
  }

  /** Copies the visible workspace inside the already-running source machine. `.flotilla-forks` is excluded so the copy cannot recurse. */
  async copyIntoSharedMachine(threadId: string, project: Row | null, transport: ProcessTransport): Promise<void> {
    const f = (await this.pool.query(`SELECT f.workspace_copied,t.branch FROM thread_forks f JOIN threads t ON t.id=f.child_id WHERE f.child_id=$1 AND f.machine='same'`, [threadId])).rows[0] as Row | undefined;
    if (!f || f.workspace_copied || !validId(threadId)) return;
    const root = forkCwd(threadId, !!project?.repo);
    const tmp = `${root}.tmp`;
    const script = project?.repo
      ? `set -eu\nrm -rf '${tmp}' '${root}'\nmkdir -p '${forkRoot(threadId)}'\ncp -a /workspace/repo '${tmp}'\nif [ -n "$FLOTILLA_FORK_BRANCH" ] && [ -d '${tmp}/.git' ]; then if git -C '${tmp}' rev-parse --verify "refs/heads/$FLOTILLA_FORK_BRANCH" >/dev/null 2>&1; then git -C '${tmp}' switch "$FLOTILLA_FORK_BRANCH"; else git -C '${tmp}' switch -c "$FLOTILLA_FORK_BRANCH"; fi; fi\nmv '${tmp}' '${root}'`
      : `set -eu\nrm -rf '${tmp}' '${root}'\nmkdir -p '${tmp}'\ntar -C /workspace --exclude='./.flotilla-forks' -cf - . | tar -C '${tmp}' -xf -\nmv '${tmp}' '${root}'`;
    await shell(transport, script, { FLOTILLA_FORK_BRANCH: String(f.branch ?? '') });
    await this.pool.query('UPDATE thread_forks SET workspace_copied=true WHERE child_id=$1', [threadId]);
  }

  private async recordFirstPrompt(childId: string, userId: string, prompt: string): Promise<void> {
    await this.deps.runner.deps.store.appendEvents(childId as never, [{ runId: null, kind: 'user.message', source: 'user', trust: 'trusted', payload: scrub({ text: prompt, by: userId }, this.deps.runner.deps.secrets ?? {}) }] as never);
    await this.deps.runner.inbox.add({ threadId: childId, text: prompt, mode: 'queue', by: userId, ownerId: userId });
  }

  /** Copies runs and events with namespaced ids so a second fork of the same thread cannot collide. Event `pos` stays globally unique. */
  private async copyConversation(parentId: string, childId: string): Promise<void> {
    await this.pool.query(`INSERT INTO runs (id,thread_id,ordinal,trigger,adapter_session_id,state,started_at,ended_at,usage,attempt) SELECT $2||':'||id,$2,ordinal,trigger,adapter_session_id,state,started_at,ended_at,usage,attempt FROM runs WHERE thread_id=$1`, [parentId, childId]);
    const count = (await this.pool.query(`SELECT count(*)::int n FROM events WHERE thread_id=$1 AND kind<>'thread.created'`, [parentId])).rows[0].n as number;
    if (!count) return;
    await this.pool.query(`INSERT INTO event_order (id,next_pos) VALUES (true,1) ON CONFLICT (id) DO NOTHING`);
    const start = Number((await this.pool.query('UPDATE event_order SET next_pos=next_pos+$1 WHERE id=true RETURNING next_pos-$1 AS start', [count])).rows[0].start);
    await this.pool.query(`INSERT INTO events (id,thread_id,seq,run_id,kind,at,source,trust,payload,request_id,pos)
      SELECT $2||':'||id,$2,seq,CASE WHEN run_id IS NULL THEN NULL ELSE $2||':'||run_id END,kind,at,source,trust,payload,NULL,$3 + row_number() OVER (ORDER BY seq) - 1
      FROM events WHERE thread_id=$1 AND kind<>'thread.created' ORDER BY seq`, [parentId, childId, start]);
  }

  /** Local deterministic summary used for `/fork-summary`; this deliberately does not require a paid/vendor model. */
  private async summary(parentId: string): Promise<string> {
    const rows = (await this.pool.query(`SELECT kind,payload,seq FROM events WHERE thread_id=$1 AND kind IN ('user.message','agent.delta','agent.message') ORDER BY seq`, [parentId])).rows as Row[];
    const users = rows.filter((r) => r.kind === 'user.message').map((r) => clip(String(r.payload?.text ?? ''))).filter(Boolean);
    const agents = rows.filter((r) => r.kind !== 'user.message').map((r) => clip(String(r.payload?.text ?? r.payload?.delta ?? ''))).filter(Boolean).join(' ');
    return `Summary of the source thread:\n- User asked: ${clip(users.at(-1) ?? 'the original task', 700)}\n- Agent progress: ${clip(agents || 'no agent reply recorded', 1600)}`;
  }
}

let singleton: ForkStore | null = null;
export function forkStore(): ForkStore { return (singleton ??= new ForkStore({ runner: defaultRunner() })); }
