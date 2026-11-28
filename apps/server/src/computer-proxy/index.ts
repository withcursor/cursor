import { resolve as resolvePath } from 'node:path';
import { fenceSource } from '../fencing/index.js';
import type { RunTokenService } from '../captain/tools/tokens.js';
import type { ComputerService, ScreenRow } from '../computer/index.js';
import type { ActionGateService } from '../action-gate/index.js';
import type { ActionInput } from '@flotilla/core/kernel/actionGate';

export const allowedComputerTools = ['browser_navigate','browser_snapshot','browser_take_screenshot','browser_click','browser_type','browser_press_key','browser_select_option','browser_hover','browser_wait_for','browser_tabs','browser_navigate_back','browser_file_upload','computer.screenshot','computer.click_xy','computer.type_text','computer.scroll'] as const;
export type ComputerTool = (typeof allowedComputerTools)[number];
export const blockedComputerTools = ['browser_evaluate','browser_run_code_unsafe','Network.getCookies','Storage.getCookies','DOMStorage.getDOMStorageItems','Browser.getCookies'] as const;
export type ComputerContext = { userId: string; threadId: string; runId: string; captainId?: string };
export type CdpDriver = {
  createTab?(): Promise<string>;
  closeTab?(targetId: string): Promise<void>;
  fieldTypes?(targetId: string | null, selector: string): Promise<string[]>;
  navigate(targetId: string | null, url: string): Promise<void>;
  snapshot(targetId: string | null): Promise<string>;
  screenshot(targetId: string | null): Promise<string>;
  click(targetId: string | null, input: { selector?: string; x?: number; y?: number }): Promise<void>;
  type(targetId: string | null, selector: string | null, text: string): Promise<void>;
  pressKey(targetId: string | null, key: string): Promise<void>;
  selectOption(targetId: string | null, selector: string, values: string[]): Promise<void>;
  hover(targetId: string | null, selector: string): Promise<void>;
  waitFor(targetId: string | null, input: { selector?: string; text?: string; timeoutMs?: number }): Promise<void>;
  tabs(targetId: string | null): Promise<unknown>;
  back(targetId: string | null): Promise<void>;
  uploadFile(targetId: string | null, selector: string, path: string): Promise<void>;
  clickXY(targetId: string | null, x: number, y: number): Promise<void>;
  typeText(targetId: string | null, text: string): Promise<void>;
  scroll(targetId: string | null, dx: number, dy: number): Promise<void>;
};
export class TakeoverConflictError extends Error { constructor() { super('computer human takeover active'); this.name = 'TakeoverConflictError'; } }
export type TakeoverLock = { isLocked(threadId: string, runId: string): Promise<boolean> };

const inputSchemas: Record<ComputerTool, unknown> = {
  browser_navigate:{type:'object',properties:{url:{type:'string'}},required:['url']},
  browser_snapshot:{type:'object',properties:{}},
  browser_take_screenshot:{type:'object',properties:{}},
  browser_click:{type:'object',properties:{selector:{type:'string'},x:{type:'number'},y:{type:'number'}}},
  browser_type:{type:'object',properties:{selector:{type:'string'},text:{type:'string'},fieldTypes:{type:'array',items:{type:'string'}}},required:['selector','text']},
  browser_press_key:{type:'object',properties:{key:{type:'string'}},required:['key']},
  browser_select_option:{type:'object',properties:{selector:{type:'string'},values:{type:'array',items:{type:'string'}}},required:['selector','values']},
  browser_hover:{type:'object',properties:{selector:{type:'string'}},required:['selector']},
  browser_wait_for:{type:'object',properties:{selector:{type:'string'},text:{type:'string'},timeoutMs:{type:'number'}}},
  browser_tabs:{type:'object',properties:{}},
  browser_navigate_back:{type:'object',properties:{}},
  browser_file_upload:{type:'object',properties:{selector:{type:'string'},path:{type:'string'}},required:['selector','path']},
  'computer.screenshot':{type:'object',properties:{}},
  'computer.click_xy':{type:'object',properties:{x:{type:'number'},y:{type:'number'}},required:['x','y']},
  'computer.type_text':{type:'object',properties:{text:{type:'string'}},required:['text']},
  'computer.scroll':{type:'object',properties:{dx:{type:'number'},dy:{type:'number'}},required:['dx','dy']}
};
export function computerToolSchemas(): Record<ComputerTool, unknown> { return inputSchemas; }
export function isBlockedComputerTool(name: string): boolean { return (blockedComputerTools as readonly string[]).includes(name) || /cookie|storage|evaluate|run_code_unsafe/i.test(name); }

