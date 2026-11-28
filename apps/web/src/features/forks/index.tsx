import React from 'react';

export type ForkKind = 'side' | 'fork' | 'fork-summary';
export type ForkAction = { kind: ForkKind; label: 'Fork' | 'Side chat' };

/** Selection menu model: a non-empty passage can seed either fork shape. */
export function passageActions(passage: string): ForkAction[] {
  return passage.trim() ? [{ kind: 'fork', label: 'Fork' }, { kind: 'side', label: 'Side chat' }] : [];
}
export function forkSlash(text: string): { kind: ForkKind; question?: string } | null {
  const m = /^\/(fork-summary|fork|side)(?:\s+([\s\S]*))?$/.exec(text.trimStart());
  return m ? { kind: m[1] as ForkKind, question: m[2]?.trim() || undefined } : null;
}
/** Forks are conversation tabs, not replacement navigation. Browser popup blocking falls back to the current tab. */
export function openThreadTab(threadId: string, win: Pick<Window, 'open'> & { location?: Location } = window): void {
  const url = `#/threads/${threadId}`;
  if (!win.open(url, '_blank') && win.location) win.location.hash = url;
}
export function PassageForkActions({ passage, onFork }: { passage: string; onFork(kind: ForkKind, passage: string): void }) {
  const actions = passageActions(passage);
  if (!actions.length) return null;
  return <div className='fork-actions' role='menu' aria-label='selected passage actions'>{actions.map((a) => <button key={a.kind} type='button' onClick={() => onFork(a.kind, passage)}>{a.label}</button>)}</div>;
}
