import { RoomActivity } from './lssActivity';
import { app, safeStorage, shell } from 'electron';
import { createHash, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { RoomRules } from '../shared/lssRoom';
import { api, authorize, clientId, events, parseReturn, redirect, updateRoster } from './lssProtocol';
import { combatAction, sendHealth, type ConfirmedDamage } from './lssHealth';
import type { CombatCommand, HealthResult, RoomAction, RoomView } from '../shared/lssRoom';

interface Session {
  room: string;
  code: string;
  access: string;
  refresh: string;
  refreshId: string;
  expires: number;
  command?: boolean;
  write?: boolean;
}
class StorageFailure extends Error {}
class AuthFailure extends Error {}

function secure() {
  return safeStorage.isEncryptionAvailable() &&
    (process.platform !== 'linux' || safeStorage.getSelectedStorageBackend() !== 'basic_text');
}

async function tokens(params: Record<string, string>, signal: AbortSignal, previous?: Session): Promise<Session> {
  const response = await fetch(api + '/oauth/token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_id: clientId, ...params }),
  });
  if (!response.ok) throw response;
  const t = await response.json();
  const room = t.room_id ?? previous?.room;
  const code = previous?.code ?? t.room_code;
  if (![room, code, t.access_token, t.refresh_token].every(v => typeof v === 'string' && v) ||
      (previous && room !== previous.room) || !Number.isFinite(t.expires_in) || t.expires_in <= 0) throw new AuthFailure();
  // Persist the UUID for the *next* refresh together with its token, before any request can use it.
  const command = typeof t.scope === 'string' ? t.scope.split(/\s+/).includes('room:command') : previous?.command;
  return { room, code, command, write: !!(command && previous?.write), access: t.access_token, refresh: t.refresh_token, refreshId: randomUUID(),
    expires: Date.now() + Math.min(t.expires_in, 900) * 1000 };
}

export class LssRoom {
  private log = new RoomActivity();
  get activity() { return this.log.view; }
  view: RoomView = { status: 'idle', members: [] };
  private avatars = new Map<string, string>();
  avatar(id: string) { return this.avatars.get(id); }
  private key = '';
  private task = new AbortController();
  private pending?: ReturnType<typeof authorize>;
  private session?: Session;
  private refreshing?: Promise<Session>;
  private inFlight = new Set<string>();
  private commandError = false;

  constructor(private notify: (view: RoomView) => void, private onDamage?: ConfirmedDamage,
    private prepare?: (id: string, permitted: () => boolean) => Promise<boolean> | undefined) {}

  private show(status: RoomView['status'], members: RoomView['members'] = []) {
    this.view = { adventure: this.view.adventure, code: this.session?.code, members, status, write: !!this.session?.write, pending: [...this.inFlight], commandError: this.commandError };
    this.log.status(status);
    this.notify(this.view);
  }

  private stop() {
    this.refreshing = undefined;
    this.inFlight.clear();
    this.commandError = false;
    this.avatars.clear();
    this.task.abort();
    this.task = new AbortController();
    this.pending = undefined;
  }

  // Quitting is not a switch to local sheets. Keep the last view intact for
  // queued updates and abort the stream without publishing an idle room.
  shutdown() {
    this.stop();
    this.session = undefined;
  }

  private get file() {
    return path.join(app.getPath('userData'), 'lss-rooms', this.key);
  }

  private save(session: Session) {
    try {
      if (!secure()) throw new StorageFailure();
      fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
      fs.writeFileSync(this.file + '.tmp', safeStorage.encryptString(JSON.stringify(session)), { mode: 0o600 });
      fs.renameSync(this.file + '.tmp', this.file);
      this.session = session;
    } catch { throw new StorageFailure(); }
  }

  private rules?: RoomRules;

