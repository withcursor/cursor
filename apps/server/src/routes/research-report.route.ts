import { Hono } from 'hono';
import { MemoryFetchStore } from '../research/index.js';
import { CitationChecker, renderReport, type ResearchReport } from '../research-report/index.js';

const sharedStore = new MemoryFetchStore();
export function createResearchReportRoute(store = sharedStore) {
  const app = new Hono();
  app.post('/research/report/check', async (c) => {
    const report = await c.req.json() as ResearchReport;
    const result = await new CitationChecker({ store }).check(report);
    return c.json({ ...result, html: renderReport(report, result) }, result.ok ? 200 : 422);
  });
  return { basePath: '/api/v1', app, public: false };
}
export default createResearchReportRoute();
