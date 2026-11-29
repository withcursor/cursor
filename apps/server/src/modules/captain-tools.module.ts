import pg from 'pg';
import Docker from 'dockerode';
import { RunTokenService } from '../captain/tools/tokens.js';
import { setRunTokenService } from '../captain/tools/registry.js';
import { CaptainToolService } from '../captain/tools/service.js';
import { createCaptainToolsServer } from '../captain/tools/http.js';
import { MemoryV2Service } from '../memory-v2/index.js';
import { SkillCaptureService } from '../skill-capture/index.js';
import { DriveStore } from '../drive-core/store.js';
import { SkillStore } from '../skills/store.js';
import { ComputerService, DockerComputerDriver } from '../computer/index.js';
import { ActionGateService } from '../action-gate/index.js';
import { CdpWebSocketDriver, ComputerProxyService } from '../computer-proxy/index.js';
import { ComputerLiveService } from '../computer-live/index.js';
import { defaultRunner } from '../routes/threads.route.js';
import { onAfterRun, onBeforePrompt } from '../runner/runner.js';
import { environmentStore } from '../environments/store.js';
import { mcpStore } from '../mcp/store.js';
import { subagentCore } from '../subagent-core/store.js';
import { modelsCatalogStore } from '../models-catalog/store.js';
import { playbookPromptPrefix } from '../captain-playbook/index.js';
import { PaperConnector, WebRetrievalConnector, type WebProviderConfig } from '../connectors/index.js';
import { slackToolsStore } from '../routes/slack-tools.route.js';

export default { name:'captain-tools', async start(){
 if(process.env.FLOTILLA_CAPTAIN_TOOLS==='0')return async()=>undefined;
 const tokens=new RunTokenService();setRunTokenService(tokens);
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla'});
 const providers:WebProviderConfig[]=['firecrawl','exa'].map((provider)=>({provider:provider as 'firecrawl'|'exa',baseUrl:process.env[`FLOTILLA_${provider.toUpperCase()}_URL`]??'',apiKey:process.env[`FLOTILLA_${provider.toUpperCase()}_API_KEY`]})).filter((x)=>x.baseUrl);
 const connectors={slack:slackToolsStore(),...(process.env.FLOTILLA_PAPER_MCP_URL?{paper:new PaperConnector(process.env.FLOTILLA_PAPER_MCP_URL,process.env.FLOTILLA_PAPER_TOKEN??'')}:{}),...(providers.length?{web:new WebRetrievalConnector(providers)}:{})};
 const service=new CaptainToolService({pool,tokens,runner:defaultRunner(),environments:environmentStore(),mcp:mcpStore(),subagents:subagentCore(),resolveEngine:(user,engine)=>modelsCatalogStore().resolve(user,engine),connectors});
 const memory=new MemoryV2Service({pool,tokens});
 const dburl=process.env.DATABASE_URL??'postgres://postgres@postgres:5432/flotilla';
 const skillCapture=new SkillCaptureService({pool,tokens,drive:new DriveStore(dburl),skills:new SkillStore(dburl)});
 const endpoints:Record<string,{call(token:string|undefined,name:string,args:Record<string,unknown>):Promise<{status:number;body:unknown}>;tools?():Array<{name:string;description:string;inputSchema:unknown}>}>={memory,skills:skillCapture};
 let computerProxy:ComputerProxyService|undefined;let computerSvc:ComputerService|undefined;
 if(process.env.FLOTILLA_COMPUTER_CDP_URL&&process.env.FLOTILLA_COMPUTER_OWNER_ID){computerSvc=new ComputerService({pool,driver:new DockerComputerDriver(new Docker())});const cdp=new CdpWebSocketDriver(process.env.FLOTILLA_COMPUTER_CDP_URL);const live=new ComputerLiveService({pool,cdp,events:defaultRunner().deps.store as never,computerOwnerId:process.env.FLOTILLA_COMPUTER_OWNER_ID});computerProxy=new ComputerProxyService({tokens,computer:computerSvc,gate:new ActionGateService(pool),cdp,ownerId:process.env.FLOTILLA_COMPUTER_OWNER_ID,takeoverLock:{isLocked:(threadId,runId)=>live.isLocked(threadId,runId)}});endpoints.computer=computerProxy}
 const server=createCaptainToolsServer(service,endpoints);server.listen(8082);
 const offPrompt=onBeforePrompt(async (input)=>{
  const isCaptain=input.thread.role==='captain';const isCrew=Boolean(input.thread.crew_of);
  if(!isCaptain&&!isCrew)return input.prompt;
  let prompt=`${input.prompt}${playbookPromptPrefix()}`;
  if(!isCaptain)return prompt;
  await skillCapture.syncApprovals(String(input.thread.owner_id)).catch(()=>({mounted:[],denied:[]}));
  const captain=await memory.list({scope:'captain',subjectId:String(input.thread.id),captainId:String(input.thread.id),query:input.text});
  const shared=input.thread.visibility==='shared'?{items:[]}:await memory.list({scope:'user',subjectId:String(input.thread.owner_id),query:input.text});
  const items=[...captain.items,...shared.items];
  if(!items.length)return prompt;
  return `${prompt}\n\nCaptain memory (${captain.warning}):\n${items.map((x)=>`- [${x.kind}] ${x.text}`).join('\n')}`;
 });
 const offAfter=onAfterRun(async (input)=>{
  if(input.thread.role!=='captain'||!['completed','failed','cancelled','paused_budget','run_out'].includes(input.state))return;
  await memory.worklog({userId:String(input.thread.owner_id),captainId:String(input.thread.id),runId:input.runId,title:String(input.thread.title??'Captain run'),outcome:input.state});
  if(computerProxy)await computerProxy.endRun(input.runId).catch(()=>undefined);
  if(computerSvc)await computerSvc.closeRunScreens(input.runId).catch(()=>0);
 });
 return async()=>{offPrompt();offAfter();setRunTokenService(null);server.close();await service.deps.pool.end().catch(()=>undefined)};
}};