  select(root: string | null, adventure?: string, rules?: RoomRules) {
    const key = root && adventure && rules ? createHash('sha256').update(JSON.stringify([root, adventure])).digest('hex') : '';
    if (this.key === key && this.rules === rules) return;
    this.stop();
    this.log = new RoomActivity();
    this.key = key;
    this.rules = rules;
    this.session = undefined;
    this.view = { adventure: key ? adventure : undefined, status: 'idle', members: [] };
    if (key && fs.existsSync(this.file)) {
      try {
        if (!secure()) throw new StorageFailure();
        this.session = JSON.parse(safeStorage.decryptString(fs.readFileSync(this.file)));
      } catch { return this.show('storage'); }
      void this.stream(this.task.signal);
    } else this.show('idle');
  }

  private async access(signal: AbortSignal, rejected?: string): Promise<Session> {
    const session = this.session;
    if (!session || signal.aborted) throw new AuthFailure();
    if (this.refreshing) return this.refreshing;
    if (session.expires > Date.now() + 15000 && session.access !== rejected) return session;
    const refresh = tokens({ grant_type: 'refresh_token', refresh_token: session.refresh, refresh_id: session.refreshId }, signal, session)
      .then(next => {
        if (signal.aborted) throw new AuthFailure();
        this.save(next);
        return next;
      });
    this.refreshing = refresh;
    try { return await refresh; }
    finally { if (this.refreshing === refresh) this.refreshing = undefined; }
  }

  async health(member: string, amount: CombatCommand, valid: () => boolean, beforeSend?: () => boolean): Promise<HealthResult> {
    const current = () => valid() ? this.view.members.find(m => m.id === member) : undefined;
    const rules = this.rules;
    if (!rules) return 'unavailable';
    const hero = current();
    if (!hero || !this.session?.write || !this.session.command || this.view.status !== 'live' ||
        this.inFlight.has(member)) return 'unavailable';
    const granted = !!combatAction(rules, hero, amount);
    // Cold sheets may not yet advertise HP controls. Only queue a numeric
    // adjustment until its exact grant arrives. All other actions need a grant upfront.
    if (!granted && !(typeof amount === 'number' && Number.isSafeInteger(amount) && amount !== 0 &&
        !hero.damage && !hero.heal)) return 'unavailable';
    const wait = this.prepare?.(member, () => !!combatAction(rules, this.view.members.find(m => m.id === member), amount));
    if (!granted && !wait) return 'unavailable';
    const signal = this.task.signal;
    let result: HealthResult = 'unavailable';
    this.inFlight.add(member);
    this.show('live', this.view.members);
    try {
      if (wait && (!await wait || signal.aborted || this.view.status !== 'live' ||
          !combatAction(rules, current(), amount))) return 'unavailable';
      result = await sendHealth({
        rules, member, amount, signal, room: this.session.room, current, beforeSend, onDamage: this.onDamage,
        token: async rejected => {
          const session = await this.access(signal, rejected);
          if (!session.write) throw new AuthFailure();
          return session.access;
        },
      });
    } catch { result = 'unavailable'; }
    finally {
      if (!signal.aborted) {
        this.log.command(hero, amount, result);
        this.inFlight.delete(member);
        this.show(this.view.status, this.view.members);
      }
    }
    return result;
  }

  private restore(fallback: RoomView['status']) {
    this.stop();
    if (this.session) {
      this.commandError = fallback !== 'idle';
      void this.stream(this.task.signal);
    } else this.show(fallback);
  }

  act(action: RoomAction) {
    if (!this.key) return;
    if (action === 'disableHealth' || (action === 'enableHealth' && this.session?.command)) {
      if (!this.session || this.inFlight.size || this.pending || this.refreshing) return;
      try { this.save({ ...this.session, write: action === 'enableHealth' }); }
      catch { return this.show('storage'); }
      this.show(this.view.status, this.view.members);
    } else if (action === 'disconnect') {
      this.log = new RoomActivity();
      this.stop();
      try { fs.rmSync(this.file, { force: true }); } catch { return this.show('storage'); }
      this.session = undefined;
      this.show('idle');
    } else if (action === 'cancel' && this.pending) {
      this.restore('idle');
    } else if (!this.pending && !this.inFlight.size && (
      ((action === 'connect' || action === 'connectCommands') && ['idle', 'failed', 'denied', 'storage'].includes(this.view.status)) ||
      (action === 'enableHealth' && this.view.status === 'live'))) {
      if (!secure()) return this.show('storage');
      this.stop();
      const signal = this.task.signal;
      this.pending = authorize(this.key, this.view.adventure!, this.session?.room, action === 'enableHealth' || action === 'connectCommands');
      this.show('waiting');
      const fail = () => {
        if (!signal.aborted && this.pending) {
          this.restore('failed');
        }
      };
      void shell.openExternal(this.pending.url).catch(fail);
      void sleep(600000, undefined, { signal }).then(fail, () => {});
    }
  }

