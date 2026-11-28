#!/usr/bin/env node
import { unlinkSync } from 'node:fs';
import { createHostdServer, defaultSocketPath } from './index.js';

try {
  const tokenFile = process.env.FLOTILLA_HOSTD_TOKEN_FILE;
  if (!tokenFile) throw new Error('missing token-file configuration');
  const socketPath = process.env.FLOTILLA_HOSTD_SOCKET ?? defaultSocketPath();
  const server = await createHostdServer({ tokenFile, socketPath, dataDir: process.env.FLOTILLA_HOSTD_DATA_DIR });
  for (const sig of ['SIGINT', 'SIGTERM'] as const) process.once(sig, () => {
    server.close(() => { try { unlinkSync(socketPath); } catch { /* absent */ } process.exit(0); });
    setTimeout(() => process.exit(0), 1000).unref();
  });
  console.error('flotilla-hostd listening');
} catch {
  console.error('flotilla-hostd startup failed');
  process.exit(1);
}
