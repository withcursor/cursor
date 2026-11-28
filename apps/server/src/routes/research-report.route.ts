import { Hono } from 'hono';
import { createHttpGate } from '../research/index.js';
import { sharedResearchStore } from './research.route.js';
import { CitationChecker, renderReport, type ResearchReport } from '../research-report/index.js';

export function createResearchReportRoute(store = sharedResearchStore) {
  const app = new Hono();
  app.post('/research/report/check', async (c) => {
    const report = await c.req.json() as ResearchReport;
    const gate = createHttpGate();
    const result = await new CitationChecker({ store, fetcher: async (url, init) => { await gate.assertAllowed(url); const r = await fetch(url, { method: init?.method ?? 'GET', redirect: 'manual' }); return { status: r.status }; } }).check(report);
    return c.json({ ...result, html: renderReport(report, result) }, result.ok ? 200 : 422);
  });
  return { basePath: '/api/v1', app, public: false };
}
export default createResearchReportRoute();
