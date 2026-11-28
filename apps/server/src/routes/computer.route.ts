import { Hono, type Context } from 'hono';
import { ComputerService, DockerComputerDriver, type Queryable } from '../computer/index.js';
import { defaultRunner } from './threads.route.js';
import Docker from 'dockerode';

const userId = (c: Context) => c.get('userId') as string;
export function createComputerRoute(service?: ComputerService) {
  const svc = () => service ?? new ComputerService({ pool: defaultRunner().pool as Queryable, driver: new DockerComputerDriver(new Docker()), idleMin: Number(process.env.FLOTILLA_COMPUTER_IDLE_MIN) || 15, maxScreens: Number(process.env.FLOTILLA_COMPUTER_MAX_SCREENS) || 4 });
  const app = new Hono();
  app.get('/computer', async (c) => c.json(await svc().ensure(userId(c))));
  app.post('/computer/wake', async (c) => c.json(await svc().wake(userId(c))));
  return { basePath: '/api/v1', app, public: false };
}
export default createComputerRoute();
