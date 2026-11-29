import { execFile } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join,resolve,sep } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import { ApiFailure } from '../api-platform/types.js';

export type MergeInput={repo:string;number:number;userId:string;bypass:boolean};
export type StackPull={repo:string;number:number;baseBranch:string;headBranch:string};
export type StackPosition={number:number;position:number;size:number;bottom:number};
export type DeployComment={author:string;body:string};
export type PreviewChip={label:string;url:string};
export type LocalPrState='draft'|'open'|'closed'|'merged';
export type LocalPrAction='ready'|'draft'|'close'|'reopen'|'merge';
export type GitRunner=(args:string[],cwd:string)=>Promise<string>;
export type PrAdvancedGateway={
 mergePermission(repo:string,userId:string):Promise<{bypass:boolean}>;
 merge(input:MergeInput):Promise<unknown>;
 pulls(repo:string):Promise<StackPull[]>;
 checkoutFork(input:{repo:string;number:number;forkUrl:string;headBranch?:string}):Promise<{branch:string;remote:string}>;
 push(input:{repo:string;sourceBranch:string;branch:string;forkRemote:string}):Promise<{remote:string;branch:string}>;
 addLabel(input:{repo:string;number:number;label:string;userId:string}):Promise<unknown>;
 removeLabel(input:{repo:string;number:number;label:string;userId:string}):Promise<unknown>;
 comments(repo:string,number:number):Promise<DeployComment[]>;
 localAction(input:{repo:string;number:number;action:LocalPrAction;userId:string}):Promise<{state:LocalPrState}>;
 localDiff?(repo:string,number:number,userId:string):Promise<string>;
};
const exec=promisify(execFile);
const repo=(x:string)=>{if(!/^[\w.-]+\/[\w.-]+$/.test(x))throw new ApiFailure('ValidationFailed','repo must be owner/name');return x};
const label=(x:string)=>{const v=x.trim();if(!v||v.length>100)throw new ApiFailure('ValidationFailed','label is required');return v};
const branch=(x:string,name='branch')=>{if(!/^[\w][\w./-]{0,160}$/.test(x)||x.includes('..')||x.endsWith('/')||x.includes('@{'))throw new ApiFailure('ValidationFailed',`invalid ${name}`);return x};
export function stackPositions(pulls:StackPull[]):Map<number,StackPosition>{const out=new Map<number,StackPosition>();for(const root of pulls.filter(p=>!pulls.some(x=>x.headBranch===p.baseBranch))){const chain=[root];let cur=root;for(;;){const next=pulls.find(x=>x.baseBranch===cur.headBranch&&!chain.some(y=>y.number===x.number));if(!next)break;chain.push(next);cur=next}chain.forEach((p,i)=>out.set(p.number,{number:p.number,position:i+1,size:chain.length,bottom:chain[0].number}))}for(const p of pulls)if(!out.has(p.number))out.set(p.number,{number:p.number,position:1,size:1,bottom:p.number});return out}
export function previewChips(comments:DeployComment[]):PreviewChip[]{const out:PreviewChip[]=[];for(const c of comments){const url=/https?:\/\/[^\s)\]]+/.exec(c.body)?.[0];if(!url)continue;const lower=`${c.author} ${c.body}`.toLowerCase();const kind=lower.includes('vercel')?'Vercel':lower.includes('cloudflare')?'Cloudflare':lower.includes('deploy')||lower.includes('preview')?'Preview':'';if(kind&&!out.some(x=>x.url===url))out.push({label:kind,url})}return out}
export function localTransition(state:LocalPrState,action:LocalPrAction):LocalPrState{if(action==='ready'&&state==='draft')return'open';if(action==='draft'&&state==='open')return'draft';if(action==='close'&&(state==='open'||state==='draft'))return'closed';if(action==='reopen'&&state==='closed')return'open';if(action==='merge'&&state==='open')return'merged';throw new ApiFailure('Conflict',`cannot ${action} a ${state} local pull request`)}
export class PrAdvancedService{
 constructor(readonly gateway:PrAdvancedGateway){}
 async forceMerge(repoName:string,number:number,userId:string){repoName=repo(repoName);const p=await this.gateway.mergePermission(repoName,userId);if(!p.bypass)throw new ApiFailure('Forbidden','force merge requires bypass permission');await this.gateway.merge({repo:repoName,number,userId,bypass:true});return{ok:true}}
 async mergeStack(repoName:string,number:number,userId:string){repoName=repo(repoName);const positions=stackPositions(await this.gateway.pulls(repoName));const pos=positions.get(number);if(!pos||pos.position!==1)throw new ApiFailure('Conflict','stacked pull requests merge from the bottom only');await this.gateway.merge({repo:repoName,number:pos.bottom,userId,bypass:false});return{ok:true,merged:pos.bottom,chip:`${pos.position}/${pos.size}`}}
 async checkoutFork(repoName:string,number:number,forkUrl:string){repoName=repo(repoName);if(!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+(?:\.git)?$/.test(forkUrl))throw new ApiFailure('ValidationFailed','forkUrl must be a GitHub repository URL');return this.gateway.checkoutFork({repo:repoName,number,forkUrl})}
 async pushOwnBranch(repoName:string,sourceBranch:string,forkRemote:string){repoName=repo(repoName);sourceBranch=branch(sourceBranch,'sourceBranch');if(!/^[\w-]+$/.test(forkRemote))throw new ApiFailure('ValidationFailed','invalid fork remote');const own=`flotilla/pr-review-${sourceBranch.replaceAll('/','-')}`;return this.gateway.push({repo:repoName,sourceBranch,branch:own,forkRemote})}
 async addLabel(repoName:string,number:number,text:string,userId:string){return this.gateway.addLabel({repo:repo(repoName),number,label:label(text),userId})}
 async removeLabel(repoName:string,number:number,text:string,userId:string){return this.gateway.removeLabel({repo:repo(repoName),number,label:label(text),userId})}
 async previews(repoName:string,number:number){return previewChips(await this.gateway.comments(repo(repoName),number))}
 async localAction(repoName:string,number:number,action:LocalPrAction,userId:string){const r=await this.gateway.localAction({repo:repo(repoName),number,action,userId});return{state:r.state,diffTab:true}}
 async localDiff(repoName:string,number:number,userId:string){if(!this.gateway.localDiff)throw new ApiFailure('Conflict','local pull gateway is not configured');return{diff:await this.gateway.localDiff(repo(repoName),number,userId)}}
}