/** Small CDP client. Agent-visible input actions use typed Input.dispatch* commands; Runtime.evaluate is internal only for DOM geometry/focus and is never exposed as a tool. */
export class CdpWebSocketDriver implements CdpDriver {
  private ws?: WebSocket; private connecting?: Promise<WebSocket>; private seq = 0; private pending = new Map<number, { resolve(value: unknown): void; reject(err: Error): void }>(); private sessions = new Map<string, string>();
  constructor(private url: string) {}
  private async connect(): Promise<WebSocket> {
    if (this.ws && this.ws.readyState === 1) return this.ws;
    this.connecting ??= this.openConnection().finally(() => { this.connecting = undefined; });
    return this.connecting;
  }
  private async openConnection(): Promise<WebSocket> {
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String((ev as MessageEvent).data)) as { id?: number; result?: unknown; error?: { message?: string } };
      if (!msg.id) return; const p = this.pending.get(msg.id); if (!p) return; this.pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message ?? 'cdp error')); else p.resolve(msg.result);
    });
    ws.addEventListener('close', () => {
      if (this.ws === ws) this.ws = undefined;
      this.sessions.clear();
      for (const p of this.pending.values()) p.reject(new Error('cdp websocket closed'));
      this.pending.clear();
    });
    try {
      await new Promise<void>((resolve, reject) => { ws.addEventListener('open', () => resolve(), { once: true } as never); ws.addEventListener('error', () => reject(new Error('cdp websocket failed')), { once: true } as never); });
    } catch (err) {
      if (this.ws === ws) this.ws = undefined;
      throw err;
    }
    return ws;
  }
  private async session(targetId: string | null): Promise<string | undefined> {
    if (!targetId) return undefined;
    if (!this.sessions.has(targetId)) {
      const out = await this.send('Target.attachToTarget', { targetId, flatten: true }) as { sessionId: string };
      this.sessions.set(targetId, out.sessionId);
    }
    return this.sessions.get(targetId);
  }
  private async send(method: string, params: Record<string, unknown> = {}, targetId: string | null = null): Promise<unknown> {
    const ws = await this.connect(); const id = ++this.seq; const sessionId = await this.session(targetId);
    ws.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve: resolve as never, reject }));
  }
  private async evalJs(targetId: string | null, expression: string): Promise<unknown> {
    const out = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, targetId) as { result?: { value?: unknown } };
    return out.result?.value;
  }
  private async rect(targetId: string | null, selector: string): Promise<{ x: number; y: number }> {
    const value = await this.evalJs(targetId, `(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`) as { x: number; y: number } | null;
    if (!value) throw new Error('selector not found'); return value;
  }
  async createTab() { const x = await this.send('Target.createTarget', { url: 'about:blank' }) as { targetId: string }; return x.targetId; }
  async closeTab(targetId: string) { await this.send('Target.closeTarget', { targetId }); this.sessions.delete(targetId); }
  async fieldTypes(targetId: string | null, selector: string) { const x = await this.evalJs(targetId, `(()=>{const e=document.querySelector(${JSON.stringify(selector)});return e?[e.type||e.tagName,e autocomplete,e.name,e.id].filter(Boolean):[]})()`.replace('e autocomplete','e.getAttribute(\'autocomplete\')||\'\'')) ; return Array.isArray(x) ? x.map(String) : []; }
  async navigate(targetId: string | null, url: string) { await this.send('Page.navigate', { url }, targetId); }
  async snapshot(targetId: string | null) { return String(await this.evalJs(targetId, 'document.body?.innerText ?? document.documentElement?.innerText ?? ""') ?? ''); }
  async screenshot(targetId: string | null) { const x = await this.send('Page.captureScreenshot', { format: 'png' }, targetId) as { data: string }; return x.data; }
  async click(targetId: string | null, input: { selector?: string; x?: number; y?: number }) {
    const p = input.selector ? await this.rect(targetId, input.selector) : { x: Number(input.x), y: Number(input.y) };
    await this.clickXY(targetId, p.x, p.y);
  }
  async type(targetId: string | null, selector: string | null, text: string) {
    if (selector) await this.evalJs(targetId, `document.querySelector(${JSON.stringify(selector)})?.focus()`);
    await this.typeText(targetId, text);
  }
  async pressKey(targetId: string | null, key: string) { await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key }, targetId); await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key }, targetId); }
  async selectOption(targetId: string | null, selector: string, values: string[]) { await this.evalJs(targetId, `(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(e){for(const o of e.options)o.selected=${JSON.stringify(values)}.includes(o.value);e.dispatchEvent(new Event('change',{bubbles:true}))}})()`); }
  async hover(targetId: string | null, selector: string) { const p = await this.rect(targetId, selector); await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }, targetId); }
  async waitFor(targetId: string | null, input: { selector?: string; text?: string; timeoutMs?: number }) {
    const end = Date.now() + (input.timeoutMs ?? 5000);
    const expr = input.selector ? `!!document.querySelector(${JSON.stringify(input.selector)})` : `document.body?.innerText.includes(${JSON.stringify(input.text ?? '')})`;
    while (Date.now() < end) { if (await this.evalJs(targetId, expr)) return; await new Promise((r) => setTimeout(r, 100)); }
    throw new Error('wait timed out');
  }
  async tabs() { return this.send('Target.getTargets'); }
  async back(targetId: string | null) { const h = await this.send('Page.getNavigationHistory', {}, targetId) as { currentIndex: number; entries: Array<{ id: number }> }; const e = h.entries[h.currentIndex - 1]; if (e) await this.send('Page.navigateToHistoryEntry', { entryId: e.id }, targetId); }
  async uploadFile(targetId: string | null, selector: string, path: string) {
    const doc = await this.send('DOM.getDocument', {}, targetId) as { root: { nodeId: number } };
    const node = await this.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector }, targetId) as { nodeId: number };
    if (!node.nodeId) throw new Error('file input not found');
    await this.send('DOM.setFileInputFiles', { files: [path], nodeId: node.nodeId }, targetId);
  }
  async clickXY(targetId: string | null, x: number, y: number) { await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }, targetId); await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }, targetId); }
  async typeText(targetId: string | null, text: string) { await this.send('Input.insertText', { text }, targetId); }
  async scroll(targetId: string | null, dx: number, dy: number) { await this.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 0, y: 0, deltaX: dx, deltaY: dy }, targetId); }
}

