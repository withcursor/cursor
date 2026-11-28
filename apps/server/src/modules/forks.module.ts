import { forkStore } from '../forks/index.js';

export default {
  name: 'forks',
  async start() {
    const uninstall = forkStore().install();
    return async () => uninstall();
  }
};
