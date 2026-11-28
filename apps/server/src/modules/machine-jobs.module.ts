import { machineJobsStore } from '../machine-jobs/index.js';
import { onAfterRun } from '../runner/runner.js';

/** Automation run completion write-back for automation machine runs. */
export default {
  name: 'machine-jobs',
  async start() {
    const unregister = onAfterRun(async ({ thread, runId, state }) => {
      await machineJobsStore().automationRunFinished({ threadId: String(thread.id), runId, state }).catch((err) => console.warn('automation run completion', (err as Error).message));
    });
    return async () => { unregister(); };
  }
};
