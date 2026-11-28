import { describe, expect, it } from 'vitest';
import { ComputerService, type ComputerDriver, type Queryable } from './index.js';

function fixture() {
  const rows = { computers: [] as Record<string, unknown>[], screens: [] as Record<string, unknown>[] };
  const db: Queryable = { async query(sql: string, p: unknown[] = []) {
    if (sql.startsWith('SELECT * FROM computers WHERE owner_id')) return { rows: rows.computers.filter((x) => x.owner_id === p[0]) };
    if (sql.startsWith('INSERT INTO computers')) { rows.computers.push({ id: p[0], owner_id: p[1], state: p[2], image: p[3], container_name: p[4], profile_volume: p[5], network_name: p[6] }); return { rows: [], rowCount: 1 }; }
    if (sql.startsWith('UPDATE computers')) { const row = rows.computers.find((x) => x.id === p.at(-1)); if (row) row.state = sql.includes("'stale'") ? 'stale' : sql.includes("'sleeping'") ? 'sleeping' : sql.includes("'running'") ? 'running' : row.state; return { rows: [], rowCount: 1 }; }
    if (sql.startsWith('SELECT role')) return { rows: [{ role: 'captain', crew_of: null, engine: {} }] };
    if (sql.startsWith('SELECT count')) return { rows: [{ n: rows.screens.filter((x) => x.computer_id === p[0] && x.state === 'open').length }] };
    if (sql.startsWith('INSERT INTO computer_screens')) { rows.screens.push({ id: p[0], computer_id: p[1], state: 'open' }); return { rows: [], rowCount: 1 }; }
    if (sql.startsWith('UPDATE computer_screens')) { rows.screens.forEach((x) => { if (x.state === 'open') x.state = 'closed'; }); return { rows: [], rowCount: rows.screens.length }; }
    if (sql.startsWith('SELECT * FROM computers WHERE state')) return { rows: rows.computers.filter((x) => x.state === 'running') };
    return { rows: [] };
  } };
  const calls: string[] = []; const state = { exists: false, running: false };
  const driver: ComputerDriver = {
    async inspect() { return { state: !state.exists ? 'missing' : state.running ? 'running' : 'stopped' }; },
    async create() { state.exists = true; calls.push('create'); },
    async start() { state.running = true; calls.push('start'); },
    async stop() { state.running = false; calls.push('stop'); },
    async ensureVolume() { calls.push('volume'); },
    async ensureNetwork() { calls.push('network'); }
  };
  return { rows, db, driver, calls, state };
}

describe('computer lifecycle', () => {
  it('creates wakes and allocates a bounded captain screen', async () => {
    const f = fixture(); const svc = new ComputerService({ pool: f.db, driver: f.driver, maxScreens: 1 });
    const screen = await svc.allocateScreen({ ownerId: 'u', threadId: 'cap', runId: 'run' });
    expect(screen.state).toBe('open'); expect(f.calls).toEqual(['volume', 'network', 'create', 'start']);
    await expect(svc.allocateScreen({ ownerId: 'u', threadId: 'cap', runId: 'run2' })).rejects.toThrow('screen-limit');
  });
  it('wakes an existing sleeping computer without recreating it', async () => {
    const f = fixture(); const svc = new ComputerService({ pool: f.db, driver: f.driver });
    await svc.wake('u'); f.calls.length = 0; f.state.running = false; f.rows.computers[0].state = 'sleeping';
    const out = await svc.wake('u'); expect(out.state).toBe('running'); expect(f.calls).toEqual(['volume', 'network', 'start']);
  });
  it('closes run screens and reconciles missing containers stale', async () => {
    const f = fixture(); const svc = new ComputerService({ pool: f.db, driver: f.driver });
    const s = await svc.allocateScreen({ ownerId: 'u', threadId: 'cap', runId: 'run' });
    expect(await svc.closeRunScreens(s.runId)).toBe(1);
    f.state.exists = false; f.state.running = false;
    const c = await svc.reconcile(await svc.ensure('u')); expect(c.state).toBe('stale');
  });
});
