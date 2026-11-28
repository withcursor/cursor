import { Hono, type Context } from 'hono';
import pg from 'pg';
import { SkillCaptureService } from '../skill-capture/index.js';
import { DriveStore } from '../drive-core/store.js';
import { SkillStore } from '../skills/store.js';

const userId = (c: Context) => c.get('userId') as string;
export function createSkillCaptureRoute(service: Pick<SkillCaptureService,'syncApprovals'>) {
  const app = new Hono();
  app.post('/skills/capture/sync', async (c) => c.json(await service.syncApprovals(userId(c))));
  return { basePath: '/api/v1', app, public: false };
}
let shared: SkillCaptureService | undefined;
function defaultService(): SkillCaptureService {
  if (!shared) {
    const url = process.env.DATABASE_URL ?? 'postgres://postgres@postgres:5432/flotilla';
    shared = new SkillCaptureService({ pool: new pg.Pool({ connectionString: url }), drive: new DriveStore(url), skills: new SkillStore(url) });
  }
  return shared;
}
export default createSkillCaptureRoute({ syncApprovals: (user) => defaultService().syncApprovals(user) });
