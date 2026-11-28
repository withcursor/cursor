import { describe, expect, it } from 'vitest';
import { ComputerProxyService, blockedComputerTools, computerToolSchemas, type CdpDriver } from './index.js';

const tokens = { authenticate: (token?: string) => token === 'tok' ? { runId: 'r', captainId: 't', userId: 'u' } : null } as never;
const computer = { async allocateScreen(x: Record<string,string|null>) { return { id:'s',computerId:'c',threadId:x.threadId,runId:x.runId,targetId:null,state:'open' as const }; }, async assertComputerAllowed() {} };
function cdp(calls: string[] = []): CdpDriver { const rec=(n:string)=>{calls.push(n)}; return { async createTab(){rec('createTab');return 'target1'}, async closeTab(){rec('closeTab')}, async fieldTypes(){return ['password']}, async navigate(){rec('navigate')}, async snapshot(){rec('snapshot');return 'password <script>x</script>'}, async screenshot(){rec('screenshot');return 'png'}, async click(){rec('click')}, async type(){rec('type')}, async pressKey(){rec('key')}, async selectOption(){rec('select')}, async hover(){rec('hover')}, async waitFor(){rec('wait')}, async tabs(){return []}, async back(){rec('back')}, async uploadFile(){rec('upload')}, async clickXY(){rec('clickxy')}, async typeText(){rec('typetext')}, async scroll(){rec('scroll')} }; }
function svc(extra: Record<string,unknown> = {}, calls: string[] = []) { return new ComputerProxyService({ tokens, computer, cdp: cdp(calls), workspaceRoot: '/workspace', ...extra } as never); }

describe('computer proxy', () => {
  it('lists only allowlisted typed tools and hard-blocks unsafe methods', async () => {
    expect(Object.keys(computerToolSchemas()).sort()).toContain('browser_navigate'); expect(Object.keys(computerToolSchemas())).toContain('computer.scroll');
    for (const x of blockedComputerTools) expect((await svc().call('tok',x,{})).status).toBe(403);
    expect((await svc().call('tok','Network.getAllCookies',{})).status).toBe(403);
  });
  it('authenticates per run allocates one tab and fences snapshots', async () => {
    const calls:string[]=[]; const x=svc({},calls);
    expect((await x.call('bad','browser_snapshot',{})).status).toBe(401);
    const a=await x.call('tok','browser_snapshot',{}); const b=await x.call('tok','browser_snapshot',{});
    expect(a.status).toBe(200); expect(String((a.body as {text:string}).text)).toContain('<untrusted source="page.snapshot"'); expect(b.status).toBe(200); expect(calls.filter((x)=>x==='snapshot')).toHaveLength(2); expect(calls).toContain('createTab');
  });
  it('asks before typing into password fields and blocks denied execution', async () => {
    const calls:string[]=[]; const gate={async evaluate(){return {decision:{decision:'ask',reason:'always-ask',signature:'s'},classification:{class:'consequential',kind:'credential-entry'}}}};
    const out=await svc({gate},calls).call('tok','browser_type',{selector:'input[type=password]',text:'secret',fieldTypes:['password']});
    expect(out.status).toBe(400); expect(JSON.stringify(out.body)).toContain('always-ask'); expect(calls).not.toContain('type');
  });
  it('confines file uploads to workspace and returns 409 during takeover', async () => {
    expect((await svc().call('tok','browser_file_upload',{selector:'input',path:'/etc/passwd'})).status).toBe(400);
    const lock={async isLocked(){return true}}; expect((await svc({ownerId:'other'}).call('tok','browser_snapshot',{})).status).toBe(400); const out=await svc({takeoverLock:lock}).call('tok','computer.click_xy',{x:1,y:2});
    expect(out.status).toBe(409);
  });
});
