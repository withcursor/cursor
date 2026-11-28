import { describe, expect, it } from 'vitest';
import { adapterManifests } from './models-catalog/store.js';
import { threadAdapterEntries } from './routes/threads.route.js';

describe('devin cli registration gate', () => {
  it('is absent by default and present only behind the explicit flag', () => {
    expect(threadAdapterEntries(false).map(([id]) => id)).not.toContain('devin');
    expect(adapterManifests(false).map((x) => x.id)).not.toContain('devin');
    expect(threadAdapterEntries(true).map(([id]) => id)).toContain('devin');
    expect(adapterManifests(true).map((x) => x.id)).toContain('devin');
  });
});
