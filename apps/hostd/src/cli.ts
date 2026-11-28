#!/usr/bin/env node
import { createHostdServer, defaultSocketPath } from './index.js';

const tokenFile = process.env.FLOTILLA_HOSTD_TOKEN_FILE;
if (!tokenFile) throw new Error('FLOTILLA_HOSTD_TOKEN_FILE required');
await createHostdServer({ tokenFile, socketPath: process.env.FLOTILLA_HOSTD_SOCKET ?? defaultSocketPath(), dataDir: process.env.FLOTILLA_HOSTD_DATA_DIR });
console.error(`flotilla-hostd listening on ${process.env.FLOTILLA_HOSTD_SOCKET ?? defaultSocketPath()}`);
