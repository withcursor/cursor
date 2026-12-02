import { describe, expect, it } from 'vitest';
import { computerShellCommand, doctorReport, probeNestedCapability, renderDoctor } from './index.js';
describe('doctor and remote shell seams',()=>{
 it('warns for funnel/public bind and reports hostd health',()=>{const r=doctorReport({tailscaleInstalled:true,tailscaleStatus:'Serve proxy',serveConfig:'https / http://127.0.0.1:8080',uiBind:'0.0.0.0',sshReachable:true,hostdHealthy:true});expect(r.ok).toBe(false);expect(renderDoctor(r)).toContain('FAIL');expect(renderDoctor(r)).toContain('tailnet serve configured')});
 it('passes a private fixture deployment',()=>{const r=doctorReport({tailscaleInstalled:true,serveConfig:'tailnet only',uiBind:'127.0.0.1',sshReachable:true,hostdHealthy:true});expect(r.ok).toBe(true);expect(renderDoctor(r)).toContain('PASS')});
 it('resolves shell commands through docker or lima transport seams',()=>{expect(computerShellCommand({backend:'lima',computerId:'vm1'}).argv).toEqual(['limactl','shell','vm1','--','sh']);expect(computerShellCommand({backend:'docker-isolated',computerId:'c1',command:['bash','-l']}).argv).toEqual(['docker','exec','-it','c1','bash','-l'])});
});
import { runFlotillaCli } from '../flotilla-cli.js';

describe('nested containers capability probe',()=>{
 it('passes only when sysbox, cgroup v2 and a supported kernel are present',()=>{expect(probeNestedCapability({dockerReachable:true,dockerRuntimes:['runc','sysbox-runc'],kernelRelease:'6.8.0-1060-aws',cgroupVersion:'v2'})).toMatchObject({ok:true,runtime:'sysbox-runc'})});
 it('returns every typed failure reason',()=>{expect(probeNestedCapability({dockerReachable:false,dockerRuntimes:[],kernelRelease:'6.8.0',cgroupVersion:'v2'})).toMatchObject({reason:'docker-unreachable'});expect(probeNestedCapability({dockerReachable:true,dockerRuntimes:['runc'],kernelRelease:'6.8.0',cgroupVersion:'v2'})).toMatchObject({reason:'no-sysbox'});expect(probeNestedCapability({dockerReachable:true,dockerRuntimes:['sysbox-runc'],kernelRelease:'6.8.0',cgroupVersion:'v1'})).toMatchObject({reason:'cgroup-v1'});expect(probeNestedCapability({dockerReachable:true,dockerRuntimes:['sysbox-runc'],kernelRelease:'5.3.0',cgroupVersion:'v2'})).toMatchObject({reason:'kernel-too-old'});expect(probeNestedCapability({dockerReachable:true,dockerRuntimes:['sysbox-runc'],kernelRelease:'5.10.0',cgroupVersion:'v2',shiftfs:false})).toMatchObject({reason:'no-shiftfs'});expect(probeNestedCapability({dockerReachable:true,dockerRuntimes:['sysbox-runc'],kernelRelease:'5.10.0',cgroupVersion:'v2',shiftfs:true})).toMatchObject({ok:true})});
 it('doctor warns with the exact host fix when nested containers are unavailable',()=>{const r=doctorReport({tailscaleInstalled:true,uiBind:'127.0.0.1',nested:probeNestedCapability({dockerReachable:true,dockerRuntimes:['runc'],kernelRelease:'6.8.0',cgroupVersion:'v2'})});const check=r.checks.find(x=>x.id==='nested-containers');expect(check?.state).toBe('warn');expect(check?.message).toContain('sysbox-runc')});
});

describe('flotilla cli',()=>{
 it('dispatches doctor and resolves a captain shell without executing in fixture mode',()=>{const out:string[]=[];expect(runFlotillaCli(['doctor'],{out:x=>out.push(x),err:x=>out.push(x),exec:()=>({status:1,stdout:''})})).toBe(0);expect(out.join('\n')).toContain('tailscale');expect(out.join('\n')).toContain('nested-containers');out.length=0;expect(runFlotillaCli(['computer','shell','cap one'],{out:x=>out.push(x),err:x=>out.push(x)})).toBe(0);expect(out.join('\n')).toContain('cmp_cap-one')});
});