export const systemGitRunner:GitRunner=async(args,cwd)=>(await exec('git',args,{cwd,maxBuffer:64*1024*1024,env:{...process.env,GIT_CONFIG_NOSYSTEM:'1'}})).stdout;
export class ShellPrGit{
 constructor(readonly root:string,readonly run:GitRunner=systemGitRunner){}
 path(repoName:string){return join(this.root,repoName.replace(/[^\w.-]+/g,'__'))}
 async ensure(repoName:string){await mkdir(this.root,{recursive:true});const path=this.path(repoName);try{await this.run(['rev-parse','--is-inside-work-tree'],path)}catch{await this.run(['clone',`https://github.com/${repoName}.git`,path],this.root)}return path}
 async checkoutFork(input:{repo:string;number:number;forkUrl:string;headBranch?:string}){const path=await this.ensure(input.repo);await this.run(['fetch','origin'],path);await this.run(['remote','remove','fork'],path).catch(()=>'');await this.run(['remote','add','fork',input.forkUrl],path);await this.run(['fetch','fork',input.headBranch??`pull/${input.number}/head`],path);const branchName=`flotilla-pr-${input.number}`;await this.run(['checkout','-B',branchName,'FETCH_HEAD'],path);return{branch:branchName,remote:'fork'}}
 async push(input:{repo:string;sourceBranch:string;branch:string}){const path=await this.ensure(input.repo);await this.run(['push','origin',`${branch(input.sourceBranch,'sourceBranch')}:refs/heads/${branch(input.branch)}`],path);return{remote:'origin',branch:input.branch}}
}
export class LocalPrStore{
 constructor(readonly pool:pg.Pool,readonly run:GitRunner=systemGitRunner,readonly root=process.env.FLOTILLA_LOCAL_REPO_ROOT??'/data/local-repos'){}
 private async owned(repoName:string,number:number,userId:string){const r=(await this.pool.query('SELECT * FROM local_prs WHERE repo=$1 AND number=$2 AND owner_id=$3',[repoName,number,userId])).rows[0];if(!r)throw new ApiFailure('NotFound','local pull request not found');return r}
 async create(userId:string,input:Record<string,unknown>){const repoName=repo(String(input.repo??''));const rawPath=String(input.path??'');if(!rawPath.startsWith('/')||rawPath.includes('\0'))throw new ApiFailure('ValidationFailed','path must be absolute');const path=resolve(rawPath);const root=resolve(this.root);if(path!==root&&!path.startsWith(root+sep))throw new ApiFailure('Forbidden','local repository path is outside the configured root');const base=branch(String(input.baseBranch??''),'baseBranch');const head=branch(String(input.headBranch??''),'headBranch');const next=Number((await this.pool.query('SELECT COALESCE(MAX(number),0)+1 AS n FROM local_prs WHERE repo=$1',[repoName])).rows[0].n);await this.pool.query('INSERT INTO local_prs (repo,number,owner_id,path,base_branch,head_branch,state) VALUES ($1,$2,$3,$4,$5,$6,$7)',[repoName,next,userId,path,base,head,'draft']);return{repo:repoName,number:next,state:'draft' as const,diffTab:true}}
 async action(input:{repo:string;number:number;action:LocalPrAction;userId:string}){const row=await this.owned(input.repo,input.number,input.userId);const state=localTransition(row.state,input.action);if(input.action==='merge'){await this.run(['checkout',row.base_branch],row.path);await this.run(['merge','--no-ff',row.head_branch],row.path)}await this.pool.query('UPDATE local_prs SET state=$3,updated_at=now() WHERE repo=$1 AND number=$2',[input.repo,input.number,state]);return{state}}
 async diff(repoName:string,number:number,userId:string){const row=await this.owned(repoName,number,userId);return this.run(['diff','--binary',`${row.base_branch}...${row.head_branch}`],row.path)}
}
export class LivePrAdvancedGateway implements PrAdvancedGateway{
 constructor(readonly token:string|undefined,readonly local:LocalPrStore,readonly git:ShellPrGit,readonly baseUrl='https://api.github.com',readonly accounts?:pg.Pool){}
 private async req(path:string,init:RequestInit={}):Promise<any>{if(!this.token)throw new ApiFailure('Conflict','GITHUB_TOKEN is not configured');const r=await fetch(`${this.baseUrl}${path}`,{...init,headers:{authorization:`Bearer ${this.token}`,accept:'application/vnd.github+json','content-type':'application/json'}});if(!r.ok)throw new ApiFailure('Conflict',`GitHub returned ${r.status}`);return r.status===204?null:r.json()}
 async mergePermission(repoName:string,userId:string){const login=this.accounts?(await this.accounts.query('SELECT login FROM github_accounts WHERE user_id=$1 AND revoked_at IS NULL ORDER BY created_at LIMIT 1',[userId])).rows[0]?.login:null;if(!login)return{bypass:false};const r=await this.req(`/repos/${repoName}/collaborators/${encodeURIComponent(login)}/permission`);return{bypass:r.permission==='admin'}}
 async merge(input:MergeInput){return this.req(`/repos/${input.repo}/pulls/${input.number}/merge`,{method:'PUT',body:'{}'})}
 async pulls(repoName:string){const rows=await this.req(`/repos/${repoName}/pulls?state=open&per_page=100`) as any[];return rows.map(x=>({repo:repoName,number:x.number,baseBranch:x.base?.ref,headBranch:x.head?.ref}))}
 async checkoutFork(input:{repo:string;number:number;forkUrl:string;headBranch?:string}){const pr=await this.req(`/repos/${input.repo}/pulls/${input.number}`);const clone=String(pr.head?.repo?.clone_url??input.forkUrl);if(clone.replace(/\.git$/,'')!==input.forkUrl.replace(/\.git$/,''))throw new ApiFailure('ValidationFailed','forkUrl does not match the pull request head repository');return this.git.checkoutFork({...input,headBranch:String(pr.head?.ref??'')||undefined})}
 push(input:{repo:string;sourceBranch:string;branch:string;forkRemote:string}){return this.git.push(input)}
 async addLabel(input:{repo:string;number:number;label:string}){return this.req(`/repos/${input.repo}/issues/${input.number}/labels`,{method:'POST',body:JSON.stringify({labels:[input.label]})})}
 async removeLabel(input:{repo:string;number:number;label:string}){return this.req(`/repos/${input.repo}/issues/${input.number}/labels/${encodeURIComponent(input.label)}`,{method:'DELETE'})}
 async comments(repoName:string,number:number){const rows=await this.req(`/repos/${repoName}/issues/${number}/comments?per_page=100`) as any[];return rows.map(x=>({author:String(x.user?.login??''),body:String(x.body??'')}))}
 localAction(input:{repo:string;number:number;action:LocalPrAction;userId:string}){return this.local.action(input)}
 localDiff(repoName:string,number:number,userId:string){return this.local.diff(repoName,number,userId)}
}
export function defaultPrAdvancedGateway(pool:pg.Pool,env=process.env){const root=env.FLOTILLA_PR_WORKTREES??'/data/pr-advanced';return new LivePrAdvancedGateway(env.GITHUB_TOKEN,new LocalPrStore(pool),new ShellPrGit(root),'https://api.github.com',pool)}
