import { ApiFailure } from '../api-platform/types.js';

export type MergeInput={repo:string;number:number;userId:string;bypass:boolean};
export type StackPull={repo:string;number:number;baseBranch:string;headBranch:string};
export type StackPosition={number:number;position:number;size:number;bottom:number};
export type DeployComment={author:string;body:string};
export type PreviewChip={label:string;url:string};
export type LocalPrState='draft'|'open'|'closed'|'merged';
export type LocalPrAction='ready'|'draft'|'close'|'reopen'|'merge';
export type PrAdvancedGateway={
 mergePermission(repo:string,userId:string):Promise<{bypass:boolean}>;
 merge(input:MergeInput):Promise<unknown>;
 pulls(repo:string):Promise<StackPull[]>;
 checkoutFork(input:{repo:string;number:number;forkUrl:string}):Promise<{branch:string;remote:string}>;
 push(input:{repo:string;branch:string;forkRemote:string}):Promise<{remote:string;branch:string}>;
 addLabel(input:{repo:string;number:number;label:string;userId:string}):Promise<unknown>;
 removeLabel(input:{repo:string;number:number;label:string;userId:string}):Promise<unknown>;
 comments(repo:string,number:number):Promise<DeployComment[]>;
 localAction(input:{repo:string;number:number;action:LocalPrAction;userId:string}):Promise<unknown>;
};
const repo=(x:string)=>{if(!/^[\w.-]+\/[\w.-]+$/.test(x))throw new ApiFailure('ValidationFailed','repo must be owner/name');return x};
const label=(x:string)=>{const v=x.trim();if(!v||v.length>100)throw new ApiFailure('ValidationFailed','label is required');return v};
export function stackPositions(pulls:StackPull[]):Map<number,StackPosition>{const out=new Map<number,StackPosition>();for(const root of pulls.filter(p=>!pulls.some(x=>x.headBranch===p.baseBranch))){const chain=[root];let cur=root;for(;;){const next=pulls.find(x=>x.baseBranch===cur.headBranch&&!chain.some(y=>y.number===x.number));if(!next)break;chain.push(next);cur=next}chain.forEach((p,i)=>out.set(p.number,{number:p.number,position:i+1,size:chain.length,bottom:chain[0].number}))}for(const p of pulls)if(!out.has(p.number))out.set(p.number,{number:p.number,position:1,size:1,bottom:p.number});return out}
export function previewChips(comments:DeployComment[]):PreviewChip[]{const out:PreviewChip[]=[];for(const c of comments){const body=c.body;const url=/https?:\/\/[^\s)\]]+/.exec(body)?.[0];if(!url)continue;const lower=`${c.author} ${body}`.toLowerCase();const label=lower.includes('vercel')?'Vercel':lower.includes('cloudflare')?'Cloudflare':lower.includes('deploy')||lower.includes('preview')?'Preview':'';if(label&&!out.some(x=>x.url===url))out.push({label,url})}return out}
export function localTransition(state:LocalPrState,action:LocalPrAction):LocalPrState{if(action==='ready'&&state==='draft')return'open';if(action==='draft'&&state==='open')return'draft';if(action==='close'&&(state==='open'||state==='draft'))return'closed';if(action==='reopen'&&state==='closed')return'open';if(action==='merge'&&state==='open')return'merged';throw new ApiFailure('Conflict',`cannot ${action} a ${state} local pull request`)}
export class PrAdvancedService{
 constructor(readonly gateway:PrAdvancedGateway){}
 async forceMerge(repoName:string,number:number,userId:string){repoName=repo(repoName);const p=await this.gateway.mergePermission(repoName,userId);if(!p.bypass)throw new ApiFailure('Forbidden','force merge requires bypass permission');await this.gateway.merge({repo:repoName,number,userId,bypass:true});return{ok:true}}
 async mergeStack(repoName:string,number:number,userId:string){repoName=repo(repoName);const positions=stackPositions(await this.gateway.pulls(repoName));const pos=positions.get(number);if(!pos||pos.position!==1)throw new ApiFailure('Conflict','stacked pull requests merge from the bottom only');await this.gateway.merge({repo:repoName,number:pos.bottom,userId,bypass:false});return{ok:true,merged:pos.bottom,chip:`${pos.position}/${pos.size}`}}
 async checkoutFork(repoName:string,number:number,forkUrl:string){repoName=repo(repoName);if(!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+(?:\.git)?$/.test(forkUrl))throw new ApiFailure('ValidationFailed','forkUrl must be a GitHub repository URL');return this.gateway.checkoutFork({repo:repoName,number,forkUrl})}
 async pushOwnBranch(repoName:string,branch:string,forkRemote:string){repoName=repo(repoName);if(!/^[\w./-]+$/.test(branch)||branch.includes('..'))throw new ApiFailure('ValidationFailed','invalid branch');const own=`flotilla/pr-review-${branch.replaceAll('/','-')}`;return this.gateway.push({repo:repoName,branch:own,forkRemote})}
 async addLabel(repoName:string,number:number,text:string,userId:string){return this.gateway.addLabel({repo:repo(repoName),number,label:label(text),userId})}
 async removeLabel(repoName:string,number:number,text:string,userId:string){return this.gateway.removeLabel({repo:repo(repoName),number,label:label(text),userId})}
 async previews(repoName:string,number:number){return previewChips(await this.gateway.comments(repo(repoName),number))}
 async localAction(repoName:string,number:number,current:LocalPrState,action:LocalPrAction,userId:string){const next=localTransition(current,action);await this.gateway.localAction({repo:repo(repoName),number,action,userId});return{state:next,diffTab:true}}
}
