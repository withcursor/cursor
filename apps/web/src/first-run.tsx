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
  return <section className="empty first-run">
    <div><h2>Connect an agent</h2><p>Sign in with the vendor's official CLI, then check again.</p></div>
    <div className="first-run-agents">
      {agents.map((a) => <div className="first-run-agent" key={a.name}>
        <strong>{a.name}</strong><code>{a.command}</code>
        <button onClick={() => void check(a.provider)}>Check again</button>
      </div>)}
    </div>
    <button className="link" onClick={() => void demo()}>Or try the demo agent</button>
  </section>;
}
