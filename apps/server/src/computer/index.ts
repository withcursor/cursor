import { randomBytes } from 'node:crypto';
import type Docker from 'dockerode';

export type ComputerRow = { id: string; ownerId: string; state: 'absent'|'running'|'sleeping'|'stale'; containerName: string; profileVolume: string; networkName: string };
export type ScreenRow = { id: string; computerId: string; threadId: string; runId: string; targetId: string | null; state: 'open'|'closed' };
export type Queryable = { query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }> };
export type ComputerDriver = {
  inspect(name: string): Promise<{ state: 'running'|'stopped'|'missing' }>;
  create(input: { name: string; image: string; volume: string; network: string }): Promise<void>;
  start(name: string): Promise<void>;
  stop(name: string): Promise<void>;
  remove?(name: string): Promise<void>;
  ensureVolume?(name: string): Promise<void>;
  ensureNetwork?(name: string): Promise<void>;
};

export class DockerComputerDriver implements ComputerDriver {
  constructor(private docker: Docker) {}
  async inspect(name: string) { const rows = await this.docker.listContainers({ all: true, filters: { name: [name] } }); const row = rows.find((x) => (x.Names ?? []).includes(`/${name}`)); return { state: !row ? 'missing' as const : row.State === 'running' ? 'running' as const : 'stopped' as const }; }
  async create(input: { name: string; image: string; volume: string; network: string }) { await this.docker.createContainer({ Image: input.image, name: input.name, HostConfig: { NetworkMode: input.network, Binds: [`${input.volume}:/home/node/.flotilla-profile`], PublishAllPorts: false }, ExposedPorts: {} }); }
  async start(name: string) { await this.docker.getContainer(name).start(); }
  async stop(name: string) { await this.docker.getContainer(name).stop(); }
  async remove(name: string) { await this.docker.getContainer(name).remove({ force: true }); }
  async ensureVolume(name: string) { await this.docker.createVolume({ Name: name }).catch(() => undefined); }
  async ensureNetwork(name: string) { await this.docker.createNetwork({ Name: name, Internal: false }).catch(() => undefined); }
}

const rowToComputer = (r: Record<string, unknown>): ComputerRow => ({ id: String(r.id), ownerId: String(r.owner_id), state: r.state as ComputerRow['state'], containerName: String(r.container_name), profileVolume: String(r.profile_volume), networkName: String(r.network_name) });

