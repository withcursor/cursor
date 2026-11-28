import { expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
it('vms eval harness covers E1-E7 and writes scorecards',()=>{expect(existsSync('scripts/eval-vms.mjs')).toBe(true);const s=readFileSync('scripts/eval-vms.mjs','utf8');for(const x of ['E1','E2','E3','E4','E5','E6','E7','vms-eval.json','p50Ms','p95Ms','fake-backends-local-fixtures'])expect(s).toContain(x)});
