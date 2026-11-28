import { describe, expect, it } from 'vitest';
import { computeDriverVerbs, routeForThread } from './index.js';

describe('compute seam', () => {
  it('exposes each ComputeDriver verb exactly once', () => {
    expect(computeDriverVerbs).toEqual(['capacity','create','start','stop','snapshot','restore','recreate','destroy','transport','cdpEndpoint']);
    expect(new Set(computeDriverVerbs).size).toBe(10);
  });
  it('keeps default routing off and maps isolated captain/crew workspaces explicitly', () => {
    expect(routeForThread({captainId:'cap',threadId:'t'})).toMatchObject({mode:'off',workspacePath:'/workspace'});
    expect(routeForThread({captainId:'cap',crewOf:'cap',threadId:'crew/1',mode:'isolated',computerId:'cmp'})).toMatchObject({captainId:'cap',computerId:'cmp',workspacePath:'/home/agent/workspaces/cap/crew-1',linuxUser:'agent'});
  });
});
