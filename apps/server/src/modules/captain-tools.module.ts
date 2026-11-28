import pg from 'pg';
import { RunTokenService } from '../captain/tools/tokens.js';
import { setRunTokenService } from '../captain/tools/registry.js';
import { CaptainToolService } from '../captain/tools/service.js';
import { createCaptainToolsServer } from '../captain/tools/http.js';
import { MemoryV2Service } from '../memory-v2/index.js';
import { SkillCaptureService } from '../skill-capture/index.js';
import { DriveStore } from '../drive-core/store.js';
import { SkillStore } from '../skills/store.js';
import { defaultRunner } from '../routes/threads.route.js';
import { onAfterRun, onBeforePrompt } from '../runner/runner.js';
import { environmentStore } from '../environments/store.js';
import { mcpStore } from '../mcp/store.js';
import { subagentCore } from '../subagent-core/store.js';
import { modelsCatalogStore } from '../models-catalog/store.js';
export default { name:'captain-tools', async start(){
 if(process.env.FLOTILLA_CAPTAIN_TOOLS==='0')return async()=>undefined;
 const tokens=new RunTokenService();setRunTokenService(tokens);
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'});
 const service=new CaptainToolService({pool,tokens,runner:defaultRunner(),environments:environmentStore(),mcp:mcpStore(),subagents:subagentCore(),resolveEngine:(user,engine)=>modelsCatalogStore().resolve(user,engine)});
 const memory=new MemoryV2Service({pool,tokens});
 const dburl=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla';
 const skillCapture=new SkillCaptureService({pool,tokens,drive:new DriveStore(dburl),skills:new SkillStore(dburl)});
 const server=createCaptainToolsServer(service,{memory,skills:skillCapture});server.listen(8082);
 const offPrompt=onBeforePrompt(async (input)=>{
  if(input.thread.role!=='captain')return input.prompt;
  await skillCapture.syncApprovals(String(input.thread.owner_id)).catch(()=>({mounted:[],denied:[]}));
  const captain=await memory.list({scope:'captain',subjectId:String(input.thread.id),captainId:String(input.thread.id),query:input.text});
  const shared=input.thread.visibility==='shared'?{items:[]}:await memory.list({scope:'user',subjectId:String(input.thread.owner_id),query:input.text});
  const items=[...captain.items,...shared.items];
  if(!items.length)return input.prompt;
  return `${input.prompt}\n\nCaptain memory (${captain.warning}):\n${items.map((x)=>`- [${x.kind}] ${x.text}`).join('\n')}`;
 });
 const offAfter=onAfterRun(async (input)=>{
  if(input.thread.role!=='captain'||!['completed','failed','cancelled','paused_budget','run_out'].includes(input.state))return;
  await memory.worklog({userId:String(input.thread.owner_id),captainId:String(input.thread.id),runId:input.runId,title:String(input.thread.title??'Captain run'),outcome:input.state});
 });
 return async()=>{offPrompt();offAfter();setRunTokenService(null);server.close();await service.deps.pool.end().catch(()=>undefined)};
}};
