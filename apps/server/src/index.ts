import { serve } from '@hono/node-server';
import { assertLocalModeSafe, authMode } from './auth/local.js';
import { createApp, startModules } from './loader.js';
import { attachComputerLiveWebSocket } from './computer-live/ws.js';
import { attachMachineDesktopWebSocket } from './machine-desktop/ws.js';

try {
  assertLocalModeSafe(authMode());
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}
const app = await createApp();
const stopModules = await startModules();
const server = serve({ fetch: app.fetch, port: 8080 }, (info) => {
  console.log(`server listening on ${info.port}`);
});
attachComputerLiveWebSocket(server as never);
attachMachineDesktopWebSocket(server as never);

async function shutdown(): Promise<void> {
  await stopModules();
  server.close();
  process.exit(0);
}

process.once('SIGTERM', () => void shutdown());
process.once('SIGINT', () => void shutdown());
