// One private relay per GM key. The browser uses the regular sheet page and the desktop connects via WebSocket.
import { randomUUID, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { WebSocket, WebSocketServer } from 'ws';
import { PlayerServer } from '../../src/main/playerserver.ts';
import { RELAY_PROTOCOL, type RelayDelivery, type RelayMessage } from '../../src/shared/playerRelay.ts';
import type { AdvancementStatus } from '../../src/shared/advancement.ts';
import type { PlayerView } from '../../src/shared/players.ts';

interface Share {
  view: string;
  draft_id: string | null;
  changes: string | null;
  delivered: 0 | 1;
}

export async function startPlayerRelay(options: { key: string; database: string; root: string; port: number; host?: string }) {
  if (!/^[\w-]{32,128}$/.test(options.key)) throw new Error('Set SG_RELAY_KEY to a random base64url secret (at least 32 characters).');
  const expected = Buffer.from(options.key);
  const db = new DatabaseSync(options.database);
  db.exec(`CREATE TABLE IF NOT EXISTS shares (
    token TEXT PRIMARY KEY, view TEXT NOT NULL, draft_id TEXT, changes TEXT, delivered INTEGER NOT NULL DEFAULT 0
  )`);
  const get = db.prepare('SELECT * FROM shares WHERE token = ?');
  const share = (token: string) => get.get(token) as unknown as Share | undefined;
  const publish = db.prepare('INSERT INTO shares (token, view) VALUES (?, ?) ON CONFLICT(token) DO UPDATE SET view = excluded.view');
  const post = db.prepare('UPDATE shares SET draft_id = ?, changes = ?, delivered = 0 WHERE token = ? AND draft_id IS NULL');
  const delivered = db.prepare('UPDATE shares SET delivered = 1 WHERE token = ? AND draft_id = ?');
  const finish = db.prepare('UPDATE shares SET view = ?, draft_id = NULL, changes = NULL, delivered = 0 WHERE token = ? AND draft_id = ?');
  const sockets = new WebSocketServer({
    noServer: true, maxPayload: 2 * 1024 * 1024, perMessageDeflate: false,
    handleProtocols: () => RELAY_PROTOCOL,
  });
  let master: WebSocket | null = null;
  let published = new Set<string>();

  function offer(token: string) {
    if (!master || master.readyState !== WebSocket.OPEN || !published.has(token)) return;
    const row = share(token);
    if (!row?.draft_id || !row.changes || row.delivered) return;
    const draft: RelayDelivery = { type: 'draft', token, id: row.draft_id, changes: JSON.parse(row.changes) };
    master.send(JSON.stringify(draft));
  }

  function view(token: string): PlayerView | null {
    const row = share(token);
    if (!row) return null;
    const cached = JSON.parse(row.view) as PlayerView;
    if (!row.draft_id || !row.changes) return cached;
    const submission: AdvancementStatus = { id: row.draft_id, status: 'pending', changes: JSON.parse(row.changes) };
    return { ...cached, advancement: { submission } };
  }

  const http = new PlayerServer({
    view, portrait: async () => null, entry: () => null, act: async () => false,
    submitAdvancement: async (token, value) => {
      if (!Array.isArray(value) || !value.length || value.length > 100) return false;
      if (!post.run(randomUUID(), JSON.stringify(value), token).changes) return false;
      offer(token);
      http.refresh();
      return true;
    },
  }, options.root);

  function receive(message: RelayMessage) {
    if (!message || typeof message.token !== 'string' || !/^[\w-]{43}$/.test(message.token)) return;
    const { token } = message;
    if (message.type === 'sheet' && message.view?.advancement && message.view.card) {
      const next = { ...message.view, relay: true, portrait: null, live: null, puzzle: null, entries: [], conditions: [] };
      const row = share(token);
      const decision = message.view.advancement.submission;
      const serialized = JSON.stringify(next);
      if (row?.draft_id && decision?.id === row.draft_id && decision.status !== 'pending') {
        finish.run(serialized, token, row.draft_id);
      } else if (row?.view !== serialized) {
        publish.run(token, serialized);
      }
      published.add(token);
      http.refresh();
      offer(token);
    } else if (message.type === 'receipt' && published.has(token) && typeof message.id === 'string') {
      if (message.result === 'received') delivered.run(token, message.id);
      if (message.result === 'rejected') {
        const cached = view(token);
        if (!cached) return;
        const submission: AdvancementStatus = { id: message.id, status: 'returned', changes: [] };
        finish.run(JSON.stringify({ ...cached, advancement: { submission } }), token, message.id);
        http.refresh();
      }
    }
  }

  http.onUpgrade = (req, socket, head) => {
    const [protocol, secret, ...rest] = (req.headers['sec-websocket-protocol'] ?? '').split(',').map((part) => part.trim());
    const supplied = Buffer.from(secret ?? '');
    if (req.url !== '/relay' || protocol !== RELAY_PROTOCOL || rest.length || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      return;
    }
    sockets.handleUpgrade(req, socket, head, (ws) => {
      master?.terminate();
      master = ws;
      published = new Set();
      ws.on('error', () => ws.terminate());
      ws.on('message', (raw, binary) => {
        if (binary || ws !== master) return;
        try {
          receive(JSON.parse(raw.toString()) as RelayMessage);
        } catch {
          ws.close(1007);
        }
      });
      ws.on('close', () => {
        if (master === ws) master = null;
      });
    });
  };
  let port: number;
  try {
    port = await http.listen(options.port, options.host ?? '127.0.0.1');
  } catch (error) {
    sockets.close();
    db.close();
    throw error;
  }
  const ping = setInterval(() => { if (master?.readyState === WebSocket.OPEN) master.ping(); }, 25_000);
  return {
    port,
    async close() {
      clearInterval(ping);
      master?.terminate();
      sockets.close();
      await http.close();
      db.close();
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const database = process.env['SG_RELAY_DB'];
  const key = process.env['SG_RELAY_KEY'];
  if (!database || !key) throw new Error('Set SG_RELAY_DB and SG_RELAY_KEY.');
  const root = process.env['SG_RELAY_ASSETS'] ?? path.resolve(import.meta.dirname, '../../out/renderer');
  const relay = await startPlayerRelay({ key, database, root, port: Number(process.env['SG_RELAY_PORT'] ?? 47830), host: process.env['SG_RELAY_HOST'] });
  console.log(`Player relay listening on port ${relay.port}`);
  process.once('SIGINT', () => void relay.close());
  process.once('SIGTERM', () => void relay.close());
}
