#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { computerShellCommand, doctorReport, renderDoctor, type DoctorInput } from './doctor/index.js';

export type CliIO={out(text:string):void;err(text:string):void;exec?(cmd:string,args:string[]):{status:number|null};spawn?(argv:string[]):number};
export function doctorInputFromSystem(exec:(cmd:string,args:string[])=>{status:number|null;stdout?:string}):DoctorInput{
 const which=exec('sh',['-c','command -v tailscale >/dev/null 2>&1']);const installed=which.status===0;const status=installed?exec('tailscale',['status']):{status:1,stdout:''};
 return{tailscaleInstalled:installed,tailscaleStatus:status.stdout??'',serveConfig:/serve/i.test(status.stdout??'')?'detected':'',uiBind:process.env.FLOTILLA_UI_BIND??'127.0.0.1',hostdHealthy:undefined,sshReachable:undefined};
}
export function runFlotillaCli(argv:string[],io:CliIO):number{
 if(argv[0]==='doctor'){const exec=io.exec??((cmd:string,args:string[])=>{const r=spawnSync(cmd,args,{encoding:'utf8'});return{status:r.status,stdout:String(r.stdout??'')}});io.out(renderDoctor(doctorReport(doctorInputFromSystem(exec))));return 0}
 if(argv[0]==='computer'&&argv[1]==='shell'&&argv[2]){const captain=argv[2].replace(/[^a-zA-Z0-9_-]/g,'-');const backend=process.env.FLOTILLA_COMPUTE_BACKEND??'docker-isolated';const r=computerShellCommand({backend,computerId:`cmp_${captain}`,command:argv.slice(3).length?argv.slice(3):undefined});if(io.spawn)return io.spawn(r.argv);io.out(r.argv.join(' '));return 0}
 io.err('usage: flotilla doctor | flotilla computer shell <captain> [command...]');return 2;
}
if(import.meta.url===`file://${process.argv[1]}`)process.exitCode=runFlotillaCli(process.argv.slice(2),{out:console.log,err:console.error,spawn(argv){const x=spawn(argv[0],argv.slice(1),{stdio:'inherit'});x.on('exit',code=>process.exit(code??1));return 0}});
