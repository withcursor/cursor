import { createServer } from 'node:http';
import type { CaptainToolService } from './service.js';
import { agentToolNames, agentToolSchemas } from '../../agent-tools/index.js';
export type McpEndpoint = { call(token: string | undefined, name: string, args: Record<string, unknown>): Promise<{ status: number; body: unknown }>; tools?(): Array<{ name: string; description: string; inputSchema: Record<string, unknown> }> };
export function createCaptainToolsServer(service: CaptainToolService, endpoints: Record<string, McpEndpoint> = {}) {
  return createServer((req, res) => { void (async () => {
    const path = req.url ?? '';
    const endpoint = path.startsWith('/mcp/captain') ? service : Object.entries(endpoints).find(([name]) => path.startsWith(`/mcp/${name}`))?.[1];
    if (!endpoint) { res.writeHead(404); res.end(); return; }
    if (req.method !== 'POST') { res.writeHead(405); res.end(); return; }
    const auth = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : undefined;
    if (!auth) { res.writeHead(401); res.end(); return; }
    let raw = ''; let tooLarge = false;
    try { for await (const x of req) { raw += x; if (raw.length > 64 * 1024) { tooLarge = true; break; } } } catch { res.writeHead(400); res.end(); return; }
    if (tooLarge) { res.writeHead(413); res.end(); return; }
    try {
      const rpc = JSON.parse(raw || '{}') as { method?: string; params?: { name?: string; arguments?: Record<string, unknown> }; id?: unknown };
      if (rpc.method === 'initialize') { res.writeHead(200,{'content-type':'application/json'}); res.end(JSON.stringify({jsonrpc:'2.0',id:rpc.id,result:{protocolVersion:'2024-11-05',capabilities:{tools:{}},serverInfo:{name:'flotilla-captain',version:'0.1'}}})); return; }
      if (rpc.method === 'notifications/initialized') { res.writeHead(202); res.end(); return; }
      if (rpc.method === 'tools/list' && endpoint !== service) { const tools=(endpoint as McpEndpoint).tools?.() ?? ['memory.save','memory.list','memory.forget'].map((name)=>({name,description:name,inputSchema:{type:'object',properties:{}}})); res.writeHead(200,{'content-type':'application/json'}); res.end(JSON.stringify({jsonrpc:'2.0',id:rpc.id,result:{tools}})); return; }
      if (rpc.method === 'tools/list') { const issue={type:'object',properties:{title:{type:'string'},body:{type:'string'},assigneeId:{type:'string'},labelIds:{type:'array',items:{type:'string'}},dueDate:{type:'string'}}};const schemas:Record<string,unknown>={...agentToolSchemas,'issue.file':{...issue,required:['title']},'issue.update':{...issue,properties:{...issue.properties,issueId:{type:'string'},stateId:{type:'string'}},required:['issueId']},'issue.close':{type:'object',properties:{issueId:{type:'string'}},required:['issueId']}};const tools=['issue.file','issue.update','issue.close',...agentToolNames,'crew.start','crew.message','crew.release','digest.write','ask.human'].map((name)=>({name,description:name,inputSchema:schemas[name]??{type:'object',properties:{}}})); res.writeHead(200,{'content-type':'application/json'}); res.end(JSON.stringify({jsonrpc:'2.0',id:rpc.id,result:{tools}})); return; }
      if (rpc.method !== 'tools/call') { res.writeHead(400); res.end(); return; }
      const out = await endpoint.call(auth, String(rpc.params?.name ?? ''), rpc.params?.arguments ?? {});
      if(out.status===401){res.writeHead(401,{'content-type':'application/json'});res.end(JSON.stringify(out.body));return} res.writeHead(200,{'content-type':'application/json'}); res.end(JSON.stringify(out.status===200?{jsonrpc:'2.0',id:rpc.id,result:(out.body as {content?: unknown})?.content?out.body:{content:[{type:'text',text:JSON.stringify(out.body)}]}}:{jsonrpc:'2.0',id:rpc.id,result:{content:[{type:'text',text:JSON.stringify(out.body)}],isError:true}}));
    } catch { res.writeHead(500); res.end(); }
  })(); });
}
