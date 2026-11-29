import { execFile, execFileSync, spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { migrate } from '../db/migrate.js';
import { DependencyReaderService } from './index.js';

const exec=promisify(execFile);let container='';let pool:pg.Pool;let service:DependencyReaderService;let server:Server;let port=0;let root='';
function git(args:string[],cwd:string,env:Record<string,string>={}){return execFileSync('git',args,{cwd,env:{...process.env,GIT_TERMINAL_PROMPT:'0',...env},stdio:['pipe','pipe','pipe']}).toString()}
async function gitAsync(args:string[],cwd:string){return (await exec('git',args,{cwd,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}})).stdout}
async function backend(req:any,res:any){
 const u=new URL(req.url??'','http://x');const m=u.pathname.match(/^\/([^/]+\/[^/]+?\.git)(\/.*)?$/);if(!m){res.writeHead(404).end();return}
 const repo=m[1].replace(/\.git$/,'');const serviceName=u.searchParams.get('service')??(u.pathname.endsWith('/git-receive-pack')?'git-receive-pack':'git-upload-pack');const op=serviceName==='git-receive-pack'?'write':'read';
 const auth=Buffer.from(String(req.headers.authorization??'').replace(/^Basic /i,''),'base64').toString();const token=auth.includes(':')?auth.split(':')[1]||auth.split(':')[0]:auth;
 if(!token){res.writeHead(401,{'www-authenticate':'Basic realm="dependency-reader"'}).end('authentication required');return}
 if(!(await service.authorize(token,repo,op))){res.writeHead(403).end('refused');return}
 const child=spawn('/usr/lib/git-core/git-http-backend',[],{env:{...process.env,GIT_PROJECT_ROOT:root,GIT_HTTP_EXPORT_ALL:'1',PATH_INFO:`/${m[1]}${m[2]??''}`,REQUEST_METHOD:req.method,QUERY_STRING:u.search.slice(1),CONTENT_TYPE:String(req.headers['content-type']??''),REMOTE_USER:'dependency-reader'}});
 req.pipe(child.stdin);const chunks:Buffer[]=[];child.stdout.on('data',(c)=>chunks.push(c));child.on('close',()=>{const out=Buffer.concat(chunks);const cut=out.indexOf('\r\n\r\n')>=0?out.indexOf('\r\n\r\n'):out.indexOf('\n\n');const head=out.subarray(0,cut).toString();const body=out.subarray(cut+(out.indexOf('\r\n\r\n')>=0?4:2));const headers:Record<string,string>={};let status=200;for(const line of head.split(/\r?\n/)){const at=line.indexOf(':');if(at<0)continue;const k=line.slice(0,at).trim().toLowerCase();const v=line.slice(at+1).trim();if(k==='status')status=Number(v.split(' ')[0]);else headers[k]=v}res.writeHead(status,headers);res.end(body)});
}
beforeAll(async()=>{
 container=(await exec('docker',['run','-d','--rm','-p','127.0.0.1::5432','-e','POSTGRES_HOST_AUTH_METHOD=trust','postgres:16'])).stdout.trim();const p=(await exec('docker',['port',container,'5432/tcp'])).stdout.trim().split(':').pop();const url=`postgres://postgres@127.0.0.1:${p}/postgres`;
 let ready=false;for(let i=0;i<80&&!ready;i++){try{const c=new pg.Client({connectionString:url});await c.connect();await c.query('SELECT 1');await c.end();ready=true}catch{await new Promise(r=>setTimeout(r,250))}}
 await migrate(url);pool=new pg.Pool({connectionString:url});await pool.query(`INSERT INTO users (id,email,role) VALUES ('usr_dep','dep@example.invalid','member')`);service=new DependencyReaderService(pool);
 root=mkdtempSync(join(tmpdir(),'dep-root-'));const seed=mkdtempSync(join(tmpdir(),'dep-seed-'));git(['init'],seed);git(['config','user.email','dep@example.invalid'],seed);git(['config','user.name','Dep'],seed);writeFileSync(join(seed,'dep.txt'),'dependency\n');git(['add','dep.txt'],seed);git(['commit','-m','dep'],seed);mkdirSync(join(root,'acme'),{recursive:true});git(['clone','--bare',seed,join(root,'acme','dep.git')],seed);
 server=createServer((q,s)=>void backend(q,s));await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));port=(server.address() as {port:number}).port;
},30_000);
afterAll(async()=>{server?.close();await pool?.end();if(container)spawn('sh',['-c',`sleep 3; docker rm -f ${container}`],{detached:true,stdio:'ignore'}).unref()});
it('CAPY-404: read-only dependency credential clones a listed private repo and refuses push or unlisted repos',async()=>{
 const cred=await service.issue('usr_dep','reader',['acme/dep']);expect(cred.token).toMatch(/^fldr_/);expect(cred.readOnly).toBe(true);
 expect(await service.authorize(cred.token,'acme/dep','read')).toBe(true);expect(await service.authorize(cred.token,'acme/dep','write')).toBe(false);expect(await service.authorize(cred.token,'acme/other','read')).toBe(false);
 const parent=mkdtempSync(join(tmpdir(),'dep-clone-'));const url=`http://dep:${cred.token}@127.0.0.1:${port}/acme/dep.git`;await gitAsync(['clone',url,'work'],parent);expect(readFileSync(join(parent,'work','dep.txt'),'utf8')).toBe('dependency\n');
 writeFileSync(join(parent,'work','dep.txt'),'changed\n');git(['add','dep.txt'],join(parent,'work'));git(['-c','user.email=dep@example.invalid','-c','user.name=Dep','commit','-m','change'],join(parent,'work'));await expect(gitAsync(['push'],join(parent,'work'))).rejects.toThrow();
 await expect(gitAsync(['clone',`http://dep:${cred.token}@127.0.0.1:${port}/acme/other.git`,'other'],parent)).rejects.toThrow();
 const rows=await pool.query('SELECT token_hash FROM dependency_reader_credentials');expect(rows.rows[0].token_hash).not.toBe(cred.token);
},30_000);