export class ComputerProxyService {
  private screens = new Map<string, Promise<ScreenRow>>();
  constructor(private deps: { tokens: RunTokenService; computer: Pick<ComputerService,'allocateScreen'|'assertComputerAllowed'>; gate?: Pick<ActionGateService,'evaluate'>; cdp: CdpDriver; takeoverLock?: TakeoverLock; workspaceRoot?: string; ownerId?: string }) {}
  auth(token: string | undefined) { const x = this.deps.tokens.authenticate(token); if (!x) throw new Error('unauthorized'); return x; }
  private async screen(ctx: ComputerContext): Promise<ScreenRow> {
    const key = ctx.runId;
    if (!this.screens.has(key)) this.screens.set(key, (async () => {
      const targetId = this.deps.cdp.createTab ? await this.deps.cdp.createTab() : null;
      return this.deps.computer.allocateScreen({ ownerId: ctx.userId, threadId: ctx.threadId, runId: ctx.runId, targetId });
    })());
    return this.screens.get(key) as Promise<ScreenRow>;
  }
  private async gate(ctx: ComputerContext, input: ActionInput): Promise<void> {
    if (!this.deps.gate) return;
    const out = await this.deps.gate.evaluate({ userId: ctx.userId, threadId: ctx.threadId, runId: ctx.runId, input });
    if (out.decision.decision !== 'allow') throw new Error(`action ${out.decision.decision}: ${out.decision.reason}`);
  }
  private workspacePath(path: string): string {
    const root = this.deps.workspaceRoot ?? '/workspace';
    const resolved = resolvePath(root, path);
    if (resolved !== root && !resolved.startsWith(`${root}/`)) throw new Error('file upload outside workspace refused');
    return resolved;
  }
  async invoke(ctx: ComputerContext, name: string, args: Record<string, unknown>): Promise<unknown> {
    if (this.deps.ownerId && ctx.userId !== this.deps.ownerId) throw new Error('computer owner mismatch');
    if (isBlockedComputerTool(name)) throw new Error(`blocked computer tool: ${name}`);
    if (!(allowedComputerTools as readonly string[]).includes(name)) throw new Error(`unknown computer tool: ${name}`);
    if (await this.deps.takeoverLock?.isLocked(ctx.threadId, ctx.runId)) throw new TakeoverConflictError();
    const s = await this.screen(ctx); const target = s.targetId;
    const str = (k: string) => String(args[k] ?? '');
    switch (name as ComputerTool) {
      case 'browser_navigate': await this.gate(ctx,{tool:name,url:str('url'),method:'get'}); await this.deps.cdp.navigate(target,str('url')); return {ok:true};
      case 'browser_snapshot': return { text: fenceSource('page.snapshot', await this.deps.cdp.snapshot(target)) };
      case 'browser_take_screenshot': return { base64: await this.deps.cdp.screenshot(target) };
      case 'browser_click': await this.gate(ctx,{tool:name,text:str('selector')}); await this.deps.cdp.click(target,{selector:args.selector as string|undefined,x:args.x as number|undefined,y:args.y as number|undefined}); return {ok:true};
      case 'browser_type': { const detected = [...(this.deps.cdp.fieldTypes ? await this.deps.cdp.fieldTypes(target, str('selector')) : []), str('selector')]; await this.gate(ctx,{tool:name,text:'[redacted]',fieldTypes:detected}); await this.deps.cdp.type(target,str('selector'),str('text')); return {ok:true}; }
      case 'browser_press_key': await this.gate(ctx,{tool:name,text:str('key')}); await this.deps.cdp.pressKey(target,str('key')); return {ok:true};
      case 'browser_select_option': await this.gate(ctx,{tool:name,text:str('selector')}); await this.deps.cdp.selectOption(target,str('selector'),(args.values as string[]|undefined) ?? []); return {ok:true};
      case 'browser_hover': await this.deps.cdp.hover(target,str('selector')); return {ok:true};
      case 'browser_wait_for': await this.deps.cdp.waitFor(target,{selector:args.selector as string|undefined,text:args.text as string|undefined,timeoutMs:args.timeoutMs as number|undefined}); return {ok:true};
      case 'browser_tabs': { const all = await this.deps.cdp.tabs(target) as { targetInfos?: Array<{ targetId?: string }> } | Array<{ targetId?: string }>; const rows = Array.isArray(all) ? all : all.targetInfos ?? []; return { targetInfos: rows.filter((x) => !target || x.targetId === target) }; }
      case 'browser_navigate_back': await this.gate(ctx,{tool:name}); await this.deps.cdp.back(target); return {ok:true};
      case 'browser_file_upload': await this.gate(ctx,{tool:name,text:str('path')}); await this.deps.cdp.uploadFile(target,str('selector'),this.workspacePath(str('path'))); return {ok:true};
      case 'computer.screenshot': return { base64: await this.deps.cdp.screenshot(target) };
      case 'computer.click_xy': await this.gate(ctx,{tool:name,text:`${args.x},${args.y}`}); await this.deps.cdp.clickXY(target,Number(args.x),Number(args.y)); return {ok:true};
      case 'computer.type_text': await this.gate(ctx,{tool:name,text:'[redacted]'}); await this.deps.cdp.typeText(target,str('text')); return {ok:true};
      case 'computer.scroll': await this.deps.cdp.scroll(target,Number(args.dx),Number(args.dy)); return {ok:true};
    }
  }
  async endRun(runId: string): Promise<void> {
    const pending = this.screens.get(runId); this.screens.delete(runId);
    const screen = pending ? await pending.catch(() => null) : null;
    if (screen?.targetId && this.deps.cdp.closeTab) await this.deps.cdp.closeTab(screen.targetId).catch(() => undefined);
  }
  tools() { return allowedComputerTools.map((name) => ({ name, description: name, inputSchema: inputSchemas[name] })); }
  async call(token: string | undefined, name: string, args: Record<string, unknown>): Promise<{ status: number; body: unknown }> {
    try {
      const run = this.auth(token);
      const ctx = { userId: run.userId ?? run.captainId, threadId: run.captainId, runId: run.runId, captainId: run.captainId };
      const body = await this.invoke(ctx, name, args);
      return { status: 200, body };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'error';
      return { status: msg === 'unauthorized' ? 401 : err instanceof TakeoverConflictError ? 409 : msg.startsWith('blocked') || msg.startsWith('unknown') ? 403 : 400, body: { error: msg } };
    }
  }
}
