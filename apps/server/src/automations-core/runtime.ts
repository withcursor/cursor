import { defaultRunner } from '../routes/threads.route.js';
import { adapterTextClient, resolveBackground, runWhenGate } from '../background-model/index.js';
import type { CancelAutomationRun, Gate, StartAutomationRun } from './index.js';

export function automationRuntimeDeps(): { startRun: StartAutomationRun; cancelRun: CancelAutomationRun; gate: Gate } {
  return {
    gate: runWhenGate(adapterTextClient, resolveBackground(process.env.DATABASE_URL)),
    startRun: async ({ threadId, prompt }) => (await defaultRunner().message(threadId, prompt, 'queue')).item?.id,
    cancelRun: async ({ threadId, inboxItemId }) => {
      if (!threadId) return;
      const runner = defaultRunner();
      if (inboxItemId) {
        const cancelled = await runner.inbox.cancel(threadId, inboxItemId).then(() => true).catch(() => false);
        if (cancelled) return;
      }
      await runner.stop(threadId);
    }
  };
}
