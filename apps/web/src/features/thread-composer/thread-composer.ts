export type ComposerKeymap={send:'enter'|'mod+enter'};
export type ThreadSection={seq:number;index:number;heading:string|null;text:string};
export type Ev={seq:number;kind:string;payload:any};
export type Folded={kind:'event';event:Ev}|{kind:'work';seq:number;label:string;events:Ev[]};
type Store={getItem(k:string):string|null;setItem(k:string,v:string):void};
const KEY='flotilla.composer.keymap';
export const loadKeymap=(s:Store):ComposerKeymap=>s.getItem(KEY)==='mod+enter'?{send:'mod+enter'}:{send:'enter'};
export const saveKeymap=(s:Store,k:ComposerKeymap)=>s.setItem(KEY,k.send);
export function keyAction(k:ComposerKeymap,e:{key:string;shiftKey?:boolean;metaKey?:boolean;ctrlKey?:boolean}):'send'|'newline'|null{
 if(e.key!=='Enter')return null;const mod=!!(e.metaKey||e.ctrlKey);
 return k.send==='enter'?(e.shiftKey?'newline':'send'):(mod?'send':'newline');
}
export function sections(seq:number,text:string):ThreadSection[]{
 const out:ThreadSection[]=[];let heading:string|null=null;let buf:string[]=[];
 const flush=()=>{const t=buf.join('\n').trim();if(t||heading)out.push({seq,index:out.length,heading,text:t});buf=[]};
 let fence='';
 for(const line of text.split(/\r?\n/)){const f=/^\s*(`{3,}|~{3,})(.*)$/.exec(line);if(f&&(fence?f[1][0]===fence[0]&&f[1].length>=fence.length&&!f[2].trim():!(f[1][0]==='`'&&f[2].includes('`'))))fence=fence?'':f[1];else if(fence){buf.push(line);continue}const m=f?null:/^#{1,6}\s+(.*)$/.exec(line);if(m){flush();heading=m[1].trim()}else buf.push(line)}
 flush();return out;
}
export const quote=(s:ThreadSection)=>[...(s.heading?[`**${s.heading}**`]:[]),...s.text.split('\n')].map(l=>`> ${l}`).join('\n')+'\n\n';
const evText=(e:Ev):string=>typeof e.payload==='string'?e.payload:e.payload?.text??e.payload?.delta??'';
const SHOWN=new Set(['user.message','agent.message','agent.delta','approval.requested']);
export function fold(events:Ev[]):Folded[]{
 const out:Folded[]=[];
 for(const e of [...events].sort((a,b)=>a.seq-b.seq)){
  const prev=out.at(-1);
  if(e.kind==='agent.delta'&&prev?.kind==='event'&&prev.event.kind==='agent.delta'){prev.event={...prev.event,payload:{text:evText(prev.event)+evText(e)}};continue}
  if(SHOWN.has(e.kind)){out.push({kind:'event',event:e});continue}
  const last=out.at(-1);const group=last?.kind==='work'?last:(out.push({kind:'work',seq:e.seq,label:'',events:[]}),out.at(-1) as Extract<Folded,{kind:'work'}>);
  group.events.push(e);const calls=group.events.filter(x=>x.kind==='agent.tool_call').length;group.label=`Worked · ${calls} tool call${calls===1?'':'s'}`;
 }
 return out;
}

const VERBS:[RegExp,string][]=[[/^(bash|sh|shell|run|exec)/i,'run'],[/^(edit|write|patch|apply)/i,'edit'],[/^(read|view|cat|open_file)/i,'read'],[/^(search|grep|glob|find|rg)/i,'search'],[/^(browser|open|navigate|fetch|curl)/i,'open'],[/^(test)/i,'test'],[/^(git)/i,'git']];
const detail=(p:any):string=>{
 if(!p||typeof p!=='object')return'';
 const src=(p.input&&typeof p.input==='object')?p.input:p;
 const raw=src.command??src.cmd??src.path??src.file??src.filePath??src.url??src.query??src.pattern??src.message??'';
 if(typeof raw!=='string'||!raw.trim())return'';
 const one=raw.split('\n')[0].trim();return one.length>72?`${one.slice(0,72)}…`:one;
};
/** Best-effort readable label for one event using only real payload data; unknown kinds stay generic. */
export function describeEvent(e:Ev):string{
 const p=e.payload;
 if(e.kind==='run.started')return'Run started';
 if(e.kind==='run.ended')return`Run ended${p?.state?` · ${p.state}`:''}`;
 if(e.kind==='approval.requested')return'Approval requested';
 if(e.kind==='approval.resolved')return'Approval resolved';
 if(e.kind==='thread.status')return`Status: ${p?.status??'changed'}`;
 if(e.kind==='budget.warning')return'Budget warning';
 if(e.kind==='budget.exceeded')return'Budget exceeded';
 if(e.kind==='control.interrupt')return'Interrupted';
 if(e.kind==='control.stop')return'Stopped';
 if(e.kind==='kernel.denied')return'Denied by policy';
 if(e.kind==='agent.tool_call'){
  const name=String(p?.name??'tool');
  const verb=(VERBS.find(([re])=>re.test(name))?.[1])??'use';
  const d=detail(p);
  return d?`${verb} ${d}`:`${verb} ${name}`;
 }
 if(e.kind==='agent.tool_result')return'Result';
 if(e.kind==='agent.subagent')return'Subagent started';
 return e.kind.replace(/\./g,' ');
}
/** Latest readable action within a run, for the live presence line. */
export function currentAction(events:Ev[]):string|null{
 for(let i=events.length-1;i>=0;i--){
  const e=events[i];
  if(e.kind==='agent.tool_call')return describeEvent(e);
  if(e.kind==='run.started')return'Starting up';
  if(e.kind==='run.ended')return null;
 }
 return null;
}
/** True when the last run.started is not yet matched by a run.ended. */
export function runActive(events:Ev[]):boolean{
 let started=0,ended=0;
 for(const e of events){if(e.kind==='run.started')started=Math.max(started,e.seq);if(e.kind==='run.ended')ended=Math.max(ended,e.seq)}
 return started>0&&started>ended;
}
/** Tool-call steps since the latest run.started. */
export function stepCount(events:Ev[]):number{
 let start=0;for(const e of events)if(e.kind==='run.started')start=Math.max(start,e.seq);
 return events.filter(e=>e.kind==='agent.tool_call'&&e.seq>=start).length;
}

export function mentionQuery(text:string,caret:number):string|null{const m=/(?:^|\s)@([\w-]*)$/.exec(text.slice(0,caret));return m?m[1]:null}
export function deepLinkPrompt(hash:string,search:string):string{
 const q=hash.includes('?')?hash.slice(hash.indexOf('?')):search;return new URLSearchParams(q).get('prompt')??'';
}

export type ToolNode={event:Ev;children:ToolNode[]};
export function toolTree(events:Ev[]):ToolNode[]{const nodes=new Map<string,ToolNode>();const roots:ToolNode[]=[];for(const event of events.filter(e=>e.kind.startsWith('agent.tool_'))){const id=String(event.payload?.id??event.seq);const n={event,children:[]};nodes.set(id,n);const p=event.payload?.parentId;if(p&&nodes.has(String(p)))nodes.get(String(p))!.children.push(n);else roots.push(n)}return roots}
export function composerCommand(text:string):'plan'|'btw'|'feedback'|null{return text.startsWith('/plan ')?'plan':text.startsWith('/btw ')?'btw':text.startsWith('/feedback ')?'feedback':null}
