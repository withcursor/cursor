import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { forkSlash, openThreadTab, passageActions, PassageForkActions } from './index.js';

describe('fork and side-chat web actions', () => {
  it('CAPY-065: selecting a passage offers Fork and Side chat actions', () => {
    expect(passageActions('a useful passage').map((x) => x.label)).toEqual(['Fork', 'Side chat']);
    expect(passageActions(' ')).toEqual([]);
    const html = renderToStaticMarkup(<PassageForkActions passage='a useful passage' onFork={() => undefined} />);
    expect(html).toContain('Fork'); expect(html).toContain('Side chat'); expect(html).toContain('selected passage actions');
  });
  it('CAPY-063/064: slash commands and created threads use a new tab', () => {
    expect(forkSlash('/side why?')).toEqual({ kind: 'side', question: 'why?' });
    expect(forkSlash('/fork')).toEqual({ kind: 'fork', question: undefined });
    expect(forkSlash('/fork-summary')).toEqual({ kind: 'fork-summary', question: undefined });
    expect(forkSlash('/btw no')).toBeNull();
    const opened: string[] = [];
    openThreadTab('thr_x', { open: (url?: string | URL) => { opened.push(String(url)); return {} as Window; } } as never);
    expect(opened).toEqual(['#/threads/thr_x']);
  });
});
