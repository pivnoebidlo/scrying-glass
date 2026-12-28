import { createHmac } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { RELAY_PROTOCOL, type RelayDelivery, type RelayMessage, type RelayReceipt } from '../shared/playerRelay';
import type { PlayerView } from '../shared/players';

const RETRY = 2500;

export function relayConfig(env: NodeJS.ProcessEnv) {
  const { SG_RELAY_URL: address, SG_RELAY_KEY: key, SG_RELAY_VAULT: folder, SG_RELAY_CARD: id } = env;
  if (!address || !key || !folder || !id || !/^[\w-]{32,128}$/.test(key)) return null;
  try {
    const url = new URL(address);
    if (url.username || url.password) return null;
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) return null;
    const vault = realpathSync(folder);
    const token = createHmac('sha256', key).update(JSON.stringify(['player', vault, id])).digest('base64url');
    const link = new URL(`/p/${token}`, url).href;
    const socket = new URL('/relay', url);
    socket.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return { key, vault, id, token, link, socket: socket.href };
  } catch {
    return null;
  }
}

export function relayMatchesVault(root: string | null, canonical: string): root is string {
  try { return !!root && realpathSync(root) === canonical; } catch { return false; }
}

export class PlayerRelay {
  private socket: WebSocket | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private snapshot: PlayerView | null = null;

  constructor(
    readonly config: NonNullable<ReturnType<typeof relayConfig>>,
    private deliver: (draft: RelayDelivery) => Promise<RelayReceipt>,
  ) {}

  sync(view: PlayerView | null) {
    if (!view) return this.stop();
    this.snapshot = view;
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.publish();
    } else if (!this.socket && !this.retry) this.connect();
  }

  stop() {
    this.snapshot = null;
    if (this.retry) clearTimeout(this.retry);
    this.retry = null;
    const old = this.socket;
    this.socket = null;
    old?.close();
  }

  private connect() {
    const socket = new WebSocket(this.config.socket, [RELAY_PROTOCOL, this.config.key]);
    this.socket = socket;
    socket.addEventListener('open', () => { if (this.socket === socket) this.publish(); });
    socket.addEventListener('message', (event) => void this.receive(socket, event.data));
    socket.addEventListener('close', () => {
      if (this.socket !== socket) return;
      this.socket = null;
      if (this.snapshot) this.retry = setTimeout(() => {
        this.retry = null;
        if (this.snapshot) this.connect();
      }, RETRY);
    });
  }

  private publish() {
    if (this.snapshot) this.send({ type: 'sheet', token: this.config.token, view: this.snapshot });
  }

  private send(message: RelayMessage) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  private async receive(socket: WebSocket, data: unknown) {
    if (this.socket !== socket || !this.snapshot || typeof data !== 'string') return;
    try {
      const draft = JSON.parse(data) as RelayDelivery;
      if (draft.type !== 'draft' || draft.token !== this.config.token || !/^[\w-]{36}$/.test(draft.id) || !Array.isArray(draft.changes)) return;
      const result = await this.deliver(draft);
      if (result !== 'busy' && this.socket === socket) this.send({ type: 'receipt', token: draft.token, id: draft.id, result });
    } catch {
      // The relay retains an unacknowledged draft and retries after reconnect.
      if (this.socket === socket) socket.close();
    }
  }
}
