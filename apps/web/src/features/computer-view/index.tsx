import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api.js';

type Frame = { base64: string; nativeDialogs: 'not-shown' };

/** Owner live computer view. Credentials and keystrokes are sent only while takeover is open and are never displayed or persisted by this page. */
export function ComputerView() {
  const threadId = location.hash.match(/^#\/threads\/([^/]+)\/computer/)?.[1] ?? '';
  const [frame, setFrame] = useState<Frame | null>(null);
  const [open, setOpen] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const ws = useRef<WebSocket | null>(null);
  useEffect(() => {
    const csrf = sessionStorage.getItem('csrf') ?? '';
    const socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/v1/threads/${threadId}/computer/live`, `flotilla-csrf-${encodeURIComponent(csrf)}`);
    ws.current = socket;
    socket.onmessage = (event) => { const msg = JSON.parse(String(event.data)) as { type?: string; base64?: string; nativeDialogs?: 'not-shown' }; if (msg.type === 'frame' && msg.base64) setFrame({ base64: msg.base64, nativeDialogs: 'not-shown' }); };
    socket.onclose = () => { if (ws.current === socket) ws.current = null; };
    return () => socket.close();
  }, [threadId]);
  async function takeover() { await api(`/threads/${threadId}/computer/takeover`, { method: 'POST' }); setOpen(true); }
  async function release() { await api(`/threads/${threadId}/computer/takeover`, { method: 'DELETE' }); setOpen(false); }
  async function input(body: unknown) { if (!open) return; if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify({ type: 'input', input: body })); else await api(`/threads/${threadId}/computer/input`, { method: 'POST', body: JSON.stringify(body) }); }
  function click(e: React.MouseEvent<HTMLImageElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    void input({ type: 'click', x: Math.round(((e.clientX - r.left) / r.width) * 1280), y: Math.round(((e.clientY - r.top) / r.height) * 800) });
  }
  return <main>
    <h1>Computer</h1>
    <p>Native browser login dialogs are not shown. Use the credential card when the agent asks.</p>
    {open ? <button onClick={() => void release()}>Release computer</button> : <button className="needs-attention" onClick={() => void takeover()}>Take over</button>}
    {frame && <img ref={img} src={`data:image/png;base64,${frame.base64}`} alt="Captain computer screen" onClick={click} style={{ width: '100%', background: '#111' }} />}
    {open && <input aria-label="type into computer" type="password" onKeyDown={(e) => { if (e.key === 'Enter') { void input({ type: 'type', text: e.currentTarget.value }); e.currentTarget.value = ''; } else if (e.key.length > 1) void input({ type: 'key', key: e.key }); }} />}
  </main>;
}
export default { path: '/threads/:threadId/computer', element: <ComputerView />, nav: null };
