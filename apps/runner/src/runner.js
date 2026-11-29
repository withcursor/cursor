import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { lstat, readFile } from 'node:fs/promises';
import { hostname, platform, tmpdir } from 'node:os';
import { join } from 'node:path';
import QRCode from 'qrcode';

export class DeviceRevoked extends Error { constructor() { super('device token was revoked'); this.status = 401; } }
const jsonHeaders = { 'content-type': 'application/json' };
export function textQrFrame(text) { return text.split('\n').filter((line) => line.trim()).join('\n'); }
export class FlotillaRunner {
  constructor({ server, dataDir = join(tmpdir(), 'flotilla-runner'), name = hostname(), platform: pf = platform(), fetchImpl = fetch, spawner = spawn, out = () => {} }) {
    if (!server) throw new Error('server is required');
    const serverUrl = new URL(server);
    const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(serverUrl.hostname);
    if (serverUrl.protocol !== 'https:' && !local) throw new Error('remote flotilla servers must use https');
    this.server = server.replace(/\/$/, ''); this.dataDir = dataDir; this.name = name; this.platform = pf;
    this.fetch = fetchImpl; this.spawner = spawner; this.out = out; this.session = null;
    this.configPath = join(dataDir, 'device.json');
  }
  config() {
    if (!existsSync(this.configPath)) return null;
    const config = JSON.parse(readFileSync(this.configPath, 'utf8'));
    return config.server === this.server ? config : null;
  }
  saveConfig(config) { mkdirSync(this.dataDir, { recursive: true, mode: 0o700 }); writeFileSync(this.configPath, JSON.stringify(config), { mode: 0o600 }); chmodSync(this.configPath, 0o600); }
  clearConfig() { rmSync(this.configPath, { force: true }); }
  clearDeviceToken() {
    const config = this.config();
    if (!config) return;
    delete config.token; delete config.device;
    if (config.auth) this.saveConfig(config); else this.clearConfig();
  }
  async req(path, { method = 'GET', body, token, cookie, csrf } = {}) {
    const headers = { ...jsonHeaders }; if (token) headers.authorization = `Bearer ${token}`; if (cookie) headers.cookie = cookie; if (csrf) headers['x-flotilla-csrf'] = csrf;
    const r = await this.fetch(`${this.server}/api/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (r.status === 401) throw new DeviceRevoked();
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error ?? `server returned ${r.status}`);
    return { data, headers: r.headers };
  }
  async signInEmail(email, password) {
    const r = await this.fetch(`${this.server}/api/v1/auth/login`, { method: 'POST', headers: jsonHeaders, body: JSON.stringify({ email, password }) });
    if (!r.ok) throw new Error('email sign-in failed');
    const data = await r.json(); if (data.twoStepRequired) throw new Error('two-step sign-in must be completed in the browser first');
    this.session = { cookie: (r.headers.get('set-cookie') ?? '').split(';')[0], csrfToken: data.csrfToken };
    return { userId: data.userId, method: 'email' };
  }
  async signInSso(provider, fixtureToken) {
    if (!['google', 'github'].includes(provider)) throw new Error('sso provider must be google or github');
    if (!fixtureToken) throw new Error(`${provider} sign-in requires the browser SSO provider flow`);
    this.session = { cookie: fixtureToken, csrfToken: undefined };
    return { method: provider, fixture: true };
  }
  async createPairingCode() {
    if (!this.session) throw new Error('sign in first');
    const { data } = await this.req('/devices/pairing-codes', { method: 'POST', body: {}, cookie: this.session.cookie, csrf: this.session.csrfToken });
    return data.code;
  }
  pairingLink(code) { return `${this.server}/#/settings/devices?pairing-code=${encodeURIComponent(code)}`; }
  async pair({ code, name = this.name, platform = this.platform }) {
    const { data } = await this.req('/device-pairing/pair', { method: 'POST', body: { code, name, platform } });
    const prior = this.config();
    this.saveConfig({ server: this.server, token: data.token, device: data.device, auth: this.session ?? prior?.auth });
    return data;
  }
  async heartbeat(status = 'online') {
    const config = this.config(); if (!config?.token) throw new Error('device is not paired');
    try { return (await this.req('/device-plane/heartbeat', { method: 'POST', token: config.token, body: { status } })).data; }
    catch (err) { if (err.status === 401) this.clearDeviceToken(); throw err; }
  }
  async pairInteractive({ email, password, provider, ssoToken, code, approvePollMs = 25, maxPolls = 200 }) {
    if (!code) {
      const savedAuth = this.config()?.auth;
      if (provider) await this.signInSso(provider, ssoToken);
      else if (email) await this.signInEmail(email, password);
      else if (savedAuth) this.session = savedAuth;
      else throw new Error('email sign-in or an SSO fixture is required for first-run pairing');
      code = await this.createPairingCode();
      const link = this.pairingLink(code); const qr = textQrFrame(await QRCode.toString(link, { type: 'terminal', small: true }));
      this.out(`Approve this device: ${link}`); this.out(`Pairing code: ${code}`); this.out(qr);
    }
    const paired = await this.pair({ code });
    let device = paired.device;
    for (let i = 0; device.trust === 'pending' && i < maxPolls; i++) {
      await new Promise((r) => setTimeout(r, approvePollMs));
      device = await this.heartbeat('online');
    }
    if (device.trust !== 'trusted') throw new Error('device was not approved in time');
    return { device, token: paired.token };
  }
  inhibitorCommand() {
    return this.platform === 'darwin'
      ? { command: 'caffeinate', args: ['-dimsu'] }
      : { command: 'systemd-inhibit', args: ['--what=sleep:idle', '--why=flotilla agent running', 'sleep', 'infinity'] };
  }
  async capture(command, args, cwd) {
    const child = this.spawner(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = ''; let stderr = '';
    child.stdout.on('data', (d) => { stdout += d; }); child.stderr.on('data', (d) => { stderr += d; });
    const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
    if (code !== 0) throw new Error(stderr.trim() || `${command} exited ${code}`);
    return stdout;
  }
  async deviceRequest(path, body) {
    const config = this.config(); if (!config?.token) throw new Error('device is not paired');
    return (await this.req(path, { method: 'POST', token: config.token, body })).data;
  }
  async checkpointWork(cwd, threadId) {
    const status = await this.capture('git', ['status', '--porcelain'], cwd).catch(() => '');
    if (!status.trim()) return { uploaded: false, reason: 'no uncommitted work' };
    const diff = await this.capture('git', ['diff', 'HEAD', '--'], cwd).catch(() => '');
    const untrackedNames = (await this.capture('git', ['ls-files', '--others', '--exclude-standard'], cwd).catch(() => '')).split('\n').filter(Boolean).slice(0, 100);
    const untracked = [];
    for (const name of untrackedNames) {
      try { const data = await readFile(join(cwd, name), 'utf8'); if (data.length <= 1_000_000) untracked.push({ name, data }); } catch { /* binary or unreadable files are represented by status only */ }
    }
    return this.deviceRequest('/device-resilience/checkpoints', { threadId, bundle: { status, diff, untracked, createdAt: new Date().toISOString() } });
  }
  async unpackDriveCopy(tarPath, homeDir = process.env.HOME ?? this.dataDir) {
    const target = join(homeDir, '.flotilla', 'drive');
    const marker = join(target, '.copy-complete');
    if (existsSync(marker)) return { unpacked: false, target, reason: 'copy already unpacked; background sync is not performed' };
    mkdirSync(target, { recursive: true });
    await this.capture('tar', ['-xf', tarPath, '-C', target], process.cwd());
    writeFileSync(marker, new Date().toISOString(), { mode: 0o600 });
    return { unpacked: true, target };
  }
  async importHistory(source, path, messages, { explicitOptIn = false, localOnly = true } = {}) {
    if (!messages) {
      const text = await readFile(path, 'utf8');
      messages = text.split('\n').filter((line) => line.trim()).map((line) => {
        const x = JSON.parse(line);
        return { role: x.role ?? (x.type === 'assistant' ? 'assistant' : 'user'), text: String(x.text ?? x.message ?? x.content ?? ''), at: x.at ?? x.timestamp };
      }).filter((x) => x.text);
    }
    return this.deviceRequest('/device-resilience/import-history', { source, path, explicitOptIn, localOnly, messages });
  }
  async executeHeadless(command, args = [], cwd = process.cwd()) {
    const device = await this.heartbeat('online');
    let inhibitor;
    if (device.settings?.keepAwakeWhileRunning) {
      const hold = this.inhibitorCommand();
      inhibitor = this.spawner(hold.command, hold.args, { cwd, stdio: 'ignore' }); inhibitor.on?.('error', () => {});
    }
    try {
      const child = this.spawner(command, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
      let stdout = ''; let stderr = '';
      child.stdout.on('data', (d) => { stdout += d; }); child.stderr.on('data', (d) => { stderr += d; });
      const code = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', resolve); });
      await this.heartbeat(code === 0 ? 'online' : 'offline').catch(() => undefined);
      if (code !== 0) throw new Error(`agent exited ${code}: ${stderr.trim()}`);
      return { stdout, stderr, exitCode: code };
    } finally { inhibitor?.kill?.(); }
  }
  async runOnce(command, args, cwd, threadId) {
    if (!this.config()?.token) {
      const config = this.config();
      if (config?.auth) {
        this.session = config.auth;
        try {
          const code = await this.createPairingCode(); const link = this.pairingLink(code);
          this.out(`Device was revoked. Approve re-pairing: ${link}`); this.out(`Pairing code: ${code}`); this.out(textQrFrame(await QRCode.toString(link, { type: 'terminal', small: true })));
          return { rePairRequired: true, pairingStarted: true, code, tokenCleared: true };
        } catch { return { rePairRequired: true, pairingStarted: false, tokenCleared: true }; }
      }
      return { rePairRequired: true, pairingStarted: false, tokenCleared: true };
    }
    try {
      const result = await this.executeHeadless(command, args, cwd);
      if (threadId) result.checkpoint = await this.checkpointWork(cwd, threadId).catch(() => ({ uploaded: false, reason: 'checkpoint failed' }));
      return result;
    }
    catch (err) { if (err.status === 401) return { rePairRequired: true, tokenCleared: !existsSync(this.configPath) }; throw err; }
  }
}
