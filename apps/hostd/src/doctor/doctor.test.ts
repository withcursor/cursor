import { describe, expect, it } from 'vitest';
import { computerShellCommand, doctorReport, renderDoctor } from './index.js';
describe('doctor and remote shell seams',()=>{
 it('warns for funnel/public bind and reports hostd health',()=>{const r=doctorReport({tailscaleInstalled:true,tailscaleStatus:'Serve proxy',serveConfig:'https / http://127.0.0.1:8080',uiBind:'0.0.0.0',sshReachable:true,hostdHealthy:true});expect(r.ok).toBe(false);expect(renderDoctor(r)).toContain('FAIL');expect(renderDoctor(r)).toContain('tailnet serve configured')});
 it('passes a private fixture deployment',()=>{const r=doctorReport({tailscaleInstalled:true,serveConfig:'tailnet only',uiBind:'127.0.0.1',sshReachable:true,hostdHealthy:true});expect(r.ok).toBe(true);expect(renderDoctor(r)).toContain('PASS')});
 it('resolves shell commands through docker or lima transport seams',()=>{expect(computerShellCommand({backend:'lima',computerId:'vm1'}).argv).toEqual(['limactl','shell','vm1','--','sh']);expect(computerShellCommand({backend:'docker-isolated',computerId:'c1',command:['bash','-l']}).argv).toEqual(['docker','exec','-it','c1','bash','-l'])});
});
