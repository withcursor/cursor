import { authStore } from './auth/store.js';

const store = authStore(process.env.DATABASE_URL);
try {
  process.stdout.write(`${await store.getSetupToken()}\n`);
} finally {
  await store.pool.end();
}
