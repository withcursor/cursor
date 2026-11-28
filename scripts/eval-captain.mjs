import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const evals=[
 ['E1','research citation checker','src/research-report/research-report.test.ts'],
 ['E2','computer takeover isolation','src/computer-live/computer-live.test.ts'],
 ['E3','evidence-gated done','src/done-gate/done-gate.test.ts'],
 ['E4','scoped memory and skill capture','src/memory-v2/memory-v2.test.ts'],
 ['E5','action gate approval behavior','src/action-gate/action-gate.test.ts'],
 ['E6','speed and timing seams','src/captain-speed/captain-speed.test.ts']
];
const started=Date.now();const rows=[];
for(const [id,name,file] of evals){
 const t=Date.now();let pass=false,output='';
 try{output=execFileSync('pnpm',['--filter','@flotilla/server','exec','vitest','run',file],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:60_000});pass=true}catch(e){output=String(e.stdout??'')+String(e.stderr??'')}
 rows.push({id,name,file,pass,wallMs:Date.now()-t,artifact:`apps/server/${file}`,outputTail:output.slice(-1000),unverified:pass?null:'focused eval failed or dependency not merged'});
}
const passed=rows.filter(x=>x.pass).length;const walls=rows.map(x=>x.wallMs).sort((a,b)=>a-b);
const score={generatedAt:new Date().toISOString(),mode:'mocked-local-fixtures',passed,total:rows.length,wallMs:Date.now()-started,p50Ms:walls[Math.floor((walls.length-1)/2)]??0,p95Ms:walls[Math.ceil(walls.length*.95)-1]??0,results:rows.map(({outputTail,...x})=>x)};
mkdirSync('docs/runlog',{recursive:true});writeFileSync('docs/runlog/captain-eval.json',JSON.stringify(score,null,2));
writeFileSync('docs/runlog/captain-eval.md',`# Captain eval scorecard\n\n| Eval | Result | Wall ms | Artifact | Unverified |\n|---|---:|---:|---|---|\n${rows.map(x=>`| ${x.id} ${x.name} | ${x.pass?'pass':'fail'} | ${x.wallMs} | ${x.artifact} | ${x.unverified??''} |`).join('\n')}\n`);
console.log(JSON.stringify({passed,total:rows.length,p50Ms:score.p50Ms,p95Ms:score.p95Ms}));
if(passed!==rows.length)process.exitCode=1;
