import { ComputerLiveService, type Queryable } from './index.js';
import { CdpWebSocketDriver } from '../computer-proxy/index.js';
import { defaultRunner } from '../routes/threads.route.js';

let cached: ComputerLiveService | undefined;
export function defaultComputerLiveService(): ComputerLiveService {
  return cached ??= new ComputerLiveService({
    pool: defaultRunner().pool as Queryable,
    cdp: new CdpWebSocketDriver(process.env.FLOTILLA_COMPUTER_CDP_URL ?? 'ws://127.0.0.1:9222'),
    events: defaultRunner().deps.store as never,
    computerOwnerId: process.env.FLOTILLA_COMPUTER_OWNER_ID
  });
}
