import { randomBytes } from 'node:crypto';

export type Queryable = { query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }> };
export type LiveCdpDriver = {
  screenshot(targetId: string | null): Promise<string>;
  clickXY(targetId: string | null, x: number, y: number): Promise<void>;
  typeText(targetId: string | null, text: string): Promise<void>;
  pressKey(targetId: string | null, key: string): Promise<void>;
  scroll(targetId: string | null, dx: number, dy: number): Promise<void>;
};
export type TakeoverInput =
  | { type: 'click'; x: number; y: number }
  | { type: 'type'; text: string }
  | { type: 'key'; key: string }
  | { type: 'scroll'; dx: number; dy: number };
export type TakeoverRow = { id: string; threadId: string; runId: string | null; userId: string; state: 'open' | 'closed' };
export type LiveEventStore = { appendEvents(threadId: string, events: Array<Record<string, unknown>>, opts: { apply(tx: Queryable): Promise<void> }): Promise<unknown> };

const id = (p: string) => `${p}_${randomBytes(8).toString('hex')}`;
export function credentialPromptDetected(text: string): boolean {
  return /password|passcode|one[- ]time|otp|totp|captcha|sign[- ]in with|sso/i.test(text);
}

/** Human live-view/takeover state. Input payloads are forwarded in memory only; only started/ended markers are persisted. */
export class ComputerLiveService {
  constructor(private deps: { pool: Queryable; cdp: LiveCdpDriver; events: LiveEventStore; computerOwnerId?: string }) {}
  private async ownedThread(userId: string, threadId: string): Promise<void> {
    if (this.deps.computerOwnerId && userId !== this.deps.computerOwnerId) throw new Error('thread not found');
    const row = (await this.deps.pool.query('SELECT 1 FROM threads WHERE id=$1 AND owner_id=$2', [threadId, userId])).rows[0];
    if (!row) throw new Error('thread not found');
  }
  async active(threadId: string, runId?: string | null): Promise<TakeoverRow | null> {
    const r = (await this.deps.pool.query(`SELECT * FROM computer_takeovers WHERE thread_id=$1 AND state='open' AND ($2::text IS NULL OR run_id IS NULL OR run_id=$2) ORDER BY created_at DESC LIMIT 1`, [threadId, runId ?? null])).rows[0];
    return r ? { id: String(r.id), threadId: String(r.thread_id), runId: r.run_id == null ? null : String(r.run_id), userId: String(r.user_id), state: 'open' } : null;
  }
  async isLocked(threadId: string, runId: string): Promise<boolean> { return Boolean(await this.active(threadId, runId)); }
  private async marker(threadId: string, runId: string | null, kind: 'takeover.started' | 'takeover.ended', apply: (tx: Queryable) => Promise<void>): Promise<void> {
    await this.deps.events.appendEvents(threadId, [{ runId, kind, source: 'user', trust: 'trusted', payload: {} }], { apply });
  }
  async start(userId: string, threadId: string, runId: string | null = null): Promise<TakeoverRow> {
    await this.ownedThread(userId, threadId);
    const existing = await this.active(threadId, runId);
    if (existing) return existing;
    const row = { id: id('tko'), threadId, runId, userId, state: 'open' as const };
    await this.marker(threadId, runId, 'takeover.started', async (tx) => {
      await tx.query(`INSERT INTO computer_takeovers (id,thread_id,run_id,user_id,state) VALUES ($1,$2,$3,$4,'open')`, [row.id, threadId, runId, userId]);
    });
    return row;
  }
  async end(userId: string, threadId: string): Promise<{ closed: boolean }> {
    await this.ownedThread(userId, threadId);
    const active = await this.active(threadId);
    if (!active) return { closed: false };
    await this.marker(threadId, active.runId, 'takeover.ended', async (tx) => {
      await tx.query(`UPDATE computer_takeovers SET state='closed',ended_at=now() WHERE id=$1`, [active.id]);
    });
    return { closed: true };
  }
  private async target(threadId: string): Promise<string | null> {
    const r = (await this.deps.pool.query(`SELECT target_id FROM computer_screens WHERE thread_id=$1 AND state='open' ORDER BY created_at DESC LIMIT 1`, [threadId])).rows[0];
    return r?.target_id == null ? null : String(r.target_id);
  }
  async frame(userId: string, threadId: string): Promise<{ base64: string; nativeDialogs: 'not-shown' }> {
    await this.ownedThread(userId, threadId);
    return { base64: await this.deps.cdp.screenshot(await this.target(threadId)), nativeDialogs: 'not-shown' };
  }
  /** Forwards one human input without logging/persisting its payload. */
  async input(userId: string, threadId: string, input: TakeoverInput): Promise<{ ok: true }> {
    await this.ownedThread(userId, threadId);
    const active = await this.active(threadId);
    if (!active || active.userId !== userId) throw new Error('takeover not open');
    const target = await this.target(threadId);
    if (input.type === 'click') await this.deps.cdp.clickXY(target, input.x, input.y);
    else if (input.type === 'type') await this.deps.cdp.typeText(target, input.text);
    else if (input.type === 'key') await this.deps.cdp.pressKey(target, input.key);
    else await this.deps.cdp.scroll(target, input.dx, input.dy);
    return { ok: true };
  }
  async request(userId: string, threadId: string, runId: string | null, reason: string): Promise<{ approvalId: string }> {
    await this.ownedThread(userId, threadId);
    const approvalId = id('tkreq');
    await this.deps.pool.query(`INSERT INTO approvals (id,thread_id,kind,question,options,blocking,state,detail) VALUES ($1,$2,'decision',$3,$4,true,'open',$5)`, [approvalId, threadId, 'Take over the computer?', JSON.stringify([{ id: 'approve', label: 'Take over' }, { id: 'deny', label: 'Not now' }]), JSON.stringify({ kind: 'computer-takeover', runId, reason: reason.slice(0, 200) })]);
    return { approvalId };
  }
}