  receive(url: string) {
    if (!this.pending) return false;
    const result = parseReturn(url, this.pending.state);
    if (!result) return false;
    const { verifier, write } = this.pending;
    this.pending = undefined;
    if (result.denied) this.restore('denied');
    else {
      this.show('connecting');
      const signal = this.task.signal;
      void tokens({ grant_type: 'authorization_code', redirect_uri: redirect, code: result.code, code_verifier: verifier }, signal)
        .then(session => {
          if (signal.aborted) return;
          if (this.session && session.room !== this.session.room) throw new AuthFailure();
          session.write = write && !!session.command;
          this.commandError = write && !session.command;
          this.save(session);
          return this.stream(signal);
        }).catch(e => {
          if (signal.aborted) return;
          if (e instanceof StorageFailure) this.show('storage');
          else this.restore('failed');
        });
    }
    return true;
  }

  private async stream(signal: AbortSignal) {
    let delay = 1000;
    let unauthorized = false;
    while (!signal.aborted && this.session) {
      this.show('connecting');
      const connection = new AbortController();
      let watchdog: NodeJS.Timeout | undefined;
      const arm = () => {
        clearTimeout(watchdog);
        watchdog = setTimeout(() => connection.abort(), 65000);
      };
      let wait = 0;
      try {
        const session = await this.access(signal, unauthorized ? this.session.access : undefined);
        if (signal.aborted) return;
        arm();
        const response = await fetch(api + '/character-api/v1/rooms/' + encodeURIComponent(session.room) + '/events', {
          headers: { Authorization: 'Bearer ' + session.access, Accept: 'text/event-stream' },
          redirect: 'error', signal: AbortSignal.any([signal, connection.signal]),
        });
        if (signal.aborted) return;
        if (response.status === 401 && !unauthorized) {
          unauthorized = true;
          continue;
        }
        if (!response.ok || !response.body) throw response;
        unauthorized = false;
        const started = Date.now();
        for await (const event of events(response.body)) {
          if (signal.aborted) return;
          arm();
          if (Date.now() - started > 30000) delay = 1000;
          if (event.kind === 'heartbeat') continue;
          if (!this.rules) return;
          const members = updateRoster(this.rules, this.view.members, event.kind, event.data);
          this.log.update(members, event.kind === 'character' ? event.data?.characterId : undefined);
          if (event.kind === 'character') {
            const id = event.data?.characterId;
            const avatar = event.data?.snapshot?.avatar;
            if (typeof avatar === 'string' && members.some(m => m.id === id)) this.avatars.set(id, avatar);
            else this.avatars.delete(id);
          } else {
            for (const id of this.avatars.keys()) if (!members.some(m => m.id === id)) this.avatars.delete(id);
          }
          this.show('live', members);
        }
      } catch (e) {
        if (signal.aborted) return;
        if (e instanceof StorageFailure) return this.show('storage');
        if (e instanceof AuthFailure) return this.show('failed');
        if (e instanceof Response) {
          if (e.status === 429) wait = (Number(e.headers.get('Retry-After')) || 60) * 1000;
          else if (e.status < 500) return this.show('failed');
        }
      } finally {
        clearTimeout(watchdog);
        connection.abort();
      }
      if (signal.aborted) return;
      this.show('retry');
      await sleep(Math.max(wait, delay) + Math.random() * 500, undefined, { signal }).catch(() => {});
      delay = Math.min(delay * 2, 30000);
    }
  }
}
