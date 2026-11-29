import { execFile, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type pg from 'pg';
import { localKms, type Kms } from '../secrets/vault.js';

const exec = promisify(execFile);
type Row = Record<string, any>;
export type ManagedGpgKey = { userId: string; fingerprint: string; publicKey: string; createdAt: string };
export class GitHubSigningStore {
  private kmsInstance?: Kms;
  constructor(readonly pool: pg.Pool, private readonly kmsFactory: () => Kms = () => localKms()) {}
  private get kms() { return (this.kmsInstance ??= this.kmsFactory()) }
  private async q(sql: string, args: unknown[] = []) { return (await this.pool.query(sql, args)).rows as Row[] }
  private view(r: Row): ManagedGpgKey { return { userId: r.user_id, fingerprint: r.fingerprint, publicKey: r.public_key, createdAt: new Date(r.created_at).toISOString() } }
  async get(userId: string): Promise<ManagedGpgKey | null> { const [r] = await this.q('SELECT * FROM managed_gpg_keys WHERE user_id=$1', [userId]); return r ? this.view(r) : null }
  async ensure(userId: string, email = `${userId}@flotilla.local`): Promise<ManagedGpgKey> {
    const existing = await this.get(userId);
    if (existing) return existing;
    const home = mkdtempSync(join(tmpdir(), 'flotilla-gpg-'));
    try {
      const batch = `Key-Type: eddsa\nKey-Curve: ed25519\nKey-Usage: sign\nName-Real: Flotilla managed commit key\nName-Email: ${email}\nExpire-Date: 0\n%no-protection\n%commit\n`;
      execFileSync('gpg', ['--batch','--pinentry-mode','loopback','--gen-key'], { env: { ...process.env, GNUPGHOME: home }, input: batch, stdio: ['pipe','pipe','pipe'] });
      const list = await exec('gpg', ['--batch','--with-colons','--fingerprint',email], { env: { ...process.env, GNUPGHOME: home } });
      const fingerprint = list.stdout.split('\n').find((l) => l.startsWith('fpr:'))?.split(':')[9];
      if (!fingerprint) throw new Error('gpg fingerprint missing');
      const publicKey = (await exec('gpg', ['--batch','--armor','--export',fingerprint], { env: { ...process.env, GNUPGHOME: home } })).stdout;
      const secret = (await exec('gpg', ['--batch','--armor','--export-secret-keys',fingerprint], { env: { ...process.env, GNUPGHOME: home } })).stdout;
      const sealed = this.kms.seal(Buffer.from(secret), `managed-gpg:${userId}`);
      const [r] = await this.q('INSERT INTO managed_gpg_keys (user_id,fingerprint,public_key,sealed_secret,key_id) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (user_id) DO NOTHING RETURNING *', [userId,fingerprint,publicKey,sealed,this.kms.keyId]);
      if (r) return this.view(r);
      const won = await this.get(userId);
      if (won) return won;
      throw new Error('managed key insert did not complete');
    } finally { rmSync(home, { recursive: true, force: true }) }
  }
  async secretArmor(userId: string): Promise<string> {
    const [r] = await this.q('SELECT sealed_secret FROM managed_gpg_keys WHERE user_id=$1', [userId]);
    if (!r) throw new Error('managed key not found');
    return this.kms.open(r.sealed_secret, `managed-gpg:${userId}`).toString('utf8');
  }
}
