/** First-run empty state: one clear next step when the owner has no agent connection yet. */
import { api } from './lib/api.js';

export type FirstRunConnection = { adapter?: string; kind?: string; status?: string; enabled?: boolean; provider?: string };

/** Free fake models ship in every install; a real agent is an enabled, non-failed Claude Code or Codex connection. */
export function hasAgentConnection(connections: FirstRunConnection[]): boolean {
  return connections.some((c) => c.enabled !== false && c.status !== 'failed' && c.kind !== 'free' && (c.adapter === 'claude-code' || c.adapter === 'codex'));
}
export function showFirstRun(threadCount: number, connections: FirstRunConnection[]): boolean {
  return threadCount === 0 && !hasAgentConnection(connections);
}

const agents = [
  { name: 'Claude Code', command: 'claude auth login', provider: 'claude-code-subscription' },
  { name: 'Codex', command: 'codex login', provider: 'codex-subscription' }
];

export function FirstRunEmpty({ connections, onCheck }: { connections: FirstRunConnection[]; onCheck: () => void }) {
  const check = async (provider: string) => {
    if (!connections.some((c) => c.provider === provider)) await api('/connections', { method: 'POST', body: JSON.stringify({ provider }) }).catch(() => null);
    onCheck();
  };
  const demo = async () => {
    const thread = await api('/threads', { method: 'POST', body: JSON.stringify({ title: 'Demo agent', prompt: 'Show me what you can do.', engine: { adapter: 'fake' } }) });
    location.hash = `#/threads/${thread.id}`;
  };
  const scrollToAgents=()=>document.getElementById('connect-agent-options')?.scrollIntoView({block:'center'});
  return <section className="empty first-run crt">
    <div className="welcome-copy">
      <div className="brand welcome-brand"><img className="brand-mark" src="/brand/cursor-mark.svg" alt=""/><span className="brand-wordmark">Cursor</span></div>
      <h1>your fleet, on station.</h1>
      <div className="welcome-actions"><button className="primary" onClick={scrollToAgents}>Connect an agent</button><button onClick={() => void demo()}>Or try the demo agent</button></div>
      <p>Local first-run setup. Vendor credentials stay with the vendor session or sealed server storage.</p>
    </div>
    <div className="welcome-panel" id="connect-agent-options">
      <div className="welcome-step"><b>01</b><div><h2>Connect an agent</h2><p>Claude Code, Codex, or another installed adapter.</p></div></div>
      <div className="first-run-agents">
        {agents.map((a) => <div className="first-run-agent" key={a.name}>
          <strong>{a.name}</strong><code>{a.command}</code>
          <button onClick={() => void check(a.provider)}>Check again</button>
        </div>)}
      </div>
      <div className="welcome-step"><b>02</b><div><h2>Choose a project</h2><p>The thread composer uses the projects already configured on this server.</p></div></div>
      <div className="welcome-step"><b>03</b><div><h2>Launch with a hard cap</h2><p>Start small, watch the cost instrument, and raise only when asked.</p></div></div>
    </div>
  </section>;
}
