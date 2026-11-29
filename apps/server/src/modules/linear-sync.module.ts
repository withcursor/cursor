import{onAfterRun}from'../runner/runner.js';import{linearSyncStore}from'../routes/linear-sync.route.js';
export default{name:'linear-sync',async start(){const off=onAfterRun(async({thread,state,runId})=>{await linearSyncStore().progress(String(thread.id),state==='completed'?'response':'progress',`Run ${runId} ${state}`).catch(()=>undefined)});return async()=>{off()}}};