export class ComputerService {
  constructor(private deps: { pool: Queryable; driver: ComputerDriver; image?: string; idleMin?: number; maxScreens?: number; now?: () => number }) {}
  private image() { return this.deps.image ?? 'flotilla-computer:local'; }
  private idleMs() { return (this.deps.idleMin ?? 15) * 60_000; }
  private maxScreens() { return this.deps.maxScreens ?? 4; }
  async ensure(ownerId: string): Promise<ComputerRow> {
    const existing = (await this.deps.pool.query('SELECT * FROM computers WHERE owner_id=$1 AND owner_captain_id IS NULL', [ownerId])).rows[0];
    if (existing) return this.reconcile(rowToComputer(existing));
    const id = `cmp_${randomBytes(8).toString('hex')}`; const safe = ownerId.replace(/[^a-zA-Z0-9]/g, '-').slice(-24);
    const row = { id, owner_id: ownerId, state: 'absent', image: this.image(), container_name: `flt-computer-${safe}`, profile_volume: `flt-computer-profile-${safe}`, network_name: `flt-computer-net-${safe}` };
    await this.deps.pool.query('INSERT INTO computers (id,owner_id,state,image,container_name,profile_volume,network_name) VALUES ($1,$2,$3,$4,$5,$6,$7)', [row.id, ownerId, 'absent', row.image, row.container_name, row.profile_volume, row.network_name]);
    return { id, ownerId, state: 'absent', containerName: row.container_name, profileVolume: row.profile_volume, networkName: row.network_name };
  }
  async wake(ownerId: string): Promise<ComputerRow> {
    const c = await this.ensure(ownerId);
    if (c.state === 'running') return c;
    await this.deps.driver.ensureVolume?.(c.profileVolume); await this.deps.driver.ensureNetwork?.(c.networkName);
    const actual = await this.deps.driver.inspect(c.containerName);
    if (actual.state === 'missing') await this.deps.driver.create({ name: c.containerName, image: this.image(), volume: c.profileVolume, network: c.networkName });
    if (actual.state !== 'running') await this.deps.driver.start(c.containerName);
    await this.deps.pool.query(`UPDATE computers SET state='running',last_used_at=now(),updated_at=now() WHERE id=$1`, [c.id]);
    return { ...c, state: 'running' };
  }
  async allocateScreen(input: { ownerId: string; threadId: string; runId: string; targetId?: string | null }): Promise<ScreenRow> {
    await this.assertComputerAllowed(input.threadId, input.ownerId);
    const c = await this.wake(input.ownerId);
    const count = Number((await this.deps.pool.query(`SELECT count(*)::int n FROM computer_screens WHERE computer_id=$1 AND state='open'`, [c.id])).rows[0]?.n ?? 0);
    if (count >= this.maxScreens()) throw new Error('computer-screen-limit');
    const id = `scr_${randomBytes(8).toString('hex')}`;
    await this.deps.pool.query(`INSERT INTO computer_screens (id,computer_id,thread_id,run_id,target_id,state) VALUES ($1,$2,$3,$4,$5,'open')`, [id, c.id, input.threadId, input.runId, input.targetId ?? null]);
    await this.deps.pool.query('UPDATE computers SET last_used_at=now() WHERE id=$1', [c.id]);
    return { id, computerId: c.id, threadId: input.threadId, runId: input.runId, targetId: input.targetId ?? null, state: 'open' };
  }
  async assertComputerAllowed(threadId: string, ownerId: string): Promise<void> {
    const t = (await this.deps.pool.query('SELECT role,crew_of,engine FROM threads WHERE id=$1 AND owner_id=$2', [threadId, ownerId])).rows[0];
    if (!t) throw new Error('thread not found');
    const captain = t.role === 'captain';
    const crew = Boolean(t.crew_of) && (t.engine as Record<string, unknown> | null)?.computer === true;
    if (!captain && !crew) throw new Error('computer access denied');
  }
  async closeRunScreens(runId: string): Promise<number> { const r = await this.deps.pool.query(`UPDATE computer_screens SET state='closed',closed_at=now() WHERE run_id=$1 AND state='open'`, [runId]); return r.rowCount ?? 0; }
  async reconcile(c: ComputerRow): Promise<ComputerRow> {
    const actual = await this.deps.driver.inspect(c.containerName);
    if (actual.state === 'missing' && c.state !== 'absent') { await this.deps.pool.query(`UPDATE computers SET state='stale',updated_at=now() WHERE id=$1`, [c.id]); return { ...c, state: 'stale' }; }
    if (actual.state === 'running' && c.state !== 'running') await this.deps.pool.query(`UPDATE computers SET state='running',updated_at=now() WHERE id=$1`, [c.id]);
    if (actual.state !== 'running' && c.state === 'running') await this.deps.pool.query(`UPDATE computers SET state='sleeping',updated_at=now() WHERE id=$1`, [c.id]);
    return { ...c, state: actual.state === 'running' ? 'running' : c.state === 'stale' ? 'stale' : actual.state === 'missing' ? 'absent' : 'sleeping' };
  }
  async sleepIdle(): Promise<number> {
    const rows = (await this.deps.pool.query(`SELECT * FROM computers WHERE state='running' AND last_used_at < now() - interval '1 millisecond' * $1`, [this.idleMs()])).rows;
    let n = 0;
    for (const row of rows) {
      const open = Number((await this.deps.pool.query(`SELECT count(*)::int n FROM computer_screens WHERE computer_id=$1 AND state='open'`, [row.id])).rows[0]?.n ?? 0);
      if (!open) { await this.deps.driver.stop(String(row.container_name)).catch(() => undefined); await this.deps.pool.query(`UPDATE computers SET state='sleeping',updated_at=now() WHERE id=$1`, [row.id]); n++; }
    }
    return n;
  }
}
