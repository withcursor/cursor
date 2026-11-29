import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { authStore, cookieSession } from '../auth/store.js';
import { defaultComputerLiveService } from './default.js';
import type { ComputerLiveService, TakeoverInput } from './index.js';

export function wsAccept(key: string): string {
  return createHash('sha1').update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
}
export function encodeWsFrame(text: string): Buffer {
  const payload = Buffer.from(text);
  const head = payload.length < 126 ? Buffer.from([0x81, payload.length]) : payload.length < 65536 ? Buffer.from([0x81, 126, payload.length >> 8, payload.length & 255]) : (() => { const b = Buffer.alloc(10); b[0] = 0x81; b[1] = 127; b.writeBigUInt64BE(BigInt(payload.length), 2); return b; })();
  return Buffer.concat([head, payload]);
}
export function decodeWsFrames(buf: Buffer): { frames: Buffer[]; rest: Buffer; close: boolean } {
  const frames: Buffer[] = []; let off = 0; let close = false;
  while (buf.length - off >= 2) {
    const first = buf[off], second = buf[off + 1]; const masked = (second & 0x80) !== 0; let len = second & 0x7f; let pos = off + 2;
    if (!masked) throw new Error('unmasked websocket frame');
    if (len === 126) { if (buf.length - off < 4) break; len = buf.readUInt16BE(pos); pos += 2; }
    if (len === 127) { if (buf.length - off < 10) break; const big = buf.readBigUInt64BE(pos); if (big > 65536n) throw new Error('websocket frame too large'); len = Number(big); pos += 8; }
    if (len > 65536) throw new Error('websocket frame too large');
    if (buf.length - pos < 4 + len) break;
    const mask = buf.subarray(pos, pos + 4); pos += 4;
    const payload = Buffer.from(buf.subarray(pos, pos + len)); pos += len;
    for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
    const opcode = first & 0x0f;
    if (opcode === 8) close = true;
    else if (opcode === 1) frames.push(payload);
    off = pos;
  }
  return { frames, rest: buf.subarray(off), close };
}
function validInput(x: unknown): TakeoverInput | null {
  const o = x as Record<string, unknown>;
  if (!o || typeof o !== 'object') return null;
  if (o.type === 'click' && typeof o.x === 'number' && typeof o.y === 'number') return o as never;
  if (o.type === 'type' && typeof o.text === 'string' && o.text.length <= 4096) return o as never;
  if (o.type === 'key' && typeof o.key === 'string' && o.key.length <= 64) return o as never;
  if (o.type === 'scroll' && typeof o.dx === 'number' && typeof o.dy === 'number') return o as never;
  return null;
}
function csrfProtocol(header: string | undefined): string | null {
  const raw = header?.split(',').map((x) => x.trim()).find((x) => x.startsWith('flotilla-csrf-'));
  return raw ? decodeURIComponent(raw.slice('flotilla-csrf-'.length)) : null;
}

/** Same-process browser WebSocket bridge. Frames/input stay in memory; no keystroke or credential payload is logged. */
export function attachComputerLiveWebSocket(server: Server, opts: { service?: () => ComputerLiveService; session?: (cookie: string | undefined) => Promise<{ userId: string; csrfToken: string } | null> } = {}): void {
  const service = opts.service ?? defaultComputerLiveService;
  const sessionFor = opts.session ?? ((cookie: string | undefined) => authStore().session(cookieSession(cookie)));
  server.on('upgrade', (req, socket: Duplex, head) => {
    void (async () => {
      const match = req.url?.match(/^\/api\/v1\/threads\/([^/]+)\/computer\/live(?:\?|$)/);
      if (!match) { const other = req.url?.match(/^\/api\/v1\/threads\/([^/]+)\/machine-desktop\/stream(?:\?|$)/); if (!other) socket.destroy(); return; }
      const fail = (status: string) => { socket.write(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`); socket.destroy(); };
      const key = req.headers['sec-websocket-key'];
      if (typeof key !== 'string') return fail('400 Bad Request');
      const cookie = req.headers.cookie;
      const session = await sessionFor(cookie).catch(() => null);
      const csrf = csrfProtocol(req.headers['sec-websocket-protocol'] as string | undefined);
      if (!session || !csrf || csrf !== session.csrfToken) return fail('401 Unauthorized');
      socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${wsAccept(key)}\r\nSec-WebSocket-Protocol: flotilla-csrf-${encodeURIComponent(csrf)}\r\n\r\n`);
      if (head?.length) socket.unshift(head);
      let draining = false;
      socket.on('drain', () => { draining = false; });
      const send = (body: Record<string, unknown>) => {
        if (draining) return false;
        const ok = socket.write(encodeWsFrame(JSON.stringify(body)));
        if (!ok) draining = true;
        return ok;
      };
      const threadId = decodeURIComponent(match[1]);
      let closed = false; let buffer: Buffer = Buffer.alloc(0);
      const close = () => { if (!closed) { closed = true; clearInterval(timer); socket.destroy(); } };
      const activeSession = async () => {
        const current = await sessionFor(cookie).catch(() => null);
        return current?.userId === session.userId && current.csrfToken === session.csrfToken ? current : null;
      };
      const tick = async () => {
        if (!(await activeSession())) return close();
        try { const frame = await service().frame(session.userId, threadId); send({ type: 'frame', ...frame }); }
        catch { send({ type: 'error', error: 'computer unavailable' }); }
      };
      const timer = setInterval(() => void tick(), 1000);
      void tick();
      socket.on('data', (chunk: Buffer) => {
        try {
          buffer = Buffer.concat([buffer, chunk]);
          const parsed = decodeWsFrames(buffer); buffer = parsed.rest;
          if (parsed.close) return close();
          for (const frame of parsed.frames) {
            const msg = JSON.parse(frame.toString()) as { type?: string; input?: unknown };
            if (msg.type !== 'input') continue;
            const input = validInput(msg.input);
            if (!input) continue;
            void (async () => {
              if (!(await activeSession())) return close();
              await service().input(session.userId, threadId, input).catch(() => send({ type: 'error', error: 'input refused' }));
            })();
          }
        } catch { close(); }
      });
      socket.on('error', close); socket.on('close', close);
    })().catch(() => socket.destroy());
  });
}
