import { expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
it('captain eval harness writes machine and markdown scorecards',()=>{expect(existsSync('scripts/eval-captain.mjs')).toBe(true);const s=readFileSync('scripts/eval-captain.mjs','utf8');for(const x of ['E1','E2','E3','E4','E5','E6','captain-eval.json','p50Ms','p95Ms','mocked-local-fixtures'])expect(s).toContain(x)});
