export type TimingSample = { wallMs: number; toolCalls: number; modelTurns: number; coldStartMs?: number; warmWakeMs?: number };
export type TimingMetrics = { count: number; wallMs: number; toolCalls: number; modelTurns: number; coldStartMs: number; warmWakeMs: number; p50Ms: number; p95Ms: number };
export function percentile(values: number[], p: number): number { if (!values.length) return 0; const xs=[...values].sort((a,b)=>a-b); return xs[Math.min(xs.length-1,Math.ceil(p*xs.length)-1)] ?? 0; }
export function timingMetrics(samples: TimingSample[]): TimingMetrics {
  return { count:samples.length, wallMs:samples.reduce((a,x)=>a+x.wallMs,0), toolCalls:samples.reduce((a,x)=>a+x.toolCalls,0), modelTurns:samples.reduce((a,x)=>a+x.modelTurns,0), coldStartMs:samples.reduce((a,x)=>a+(x.coldStartMs??0),0), warmWakeMs:samples.reduce((a,x)=>a+(x.warmWakeMs??0),0), p50Ms:percentile(samples.map(x=>x.wallMs),.5), p95Ms:percentile(samples.map(x=>x.wallMs),.95) };
}
/** Keep a browser computer warm while work is active and for a bounded idle window afterward. */
export function warmComputerDecision(input: { activeCaptains: number; lastActivityMs: number; nowMs: number; idleWindowMs?: number }): { warm: boolean; reason: string } {
  const idle=input.idleWindowMs??15*60_000;
  if(input.activeCaptains>0)return{warm:true,reason:'captain active'};
  return input.nowMs-input.lastActivityMs<=idle?{warm:true,reason:'idle window'}:{warm:false,reason:'idle window expired'};
}
/** Text snapshots are the default; screenshots are only for explicit visual asks or empty text output. */
export function snapshotMode(input: { askedForScreenshot?: boolean; text: string }): 'text' | 'screenshot' {
  return input.askedForScreenshot||!input.text.trim()?'screenshot':'text';
}
export type CacheEntry<T> = { value: T; atMs: number };
export function cacheLookup<T>(entry: CacheEntry<T>|undefined, nowMs: number, ttlMs: number): { hit: boolean; value?: T } {
  return entry&&nowMs-entry.atMs<=ttlMs?{hit:true,value:entry.value}:{hit:false};
}
export const searchCacheTtlMs=10*60_000;
export type CrewBatchRequest = { title: string; brief: string; budget?: number };
export type CrewBatchPlan<T extends CrewBatchRequest> = { accepted: T[]; rejected: Array<{ request: T; reason: string }> };
export function planCrewBatch<T extends CrewBatchRequest>(requests: T[], input: { active: number; max: number }): CrewBatchPlan<T> {
  const capacity=Math.max(0,input.max-input.active);const accepted=requests.slice(0,capacity);
  return { accepted, rejected:requests.slice(capacity).map((request)=>({request,reason:'kernel crew limit'})) };
}
/** Deterministic low-cost model selection for routine Captain work; exact models are caller-supplied. */
export function routineModel(input: { taskKind: string; defaultModel: string; routineModel?: string | null }): string {
  return ['digest','triage','coalesce','routine-check'].includes(input.taskKind)?(input.routineModel??input.defaultModel):input.defaultModel;
}
