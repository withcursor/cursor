import { describe, expect, it } from 'vitest';
import { ComputerLiveService, credentialPromptDetected, type Queryable } from './index.js';

function fixture() {
  const queries: string[] = []; const events: string[] = []; const inputs: unknown[] = [];
  const pool: Queryable = { async query(sql: string, p: unknown[] = []) {
    queries.push(sql + JSON.stringify(p));
    if (sql.startsWith('SELECT 1 FROM threads')) return { rows: [{ x: 1 }] };
    if (sql.startsWith('SELECT * FROM computer_takeovers')) return { rows: fixtureState.open ? [{ id: 'tko', thread_id: 'cap', run_id: 'run', user_id: 'u' }] : [] };
    if (sql.startsWith('SELECT target_id')) return { rows: [{ target_id: 'target' }] };
    return { rows: [], rowCount: 1 };
  } };
  const fixtureState = { open: false };
  const cdp = { async screenshot() { return 'png'; }, async clickXY(_t: string | null, x: number, y: number) { inputs.push(['click', x, y]); }, async typeText(_t: string | null, text: string) { inputs.push(['type', text]); }, async pressKey() { inputs.push(['key']); }, async scroll() { inputs.push(['scroll']); } };
  const eventStore = { async appendEvents(_threadId: string, evts: Array<Record<string, unknown>>, opts: { apply(tx: Queryable): Promise<void> }) { events.push(evts.map((x) => String(x.kind)).join(',')); await opts.apply(pool); } };
  return { queries, events, inputs, pool, cdp, fixtureState, eventStore };
}
describe('computer live takeover', () => {
  it('persists only start/end markers and locks the run while open', async () => {
    const f = fixture(); const svc = new ComputerLiveService({ pool: f.pool, cdp: f.cdp, events: f.eventStore });
    await svc.start('u', 'cap', 'run'); f.fixtureState.open = true;
    expect(await svc.isLocked('cap', 'run')).toBe(true);
    await svc.end('u', 'cap'); f.fixtureState.open = false;
    expect(f.events.join('\n')).toContain('takeover.started'); expect(f.events.join('\n')).toContain('takeover.ended');
    expect(f.events.join('\n')).not.toContain('password');
  });
  it('forwards secret human input in memory without storing it', async () => {
    const f = fixture(); f.fixtureState.open = true; const svc = new ComputerLiveService({ pool: f.pool, cdp: f.cdp, events: f.eventStore });
    await svc.input('u', 'cap', { type: 'type', text: 'correct horse battery staple' });
    expect(f.inputs).toEqual([['type', 'correct horse battery staple']]);
    expect(f.queries.join('\n')).not.toContain('correct horse battery staple');
  });
  it('refuses a signed-in user who is not the configured computer owner', async () => {
    const f = fixture(); const svc = new ComputerLiveService({ pool: f.pool, cdp: f.cdp, events: f.eventStore, computerOwnerId: 'owner' });
    await expect(svc.frame('other', 'cap')).rejects.toThrow('thread not found');
  });
  it('detects credential and verification fixtures', () => {
    expect(credentialPromptDetected('Enter password / one-time code')).toBe(true);
    expect(credentialPromptDetected('captcha verification')).toBe(true);
    expect(credentialPromptDetected('ordinary text')).toBe(false);
  });
});
