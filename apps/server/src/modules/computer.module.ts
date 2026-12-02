import Docker from 'dockerode';
import pg from 'pg';
import { ComputerService, DockerComputerDriver } from '../computer/index.js';

export default { name: 'computer', async start({ env }: { env: NodeJS.ProcessEnv }) {
  if (env.FLOTILLA_COMPUTER_REAPER === '0') return async () => undefined;
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL ?? 'postgres://postgres@postgres:5432/flotilla' });
  const svc = new ComputerService({ pool, driver: new DockerComputerDriver(new Docker()) });
  const timer = setInterval(() => { void svc.sleepIdle().catch(() => undefined); }, 60_000); timer.unref();
  return async () => { clearInterval(timer); await pool.end().catch(() => undefined); };
} };
