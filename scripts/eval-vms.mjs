import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const evals=[
 ['E1','default-off dockerode snapshot','@flotilla/server','src/compute-isolation/compute-isolation.test.ts'],
 ['E2','quota denial and approval card','@flotilla/server','src/compute-quota/compute-quota.test.ts'],
 ['E3','docker isolated create/sleep/wake data seam','@flotilla/hostd','src/backends/docker-isolated/docker-isolated.test.ts'],
 ['E4','lima recreate/data disk seam','@flotilla/hostd','src/backends/lima/lima.test.ts'],
 ['E5','budget exhaustion computer stop seam','@flotilla/server','src/compute-quota/compute-quota.test.ts'],
 ['E6','network egress isolation seam','@flotilla/server','src/compute-isolation/compute-isolation.test.ts'],
 ['E7','crew routing into Captain computer','@flotilla/server','src/compute-routing/compute-routing.test.ts']
];
const started=Date.now();const rows=[];
for(const [id,name,pkg,file] of evals){const t=Date.now();let pass=false,output='';try{output=execFileSync('pnpm',['--filter',pkg,'exec','vitest','run',file],{encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:60_000});pass=true}catch(e){output=String(e.stdout??'')+String(e.stderr??'')}rows.push({id,name,pass,wallMs:Date.now()-t,coldStartMs:null,warmWakeMs:null,artifact:`${pkg}/${file}`,backendCoverage:'fixture/unit',unverified:pass?null:'focused eval failed or dependency not merged',outputTail:output.slice(-1000)})}
const passed=rows.filter(x=>x.pass).length;const walls=rows.map(x=>x.wallMs).sort((a,b)=>a-b);const score={generatedAt:new Date().toISOString(),mode:'fake-backends-local-fixtures',passed,total:rows.length,wallMs:Date.now()-started,p50Ms:walls[Math.floor((walls.length-1)/2)]??0,p95Ms:walls[Math.ceil(walls.length*.95)-1]??0,results:rows.map(({outputTail,...x})=>x)};
mkdirSync('docs/runlog',{recursive:true});writeFileSync('docs/runlog/vms-eval.json',JSON.stringify(score,null,2));writeFileSync('docs/runlog/vms-eval.md',`# VMS eval scorecard\n\n| Eval | Result | Wall ms | Backend coverage | Artifact | Unverified |\n|---|---:|---:|---|---|---|\n${rows.map(x=>`| ${x.id} ${x.name} | ${x.pass?'pass':'fail'} | ${x.wallMs} | ${x.backendCoverage} | ${x.artifact} | ${x.unverified??''} |`).join('\n')}\n`);
console.log(JSON.stringify({passed,total:rows.length,p50Ms:score.p50Ms,p95Ms:score.p95Ms}));if(passed!==rows.length)process.exitCode=1;
