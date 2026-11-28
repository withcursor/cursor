import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';
import { attachComputerLiveWebSocket, decodeWsFrames, encodeWsFrame, wsAccept } from './ws.js';
import type { ComputerLiveService } from './index.js';

function masked(text: string): Buffer {
  const payload = Buffer.from(text); const mask = Buffer.from([1, 2, 3, 4]);
  const body = Buffer.from(payload); for (let i = 0; i < body.length; i++) body[i] ^= mask[i % 4];
  return Buffer.concat([Buffer.from([0x81, 0x80 | payload.length]), mask, body]);
}
describe('computer live websocket framing', () => {
  it('implements RFC accept keys and server text frames', () => {
    expect(wsAccept('dGhlIHNhbXBsZSBub25jZQ==')).toBe('s3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
    expect(encodeWsFrame('ok').subarray(0, 2)).toEqual(Buffer.from([0x81, 2]));
  });
  it('decodes masked client text without exposing payload at rest', () => {
    const parsed = decodeWsFrames(masked('{"type":"input"}'));
    expect(parsed.frames.map((x) => x.toString())).toEqual(['{"type":"input"}']); expect(parsed.close).toBe(false);
  });
  it('rejects unmasked client frames', () => {
    expect(() => decodeWsFrames(Buffer.from([0x81, 2, 65, 65]))).toThrow('unmasked');
  });
  it('serves authenticated frames and forwards websocket input in memory', async () => {
    const inputs: unknown[] = [];
    const service = { frame: async () => ({ base64: 'png', nativeDialogs: 'not-shown' as const }), input: async (_u: string, _t: string, input: unknown) => { inputs.push(input); return { ok: true as const }; } };
    const server = createServer(); attachComputerLiveWebSocket(server, { service: () => service as never as ComputerLiveService, session: async () => ({ userId: 'u', csrfToken: 'csrf' }) });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const port = (server.address() as { port: number }).port;
    const ws = new WebSocket(`ws://127.0.0.1:${port}/api/v1/threads/cap/computer/live`, 'flotilla-csrf-csrf');
    const frame = await new Promise<string>((resolve, reject) => { ws.onmessage = (e) => resolve(String(e.data)); ws.onerror = () => reject(new Error('ws error')); });
    expect(frame).toContain('png');
    ws.send(JSON.stringify({ type: 'input', input: { type: 'click', x: 1, y: 2 } }));
    await new Promise((r) => setTimeout(r, 50));
    expect(inputs).toEqual([{ type: 'click', x: 1, y: 2 }]);
    ws.close(); server.close();
  });
});
