import { describe, expect, it } from 'vitest';
import { hasAgentConnection, showFirstRun } from './first-run.js';

describe('first-run empty state', () => {
  it('shows only when there are no threads and no real agent connection', () => {
    expect(showFirstRun(0, [])).toBe(true);
    expect(showFirstRun(0, [{ adapter: 'fake', kind: 'free', status: 'connected' }])).toBe(true);
    expect(showFirstRun(1, [])).toBe(false);
    expect(showFirstRun(0, [{ adapter: 'claude-code', kind: 'subscription', status: 'needs-login' }])).toBe(false);
    expect(showFirstRun(0, [{ adapter: 'codex', kind: 'api-key', status: 'connected' }])).toBe(false);
  });
  it('ignores disabled and failed connections', () => {
    expect(hasAgentConnection([{ adapter: 'claude-code', status: 'failed' }])).toBe(false);
    expect(hasAgentConnection([{ adapter: 'codex', enabled: false }])).toBe(false);
  });
});
