#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { computerShellCommand, doctorReport, probeNestedCapability, renderDoctor, type DoctorInput } from './doctor/index.js';

export type CliIO={out(text:string):void;err(text:string):void;exec?(cmd:string,args:string[]):{status:number|null};spawn?(argv:string[]):number};
function nestedFromSystem(exec:(cmd:string,args:string[])=>{status:number|null;stdout?:string}){
 const info=exec('docker',['info','--format','{{json .Runtimes}} {{.CgroupVersion}} {{.KernelVersion}}']);const context=exec('docker',['context','inspect','--format','{{json .Endpoints.docker.Host}}']);let endpoint='';try{endpoint=String(JSON.parse((context.stdout??'""').trim()||'""'))}catch{endpoint=''}
 const localDocker=context.status!==0||endpoint===''||endpoint.startsWith('unix://')||endpoint.startsWith('npipe://')||/^tcp:\/\/(localhost|127\.|\[::1\])/i.test(endpoint);const fs=localDocker?exec('sh',['-c','grep -qw shiftfs /proc/filesystems']):{status:1,stdout:''};const text=(info.stdout??'').trim();const parts=text.split(' ').filter(Boolean);const kernel=parts.pop()??'unknown';const cgroup=parts.pop()??'';let runtimes:string[]=[];
 try{runtimes=Object.keys(JSON.parse(parts.join(' ')||'{}'))}catch{runtimes=[]}
 return probeNestedCapability({dockerReachable:info.status===0,dockerRuntimes:runtimes,kernelRelease:kernel,cgroupVersion:cgroup==='2'?'v2':cgroup==='1'?'v1':'unknown',shiftfs:fs.status===0});
}
export function doctorInputFromSystem(exec:(cmd:string,args:string[])=>{status:number|null;stdout?:string}):DoctorInput{
 const which=exec('sh',['-c','command -v tailscale >/dev/null 2>&1']);const installed=which.status===0;const status=installed?exec('tailscale',['status']):{status:1,stdout:''};
 return{tailscaleInstalled:installed,tailscaleStatus:status.stdout??'',serveConfig:/serve/i.test(status.stdout??'')?'detected':'',uiBind:process.env.FLOTILLA_UI_BIND??'0.0.0.0',hostdHealthy:undefined,sshReachable:undefined,nested:nestedFromSystem(exec)};
}
export function runFlotillaCli(argv:string[],io:CliIO):number{
 if(argv[0]==='doctor'){const exec=io.exec??((cmd:string,args:string[])=>{const r=spawnSync(cmd,args,{encoding:'utf8'});return{status:r.status,stdout:String(r.stdout??'')}});io.out(renderDoctor(doctorReport(doctorInputFromSystem(exec))));return 0}
 if(argv[0]==='computer'&&argv[1]==='shell'&&argv[2]){const captain=argv[2].replace(/[^a-zA-Z0-9_-]/g,'-');const backend=process.env.FLOTILLA_COMPUTE_BACKEND??'docker-isolated';const r=computerShellCommand({backend,computerId:`cmp_${captain}`,command:argv.slice(3).length?argv.slice(3):undefined});if(io.spawn)return io.spawn(r.argv);io.out(r.argv.join(' '));return 0}
 io.err('usage: flotilla doctor | flotilla computer shell <captain> [command...]');return 2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href)process.exitCode=runFlotillaCli(process.argv.slice(2),{out:console.log,err:console.error,spawn(argv){const x=spawn(argv[0],argv.slice(1),{stdio:'inherit'});x.on('exit',code=>process.exit(code??1));return 0}});
