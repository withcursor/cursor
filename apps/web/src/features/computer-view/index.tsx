import { useParams } from 'react-router-dom';
import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/api.js';

type Frame = { base64: string; nativeDialogs: 'not-shown' };

/** Owner live computer view. Credentials and keystrokes are sent only while takeover is open and are never displayed or persisted by this page. */
export function ComputerView() {
  const { threadId = '' } = useParams();
  const [frame, setFrame] = useState<Frame | null>(null);
  const [open, setOpen] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  async function refresh() { setFrame(await api(`/threads/${threadId}/computer/frame`)); }
  useEffect(() => { void refresh(); const t = setInterval(() => void refresh().catch(() => undefined), 1000); return () => clearInterval(t); }, [threadId]);
  async function takeover() { await api(`/threads/${threadId}/computer/takeover`, { method: 'POST' }); setOpen(true); }
  async function release() { await api(`/threads/${threadId}/computer/takeover`, { method: 'DELETE' }); setOpen(false); }
  async function input(body: unknown) { if (open) await api(`/threads/${threadId}/computer/input`, { method: 'POST', body: JSON.stringify(body) }); }
  function click(e: React.MouseEvent<HTMLImageElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    void input({ type: 'click', x: Math.round(((e.clientX - r.left) / r.width) * 1280), y: Math.round(((e.clientY - r.top) / r.height) * 800) });
  }
  return <main>
    <h1>Computer</h1>
    <p>Native browser login dialogs are not shown. Use the credential card when the agent asks.</p>
    {open ? <button onClick={() => void release()}>Release computer</button> : <button className="needs-attention" onClick={() => void takeover()}>Take over</button>}
    {frame && <img ref={img} src={`data:image/png;base64,${frame.base64}`} alt="Captain computer screen" onClick={click} style={{ width: '100%', background: '#111' }} />}
    {open && <input aria-label="type into computer" onKeyDown={(e) => { if (e.key === 'Enter') { void input({ type: 'type', text: e.currentTarget.value }); e.currentTarget.value = ''; } else if (e.key.length === 1) void input({ type: 'key', key: e.key }); }} />}
  </main>;
}
export default { path: '/threads/:threadId/computer', element: <ComputerView />, nav: null };
