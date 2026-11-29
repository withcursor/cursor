import { randomBytes } from 'node:crypto';
import type pg from 'pg';import type { SlackToolsStore } from '../slack-tools/index.js';
import { ApiFailure } from '../api-platform/types.js';

export type FetchLike = typeof fetch;
export type PreviewUrl = { url: string; kind: 'branch-alias' | 'deployment'; source: 'comment' | 'status' };
export type MarketplacePlugin = { key: string; name: string; description: string; server: { command?: string[]; url?: string; env?: Record<string,string> } };
export type SearchResult = { title: string; url: string; snippet?: string; content?: string };
const id=(p:string)=>`${p}_${randomBytes(8).toString('hex')}`;
const urls=(text:string)=>text.match(/https:\/\/[^\s)>\]]+/g)?.map((x)=>x.replace(/[.,;]+$/,''))??[];
export function orderPreviewUrls(input:{comments:{body:string}[];deployments:{url?:string;alias?:string[]}[]}):PreviewUrl[]{
 const seen=new Set<string>();const out:PreviewUrl[]=[];
 for(const d of input.deployments)for(const u of d.alias??[])if(!seen.has(u)){seen.add(u);out.push({url:u,kind:'branch-alias',source:'status'})}
 for(const c of input.comments)for(const u of urls(c.body))if(!seen.has(u)&&!u.includes('-vercel-')){seen.add(u);out.push({url:u,kind:'branch-alias',source:'comment'})}
 for(const d of input.deployments)if(d.url&&!seen.has(d.url)){seen.add(d.url);out.push({url:d.url,kind:'deployment',source:'status'})}
 for(const c of input.comments)for(const u of urls(c.body))if(!seen.has(u)){seen.add(u);out.push({url:u,kind:'deployment',source:'comment'})}
 return out;
}
export class VercelConnector{
 constructor(readonly baseUrl:string,readonly token='',readonly fetchImpl:FetchLike=fetch){}
 async previews(project:string,pr:number):Promise<PreviewUrl[]>{
  const headers:Record<string,string>=this.token?{authorization:`Bearer ${this.token}`}:{};
  const get=async(path:string)=>{const r=await this.fetchImpl(`${this.baseUrl}${path}`,{headers});if(!r.ok)throw new ApiFailure('ValidationFailed',`Vercel fixture returned ${r.status}`);return r.json() as Promise<any>};
  const [comments,deployments]=await Promise.all([get(`/comments?project=${encodeURIComponent(project)}&pr=${pr}`),get(`/deployments?project=${encodeURIComponent(project)}&pr=${pr}`)]);
  return orderPreviewUrls({comments:comments.items??comments,deployments:deployments.items??deployments});
 }
}
export class PaperConnector{
 constructor(readonly baseUrl:string,readonly token='',readonly fetchImpl:FetchLike=fetch){}
 private seq=0;
 private async rpc<T>(method:string,params:Record<string,unknown>):Promise<T>{
  const headers:Record<string,string>={'content-type':'application/json'};if(this.token)headers.authorization=`Bearer ${this.token}`;
  const r=await this.fetchImpl(`${this.baseUrl}/mcp`,{method:'POST',headers,body:JSON.stringify({jsonrpc:'2.0',id:++this.seq,method,params:{...params,userId:params.userId}})});
  if(!r.ok)throw new ApiFailure('ValidationFailed',`Paper MCP call failed with ${r.status}`);const j=await r.json() as any;if(j.error)throw new ApiFailure('ValidationFailed',String(j.error.message??'Paper MCP error'));return j.result as T;
 }
 async read(fileId:string,userId:string):Promise<{id:string;content:string}>{
  return this.rpc('tools/call',{name:'paper_read',arguments:{fileId},userId});
 }
 async edit(fileId:string,userId:string,input:{content:string;mode?:'replace'|'append'}):Promise<{id:string;content:string;revision:number}>{
  return this.rpc('tools/call',{name:'paper_edit',arguments:{fileId,...input},userId});
 }
}
export function marketplaceCatalog(items:MarketplacePlugin[]):MarketplacePlugin[]{
 const required=['ClickStack','Supermemory','Keiki'];
 return required.map((name)=>{const p=items.find((x)=>x.name===name);if(!p)throw new ApiFailure('ValidationFailed',`marketplace plugin ${name} is missing`);return p});
}
export class MarketplaceConnector{
 constructor(readonly pool:pg.Pool,readonly catalog:MarketplacePlugin[],readonly installBaseUrl:string,readonly fetchImpl:FetchLike=fetch){}
 list():MarketplacePlugin[]{return marketplaceCatalog(this.catalog)}
 async install(userId:string,key:string):Promise<{id:string;key:string;name:string;installed:true}>{
  const p=this.list().find((x)=>x.key===key);if(!p)throw new ApiFailure('NotFound','marketplace plugin not found');
  const r=await this.fetchImpl(`${this.installBaseUrl}/mcp`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'initialize',params:{clientInfo:{name:'flotilla',version:'0'},plugin:p}})});if(!r.ok)throw new ApiFailure('ValidationFailed',`mock MCP install failed with ${r.status}`);const init=await r.json() as any;if(init.error)throw new ApiFailure('ValidationFailed',String(init.error.message??'mock MCP install failed'));
  const installId=id('mpi');
  const [saved]=((await this.pool.query('INSERT INTO marketplace_installations (id,user_id,plugin_key,plugin_name,server) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (user_id,plugin_key) DO UPDATE SET server=$5,plugin_name=$4 RETURNING id',[installId,userId,p.key,p.name,JSON.stringify(p.server)])) as {rows:{id:string}[]}).rows;
  return{id:saved.id,key:p.key,name:p.name,installed:true};
 }
}
export type WebProviderConfig={provider:'firecrawl'|'exa';baseUrl:string;apiKey?:string};
export class WebRetrievalConnector{
 constructor(readonly providers:WebProviderConfig[],readonly fetchImpl:FetchLike=fetch){}
 private provider(name:string){const p=this.providers.find((x)=>x.provider===name);if(!p?.apiKey)throw new ApiFailure('ValidationFailed',`${name} API key is not configured`);return p}
 async search(providerName:'firecrawl'|'exa',query:string):Promise<SearchResult[]>{
  const p=this.provider(providerName);const r=await this.fetchImpl(`${p.baseUrl}/search`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${p.apiKey}`},body:JSON.stringify({query})});if(!r.ok)throw new ApiFailure('ValidationFailed',`${providerName} search failed with ${r.status}`);const j=await r.json() as any;return j.results??[];
 }
 async retrieve(providerName:'firecrawl'|'exa',url:string):Promise<SearchResult>{
  const p=this.provider(providerName);const r=await this.fetchImpl(`${p.baseUrl}/retrieve`,{method:'POST',headers:{'content-type':'application/json',authorization:`Bearer ${p.apiKey}`},body:JSON.stringify({url})});if(!r.ok)throw new ApiFailure('ValidationFailed',`${providerName} retrieval failed with ${r.status}`);return r.json() as Promise<SearchResult>;
 }
}
export type ConnectorToolDeps={paper?:PaperConnector;web?:WebRetrievalConnector;slack?:SlackToolsStore};
export const connectorToolNames=['paper.read','paper.edit','web.search','web.retrieve','slack.read','slack.send','slack.react','slack.listChannels','slack.dmYou','slack.waitReactions','slack.edit','slack.delete','slack.readAsUser','slack.postAgentReply'] as const;
export const connectorToolSchemas:Record<string,unknown>={
 'paper.read':{type:'object',properties:{fileId:{type:'string'}},required:['fileId']},
 'paper.edit':{type:'object',properties:{fileId:{type:'string'},content:{type:'string'},mode:{type:'string',enum:['replace','append']}},required:['fileId','content']},
 'web.search':{type:'object',properties:{provider:{type:'string',enum:['firecrawl','exa']},query:{type:'string'}},required:['provider','query']},
 'web.retrieve':{type:'object',properties:{provider:{type:'string',enum:['firecrawl','exa']},url:{type:'string'}},required:['provider','url']},
 'slack.read':{type:'object',properties:{teamId:{type:'string'},channel:{type:'string'},ts:{type:'string'}},required:['teamId','channel']},
 'slack.send':{type:'object',properties:{teamId:{type:'string'},channel:{type:'string'},threadTs:{type:'string'},text:{type:'string'},files:{type:'array'}},required:['teamId','channel','text']},
 'slack.react':{type:'object',properties:{teamId:{type:'string'},channel:{type:'string'},ts:{type:'string'},name:{type:'string'}},required:['teamId','channel','ts','name']},
 'slack.listChannels':{type:'object',properties:{teamId:{type:'string'}},required:['teamId']},
 'slack.dmYou':{type:'object',properties:{teamId:{type:'string'},user:{type:'string'},text:{type:'string'}},required:['teamId','user','text']},
 'slack.waitReactions':{type:'object',properties:{teamId:{type:'string'},channel:{type:'string'},ts:{type:'string'}},required:['teamId','channel','ts']},
 'slack.edit':{type:'object',properties:{teamId:{type:'string'},channel:{type:'string'},ts:{type:'string'},text:{type:'string'}},required:['teamId','channel','ts','text']},
 'slack.delete':{type:'object',properties:{teamId:{type:'string'},channel:{type:'string'},ts:{type:'string'}},required:['teamId','channel','ts']},
 'slack.readAsUser':{type:'object',properties:{teamId:{type:'string'},threadId:{type:'string'},channelId:{type:'string'},privateChannel:{type:'boolean'}},required:['teamId','threadId','channelId']},
 'slack.postAgentReply':{type:'object',properties:{teamId:{type:'string'},channelId:{type:'string'},threadTs:{type:'string'},text:{type:'string'}},required:['teamId','channelId','threadTs','text']}
};
export async function handleConnectorTool(name:string,args:Record<string,unknown>,deps:ConnectorToolDeps,ownerId?:string):Promise<{handled:boolean;result?:unknown}>{
 if(name==='paper.read'&&deps.paper){if(!ownerId)throw new ApiFailure('ValidationFailed','Paper caller identity is required');return{handled:true,result:await deps.paper.read(String(args.fileId??''),ownerId)}};
 if(name==='paper.edit'&&deps.paper){
  if(!ownerId)throw new ApiFailure('ValidationFailed','Paper caller identity is required');
  if(typeof args.content!=='string')throw new ApiFailure('ValidationFailed','paper.edit content must be a string');
  if(args.mode!==undefined&&args.mode!=='replace'&&args.mode!=='append')throw new ApiFailure('ValidationFailed','paper.edit mode must be replace or append');
  return{handled:true,result:await deps.paper.edit(String(args.fileId??''),ownerId,{content:args.content,mode:(args.mode as 'replace'|'append'|undefined)??'replace'})};
 }
 if(name==='web.search'&&deps.web)return{handled:true,result:await deps.web.search(args.provider==='exa'?'exa':'firecrawl',String(args.query??''))};
 if(name==='web.retrieve'&&deps.web)return{handled:true,result:await deps.web.retrieve(args.provider==='exa'?'exa':'firecrawl',String(args.url??''))};
 if(name.startsWith('slack.')&&deps.slack){
  if(name==='slack.readAsUser'){if(!ownerId)throw new ApiFailure('ValidationFailed','Slack caller identity is required');return{handled:true,result:await deps.slack.readAsUser(ownerId,String(args.teamId??''),String(args.threadId??''),String(args.channelId??''),args.privateChannel!==false)}}
  if(name==='slack.postAgentReply')return{handled:true,result:await deps.slack.postAgentReply(String(args.teamId??''),String(args.channelId??''),String(args.threadTs??''),String(args.text??''),args.botToken==null?undefined:String(args.botToken),ownerId)}
  const tool=name.slice('slack.'.length);return{handled:true,result:await deps.slack.agentTool(tool,{...args,botUserId:String(args.botUserId??''),authorId:String(args.authorId??args.botUserId??'')},ownerId)}
 }
 return{handled:['paper.read','paper.edit','web.search','web.retrieve','slack.read','slack.send','slack.react','slack.listChannels','slack.dmYou','slack.waitReactions','slack.edit','slack.delete','slack.readAsUser','slack.postAgentReply'].includes(name),result:undefined};
}
