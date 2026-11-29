import { createServer, type Server } from 'node:http';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { migrate } from '../db/migrate.js';
import { handleAgentTool } from '../agent-tools/index.js';
import { CaptainToolService } from '../captain/tools/service.js';
import { RunTokenService } from '../captain/tools/tokens.js';
import { McpStore } from '../mcp/store.js';
import { parseServerInput } from '../mcp/types.js';
import { MarketplaceConnector, PaperConnector, VercelConnector, WebRetrievalConnector, orderPreviewUrls } from './index.js';

const exec=promisify(execFile);let container='';let pool:pg.Pool;let server:Server;let base='';let dburl='';const calls:Record<string,any>[]=[];let paper={id:'design-1',content:'# Design\ninitial',revision:1};
async function body(req:any){let s='';for await(const c of req)s+=c;return s?JSON.parse(s):{}}
beforeAll(async()=>{
 container=(await exec('docker',['run','-d','--rm','-p','127.0.0.1::5432','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:16'])).stdout.trim();const port=(await exec('docker',['port',container,'5432/tcp'])).stdout.trim().split(':').pop();const url=`postgres://postgres@127.0.0.1:${port}/postgres`;dburl=url;
 let ready=false;for(let i=0;i<80&&!ready;i++){try{const c=new pg.Client({connectionString:url});await c.connect();await c.query('SELECT 1');await c.end();ready=true}catch{await new Promise(r=>setTimeout(r,250))}}
 await migrate(url);pool=new pg.Pool({connectionString:url});await pool.query(`INSERT INTO users (id,email,role) VALUES ('usr_conn','conn@example.invalid','member'),('usr_other','other@example.invalid','member')`);
 await pool.query(`INSERT INTO threads (id,code,role,owner_id,title,status,engine,budget,spent) VALUES ('thr_conn','FLO-CONN','thread','usr_conn','connector test','idle','{}','{}','{}')`);
 server=createServer(async(req,res)=>{const u=new URL(req.url??'', 'http://x');const send=(x:any,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(x))};
  if(u.pathname==='/comments')return send({items:[{body:'Preview ready at https://feature-branch-app.vercel.app\nFallback https://app-git-feature-acme.vercel.app'}]});
  if(u.pathname==='/deployments')return send({items:[{url:'https://app-abc123.vercel.app',alias:['https://feature-branch-app.vercel.app']}]});
  if(u.pathname==='/mcp'){const b=await body(req);const result=(x:any)=>send({jsonrpc:'2.0',id:b.id,result:x});
   if(b.method==='initialize'){calls.push({initialize:true,plugin:b.params.plugin});return result({protocolVersion:'2025-03-26'})}
   if(req.headers.authorization!=='Bearer paper-key')return send({jsonrpc:'2.0',id:b.id,error:{code:-32600,message:'unauthorized connector'}});
   const fileId=String(b.params.arguments?.fileId??'design-1');const requiredUser=fileId==='design-2'?'usr_other':'usr_conn';
   if(b.params.userId!==requiredUser)return send({jsonrpc:'2.0',id:b.id,error:{code:-32001,message:'design access denied'}});
   if(b.method==='tools/call'&&b.params.name==='paper_read')return result(fileId==='design-2'?{id:'design-2',content:'recipient design'}:paper);
   if(b.method==='tools/call'&&b.params.name==='paper_edit'){const a=b.params.arguments;paper={...paper,content:a.mode==='append'?paper.content+a.content:a.content,revision:paper.revision+1};return result(paper)}
   return send({jsonrpc:'2.0',id:b.id,error:{code:-32601,message:'unknown tool'}})}
  if(u.pathname==='/search'){calls.push({path:'search',auth:req.headers.authorization,body:await body(req)});return send({results:[{title:'Result',url:'https://example.invalid/a',snippet:'snippet'}]})}
  if(u.pathname==='/retrieve'){calls.push({path:'retrieve',auth:req.headers.authorization,body:await body(req)});return send({title:'Retrieved',url:'https://example.invalid/a',content:'full content'})}
  res.writeHead(404).end()});
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));base=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
},30_000);
afterAll(async()=>{server?.close();await pool?.end();if(container)spawn('sh',['-c',`sleep 3; docker rm -f ${container}`],{detached:true,stdio:'ignore'}).unref()});
it('CAPY-422/424/425/426: connector fixtures drive previews, Paper tools, marketplace install, and web retrieval',async()=>{
 const previews=await new VercelConnector(base,'secret').previews('app',12);
 expect(previews.map((x)=>[x.kind,x.url])).toEqual([['branch-alias','https://feature-branch-app.vercel.app'],['branch-alias','https://app-git-feature-acme.vercel.app'],['deployment','https://app-abc123.vercel.app']]);
 expect(orderPreviewUrls({comments:[],deployments:[{url:'https://d.vercel.app',alias:['https://b.vercel.app']}]}).map((x)=>x.kind)).toEqual(['branch-alias','deployment']);
 const paperConn=new PaperConnector(base,'paper-key');const web=new WebRetrievalConnector([{provider:'firecrawl',baseUrl:base,apiKey:'fire-key'},{provider:'exa',baseUrl:base,apiKey:'exa-key'}]);
 const deps={runner:{createThread:async()=>({}),message:async()=>({})},connectors:{paper:paperConn,web}} as never;
 const self={id:'thr_conn',owner_id:'usr_conn',role:'thread',parent_id:null,project_id:null,engine:{}};
 const read=await handleAgentTool(self,'thr_conn','paper.read',{fileId:'design-1'},deps,async()=>({rows:[]}));expect(read.result).toMatchObject({id:'design-1',content:expect.stringContaining('initial')});
 const edit=await handleAgentTool(self,'thr_conn','paper.edit',{fileId:'design-1',content:'\nedited',mode:'append'},deps,async()=>({rows:[]}));expect(edit.result).toMatchObject({revision:2,content:expect.stringContaining('edited')});
 await expect(handleAgentTool(self,'thr_conn','paper.edit',{fileId:'design-1'},deps,async()=>({rows:[]}))).rejects.toMatchObject({kind:'ValidationFailed'});
 await expect(handleAgentTool(self,'thr_conn','paper.edit',{fileId:'design-1',content:'x',mode:'overwrite'},deps,async()=>({rows:[]}))).rejects.toMatchObject({kind:'ValidationFailed'});
 await expect(handleAgentTool({...self,owner_id:'usr_other'},'thr_conn','paper.read',{fileId:'design-1'},deps,async()=>({rows:[]}))).rejects.toMatchObject({kind:'ValidationFailed',message:'design access denied'});
 const tokens=new RunTokenService();const issued=tokens.issue('run_transfer','thr_conn','usr_conn');await pool.query(`UPDATE threads SET owner_id='usr_other' WHERE id='thr_conn'`);
 const captainTools=new CaptainToolService({pool,tokens,runner:{createThread:async()=>({}),message:async()=>({})},connectors:{paper:paperConn}} as never);
 const transferred=await captainTools.call(issued.token,'paper.read',{fileId:'design-2'});expect(transferred.status).toBe(400);expect((transferred.body as any).error).toBe('design access denied');
 await pool.query(`UPDATE threads SET owner_id='usr_conn' WHERE id='thr_conn'`);
 const catalog=[{key:'clickstack',name:'ClickStack',description:'analytics',server:{url:'http://clickstack.invalid'}},{key:'supermemory',name:'Supermemory',description:'memory',server:{url:'http://supermemory.invalid'}},{key:'keiki',name:'Keiki',description:'care',server:{url:'http://keiki.invalid'}}];
 const market=new MarketplaceConnector(pool,catalog,base);expect(market.list().map((x)=>x.name)).toEqual(['ClickStack','Supermemory','Keiki']);
 const firstInstall=await market.install('usr_conn','clickstack');expect(firstInstall).toMatchObject({key:'clickstack',installed:true});
 expect((await market.install('usr_conn','clickstack')).id).toBe(firstInstall.id);expect(calls.find((x)=>x.initialize)).toMatchObject({plugin:{name:'ClickStack',server:{url:'http://clickstack.invalid'}}});
 expect((await pool.query('SELECT plugin_key FROM marketplace_installations WHERE user_id=$1',['usr_conn'])).rows).toEqual([{plugin_key:'clickstack'}]);
 const mcp=new McpStore(dburl);const prepared=await mcp.prepare('thr_conn',{});await mcp.pool.end();expect((prepared!.config.mcpServers as any)['marketplace-clickstack']).toMatchObject({type:'http',url:'http://clickstack.invalid'});
 expect(()=>parseServerInput({key:'marketplace-clickstack',transport:'http',url:'https://example.invalid'})).toThrow('reserved for installed marketplace plugins');
 const search=await handleAgentTool(self,'thr_conn','web.search',{provider:'firecrawl',query:'flotilla'},deps,async()=>({rows:[]}));expect(search.result).toEqual([{title:'Result',url:'https://example.invalid/a',snippet:'snippet'}]);expect(calls.find((x)=>x.path==='search')).toMatchObject({auth:'Bearer fire-key',body:{query:'flotilla'}});
 await expect(web.retrieve('exa','https://example.invalid/a')).resolves.toMatchObject({title:'Retrieved',content:'full content'});
 await expect(new WebRetrievalConnector([{provider:'firecrawl',baseUrl:base}]).search('firecrawl','x')).rejects.toMatchObject({kind:'ValidationFailed',message:'firecrawl API key is not configured'});
},30_000);
