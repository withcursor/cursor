import { Hono, type Context } from 'hono';
import type { SkillCaptureService } from '../skill-capture/index.js';

const userId = (c: Context) => c.get('userId') as string;
export function createSkillCaptureRoute(service: SkillCaptureService) {
  const app = new Hono();
  app.post('/skills/capture/sync', async (c) => c.json(await service.syncApprovals(userId(c))));
  return { basePath: '/api/v1', app, public: false };
}
export default { basePath: '/api/v1', app: new Hono(), public: false };
