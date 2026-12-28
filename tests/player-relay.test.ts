import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { startPlayerRelay } from '../server/src/player-relay';
import { RELAY_PROTOCOL, type RelayDelivery, type RelayMessage } from '../src/shared/playerRelay';
import type { PlayerView } from '../src/shared/players';

const event = (socket: WebSocket, type: string) => new Promise<Event>((resolve) => socket.addEventListener(type, resolve, { once: true }));
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));

async function until(test: () => Promise<boolean>) {
  for (let i = 0; i < 80; i++) {
    if (await test()) return;
    await tick();
  }
  throw new Error('Timed out waiting for the relay');
}

it('keeps an offline draft through restart and publishes the review decision', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sg-relay-'));
  const key = randomBytes(32).toString('base64url');
  const token = randomBytes(32).toString('base64url');
  const options = { root, database: path.join(root, 'relay.sqlite'), key, port: 0 };
  const view: PlayerView = {
    lang: 'en', card: { format: 1, id: '', name: 'Test', kind: 'character', system: 'dnd5e-2024', lang: 'en', stats: { level: 4 }, portraits: [], tags: [], notes: '' },
    portrait: null, live: null, usage: {}, advancement: {}, entries: [], conditions: [], puzzle: null,
  };
  let relay = await startPlayerRelay(options);
  const http = () => `http://127.0.0.1:${relay.port}/api/${token}/`;
  const websocket = (secret = key) => new WebSocket(`ws://127.0.0.1:${relay.port}/relay`, [RELAY_PROTOCOL, secret]);
  const read = async () => await (await fetch(http() + 'view')).json() as PlayerView;
  const send = (socket: WebSocket, message: RelayMessage) => socket.send(JSON.stringify(message));
  const changes = [{ key: 'level', before: 4, after: 5 }];

  try {
    const invalid = websocket(randomBytes(32).toString('base64url'));
    await event(invalid, 'error');
    let gm = websocket();
    await event(gm, 'open');
    send(gm, { type: 'sheet', token, view });
    await until(async () => (await fetch(http() + 'view')).ok);
    const closed = event(gm, 'close');
    gm.close();
    await closed;
    expect(await read()).toMatchObject({ relay: true, card: { stats: { level: 4 } } });
    const submit = () => fetch(http() + 'advancement', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes) });
    expect((await submit()).status).toBe(204);
    expect((await submit()).status).toBe(400);

    await relay.close();
    relay = await startPlayerRelay(options);
    const pending = (await read()).advancement?.submission;
    expect(pending).toMatchObject({ status: 'pending', changes });
    gm = websocket();
    await event(gm, 'open');
    const message = event(gm, 'message');
    send(gm, { type: 'sheet', token, view });
    const draft = JSON.parse((await message as MessageEvent).data as string) as RelayDelivery;
    expect(draft).toEqual({ type: 'draft', token, id: pending?.id, changes });
    send(gm, { type: 'receipt', token, id: draft.id, result: 'received' });
    expect((await read()).advancement?.submission?.status).toBe('pending');
    send(gm, { type: 'sheet', token, view: { ...view, card: { ...view.card, stats: { level: 5 } }, advancement: { submission: { id: draft.id, status: 'accepted', changes } } } });
    await until(async () => (await read()).advancement?.submission?.status === 'accepted');
    expect((await read()).card.stats).toEqual({ level: 5 });
  } finally {
    await relay.close();
    rmSync(root, { force: true, recursive: true });
  }
}, 10_000);
