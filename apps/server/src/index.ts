import { serve } from '@hono/node-server';
import { createApp, startModules } from './loader.js';
import { attachComputerLiveWebSocket } from './computer-live/ws.js';
import { attachMachineDesktopWebSocket } from './machine-desktop/ws.js';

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
