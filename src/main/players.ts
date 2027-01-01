import { sharedHandout } from '../modules/handouts/reveal';
// The players' sheets: the links (one token for a character, kept in <userData>/players.json so a saved link works
// from game to game), the party of the current adventure and the server (on only when the GM turns it on).
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { resolveSheetStyle } from '../shared/sheetTheme';
import { adventureTheme, currentSystem, visibleIn } from '../shared/adventures';
import { refKey, type Card, type CardRef, type CardScope } from '../shared/cards';
import { entryTitle, parseEntry, searchKey, type BuiltinBook, type Entry } from '../shared/compendium';
import { bookIndex, entryNamesOf, namesInText, publicEntry, sheetText, type BookEntry, type BookIndex } from '../shared/playerbook';
import { checkAction, lanAddresses, playerCard, playerLive, type PlayerStatus, type PlayerView, type PlayerRoll } from '../shared/players';
import { applyTap } from '../shared/riddles';
import type { AppState } from '../shared/types';
import { allFiles, dirname } from '../shared/vault';
import { roomRulesFor, trustedSheetEntry, familyOf, hasInventory, importersOf, inventoryEntryTypes, sheetInventory, sheetEntryTypes, systemOf } from '../systems';
import { sheetAdvancement, sheetResources } from '../systems/packs';
import { folderOf, getCard, importerTableOf, libraryPath, listCards, resolveInLibrary, updateInventory } from './cards';
import { healthAction, type HealthAction } from '../shared/health';
import { conditionsOf, levelOf, type ConditionEdit } from '../modules/initiative/conditions';
import { healthOf, localHealthMax } from '../modules/initiative/health';
import { inventoryAction } from '../shared/inventory';
import { builtinEntries, entries } from './compendium';
import { linkedId, type CombatCommand, type HealthResult, type RoomMember } from '../shared/lssRoom';
import { combatAction } from './lssHealth';
import { PhoneRoom } from './lssPhone';
import { PlayerServer } from './playerserver';
import { packBooks } from './syspacks';
import { PlayerRelay, relayConfig, relayMatchesVault } from './playerRelay';
import type { RelayDelivery, RelayReceipt } from '../shared/playerRelay';

export const PLAYER_PORT = 47820;
const PORTRAIT = 320;
// How long the compendium read from files stands: the GM's edits reach the phones within this time.
const BOOK_LIFE = 30_000;

interface Link {
  // The vault it belongs to: ids of cards are only unique inside one.
  vault: string;
  scope: CardScope;
  id: string;
}

interface Deps {
  revealNote?(id: string, answer: string): Promise<boolean>;
  lssCommand(member: string, command: CombatCommand, valid: () => boolean): Promise<HealthResult>;
  file: string;
  // The built pages.
  root: string;
  state(): AppState;
  vaultRoot(): string | null;
  resolveInVault(rel: string): string | null;
  thumbnail(file: string, width: number): Promise<string | null>;
  // An action of the module, as the GM's window does it.
  rest(ref: CardRef, request: import('../shared/rest').RestRequest, valid: () => boolean): Promise<boolean>;
  editSheet(ref: CardRef, action: HealthAction | ConditionEdit, valid: () => boolean): Promise<boolean>;
  dispatch(name: string, payload: unknown): Promise<unknown>;
  submitAdvancement(ref: CardRef, raw: unknown): Promise<boolean>;
  receiveRelayDraft(ref: CardRef, draft: RelayDelivery): Promise<RelayReceipt>;
  // A roll from a phone, for the GM's log; `who` — the character of the link, never what the phone says.
  roll(who: string, roll: PlayerRoll): void;
  // The status changed: to the windows.
  notify(status: PlayerStatus): void;
  // The active tile puzzle (set by the GM window via IPC); null if none.
  puzzleOf(): import('../shared/riddles').ActivePuzzle | null;
  // Apply a phone tap: update the puzzle play state and rewrite the sketch handout.
  updatePuzzlePlay(play: import('../shared/riddles').Play): Promise<void>;
}

let deps: Deps;
let links: Record<string, Link> = {};
let server: PlayerServer | null = null;
let error: string | undefined;
let sent = '';
let timer: ReturnType<typeof setTimeout> | null = null;
let relay: PlayerRelay | null = null;

export function initPlayers(d: Deps) {
  deps = d;
  try {
    if (existsSync(d.file)) links = JSON.parse(readFileSync(d.file, 'utf8')).links ?? {};
  } catch {
    links = {}; // A broken file: new links, nothing worse.
  }
  const config = relayConfig(process.env);
  if (config) {
    relay = new PlayerRelay(config, (draft) => relayMatchesVault(deps.vaultRoot(), config.vault)
      ? deps.receiveRelayDraft({ scope: 'vault', id: config.id }, draft)
      : Promise.resolve('busy'));
  }
}

const saveLinks = () => writeFileSync(deps.file, JSON.stringify({ links }, null, 2));
const cardOf = (l: Link) => l.vault === deps.vaultRoot() ? getCard({ scope: l.scope, id: l.id }) : null;

function tokenOf(ref: CardRef): string {
  const vault = deps.vaultRoot() ?? '';
  const found = Object.entries(links).find(([, l]) => l.vault === vault && l.scope === ref.scope && l.id === ref.id);
  if (found) return found[0];
  const token = randomBytes(24).toString('base64url');
  links[token] = { vault, scope: ref.scope, id: ref.id };
  saveLinks();
  return token;
}

// ---------- The compendium for phones ----------
interface Source extends BookEntry {
  system?: string;
  lang?: string;
  builtin: boolean;
}
let read: { at: number; adventure: string | null; lang: string; list: Source[] } | null = null;

const own = (text: string, title: string, rank: number): Source => {
  const entry = parseEntry(text, title);
  return { entry, names: entryNamesOf(entry), rank, builtin: false };
};
const builtin = (b: BuiltinBook): Source[] =>
  b.entries.map((e) => ({ entry: e, names: entryNamesOf(e, [e.en, e.ru]), rank: 2, system: b.system, lang: b.lang, builtin: true }));

function readBook(): Source[] {
  const state = deps.state();
  const fresh = read && Date.now() - read.at < BOOK_LIFE && read.adventure === state.adventures.current && read.lang === state.vault.lang;
  if (fresh) return read!.list;
  const tree = state.vault.tree;
  const vaultFiles = tree ? allFiles(tree, 'entry').filter((f) => visibleIn(state.adventures, dirname(f.path))) : [];
  const list = [
    ...vaultFiles.flatMap((f) => {
      const text = entries.read(deps.resolveInVault, f.path);
      return text === null ? [] : [own(text, entryTitle(f.path), 0)];
    }),
    ...entries.listLibrary(libraryPath()).map((f) => own(f.text, entryTitle(f.path), 1)),
    ...[...builtinEntries(), ...packBooks()].flatMap(builtin),
  ];
  read = { at: Date.now(), adventure: state.adventures.current, lang: state.vault.lang, list };
  return list;
}

// Of the built-in books, the card's system and the GM's language come first (the other edition is a fallback).
function ranked(list: Source[], system: string, lang: string): Source[] {
  const family = familyOf(system);
  return list
    .filter((s) => !s.builtin || familyOf(s.system!) === family)
    .map((s) => (s.builtin ? { ...s, rank: 2 + (s.system === system ? 0 : 2) + (s.lang === lang ? 0 : 1) } : s));
}

export function inventorySuggestions(system: string, query: string): string[] {
  const term = searchKey(query.trim().slice(0, 120));
  if (term.length < 2 || !hasInventory(system)) return [];
  const types = new Set(inventoryEntryTypes(system));
  const list = ranked(readBook().filter((s) => s.builtin && types.has(s.entry.type)), system, deps.state().vault.lang);
  const titles = list
    .filter((s) => s.names.some((name) => searchKey(name).includes(term)))
    .sort((a, b) => a.rank - b.rank);
  return [...new Set(titles.map((s) => s.entry.title))].slice(0, 8);
}

// A player can type any item name. Never use that to look up private GM entries.
const itemBooks = new WeakMap<Source[], Map<string, BookIndex>>();
function inventoryBook(card: Card, usage: import('../shared/players').PlayerUsage) {
  const found = new Map<string, Entry>();
  if (card.kind !== 'character' || !hasInventory(card.system)) return found;
  const items = sheetInventory(card, usage);
  if (!items.length) return found;
  const list = readBook();
  const cache = itemBooks.get(list) ?? new Map<string, BookIndex>();
  itemBooks.set(list, cache);
  let index = cache.get(card.system);
  if (!index) {
    const types = new Set(inventoryEntryTypes(card.system));
    index = bookIndex(ranked(list.filter(s => s.builtin && types.has(s.entry.type)), card.system, deps.state().vault.lang));
    cache.set(card.system, index);
  }
  for (const item of items) {
    const entry = index.get(searchKey(item.name.trim()))?.entry;
    if (entry) found.set(item.id, entry);
  }
  return found;
}

function inventorySuggestionsFor(token: string, query: string): string[] {
  const link = Object.hasOwn(links, token) ? links[token] : undefined;
  const card = link && cardOf(link);
  return card?.kind === 'character' ? inventorySuggestions(card.system, query) : [];
}

interface SheetBook {
  from: Source[];
  names: string[];
  sheet: BookIndex;
  rules: BookIndex;
}
const books = new WeakMap<object, SheetBook>();

function bookOf(card: { system: string; stats: unknown }): SheetBook {
  const list = readBook();
  const known = books.get(card);
  if (known?.from === list) return known;
  const all = ranked(list, card.system, deps.state().vault.lang);
  const types = new Set(sheetEntryTypes(card.system));
  const aliases = Object.assign({}, ...importersOf(card.system).map((imp) => imp.table?.aliases?.(importerTableOf(imp.id)) ?? {})) as Record<string, string>;
  // A downloaded pack must not grant access to new kinds of private GM entries.
  const sheet = bookIndex(all.filter(s => types.has(s.entry.type) && (s.builtin || trustedSheetEntry(card.system, s.entry.type))), aliases);
  const book = { from: list, sheet, names: namesInText(sheet, sheetText(card.stats)), rules: bookIndex(all.filter((s) => s.entry.type !== 'note')) };
  books.set(card, book);
  return book;
}

function conditionEntry(book: SheetBook, system: string, condition: string): Entry | null {
  const names = systemOf(system).tracker?.conditions.entry?.(condition) ?? [condition];
  for (const n of [...names, condition, condition.replace(/\s+\d+$/, '')]) {
    const hit = book.rules.get(searchKey(n.trim()));
    if (hit) return hit.entry;
  }
  return null;
}

const phones = new PhoneRoom();
interface Grant {
  member: RoomMember;
  nonce: string;
  busy: boolean;
}
// Local QR permissions deliberately never go into players.json or the adventure.
const grants = new Map<string, Grant>();
const sheetActions = new Set(['hp.temp.set', 'condition.add', 'condition.remove', 'exhaustion.adjust',
  'resource.current.adjust', 'resource.current.reset']);

function targetOf(token: string) {
  const link = Object.hasOwn(links, token) && links[token];
  if (!server || !link) return;
  const card = cardOf(link);
  const id = card && linkedId(card);
  if (!card || !id || !phoneSheet(link, card)) return;
  return phones.memberWithWriteAccess(id);
}

function permission(token: string) {
  const grant = grants.get(token);
  if (!grant) return;
  const member = targetOf(token);
  if (!member || member.id !== grant.member.id) {
    grants.delete(token);
    return;
  }
  if (member !== grant.member) {
    grant.member = member;
    grant.nonce = randomUUID();
  }
  return grant;
}

// A stale or missing snapshot pauses writes without withdrawing the GM's consent.
function activePermission(token: string) {
  const grant = permission(token);
  return grant?.member.freshness === 'current' ? grant : undefined;
}

export function allowPhoneLss(token: string, allow: boolean) {
  const member = targetOf(token);
  if (allow === true && member?.freshness === 'current') grants.set(token, { member, nonce: randomUUID(), busy: false });
  else grants.delete(token);
  playersChanged();
  return playerStatus();
}

function controlsFor(token: string) {
  const grant = activePermission(token);
  if (!grant) return;
  const m = grant.member;
  const hp = m.current != null && m.max != null;
  return {
    nonce: grant.nonce, busy: grant.busy || phones.pending(m.id),
    damage: hp && !!m.damage, heal: hp && !!m.heal,
    actions: (m.actions ?? []).filter(a => sheetActions.has(a)),
    counters: m.details?.resources.flatMap((r, i) => r.id ? [i] : []) ?? [],
  };
}

async function changePhoneSheet(token: string, body: unknown): Promise<HealthResult> {
  const grant = activePermission(token);
  if (!grant || grant.busy || phones.pending(grant.member.id) || !body || typeof body !== 'object') return 'unavailable';
  const request = body as { nonce?: unknown; command?: CombatCommand };
  if (request.nonce !== grant.nonce || request.command == null) return 'unavailable';
  let command = request.command;
  const member = grant.member;
  if (typeof command !== 'number') {
    if (!sheetActions.has(command.type)) return 'rejected';
    if (command.type === 'resource.current.adjust' || command.type === 'resource.current.reset') {
      if (typeof command.resourceId !== 'string') return 'rejected';
      const index = Number(command.resourceId);
      if (!Number.isSafeInteger(index) || String(index) !== command.resourceId) return 'rejected';
      const resourceId = member.details?.resources[index]?.id;
      if (!resourceId) return 'rejected';
      command = { ...command, resourceId };
    }
  }
  const rules = roomRulesFor(currentSystem(deps.state().adventures));
  if (!rules || !combatAction(rules, member, command)) return 'rejected';
  // Consume the nonce before awaiting anything, even when two phones share the link.
  grant.nonce = randomUUID();
  grant.busy = true;
  playersChanged();
  try {
    return await deps.lssCommand(member.id, command, () => activePermission(token) === grant);
  } catch { return 'unknown'; }
  finally {
    grant.busy = false;
    playersChanged();
  }
}

export function phoneRoomChanged(room: import('../shared/lssRoom').RoomView) {
  if (!deps) return;
  phones.update(deps.vaultRoot(), room);
  for (const token of grants.keys()) permission(token);
  playersChanged();
}

function usesRoom(link: Link, card: Card) {
  const adv = deps.state().adventures;
  return link.scope === 'vault' && card.system === currentSystem(adv) && phones.usesRoom(card, folderOf(link));
}

function phoneSheet(link: Link, card: Card) {
  if (link.scope !== 'vault' || !linkedId(card)) return;
  const adv = deps.state().adventures;
  return phones.sheet(card, folderOf(link), adv.current, currentSystem(adv));
}

function viewOf(token: string): PlayerView | null {
  const link = Object.hasOwn(links, token) ? links[token] : undefined;
  const view = link ? viewFor(link) : null;
  if (view?.lss) {
    const controls = controlsFor(token);
    if (controls) view.lss = { ...view.lss, controls };
  }
  return view;
}

// Only published condition names can unlock a compendium entry. Free text must not become a search API.
function conditionNames(card: Card, local: string[], lss: PlayerView['lss']) {
  const rules = systemOf(card.system).tracker.conditions;
  const remote = lss && importersOf(card.system).find(i => i.id === 'lss')?.sheetConditionNames?.(lss.details);
  return [...new Set([...local.filter(c => !rules.free || rules.list.includes(levelOf(c, rules)?.name ?? c)), ...remote ?? []])];
}

function viewFor(link: Link, remote = false): PlayerView | null {
  const card = link && cardOf(link);
  if (!card) return null;
  const state = deps.state();
  const original = state.vault.systems.find((p) => p.id === card.system);
  const choice = state.adventures.sheetStyles?.[state.adventures.current ?? '']?.[card.system];
  const nativeSheet = !original && systemOf(card.system).supportsSheetTheme?.(card.stats);
  const sheetTheme = nativeSheet ? resolveSheetStyle(choice, undefined, state.vault.sheetThemes, card.system).theme : undefined;
  const pack = original && {
    ...original,
    sheetTheme: resolveSheetStyle(choice, original.sheetTheme, state.vault.sheetThemes, card.system).theme,
  };
  const live = remote ? null : playerLive(state.initiative, { scope: link.scope, id: link.id });
  const lss = remote ? undefined : phoneSheet(link, card);
  const max = !remote && !lss && card.kind === 'character' && localHealthMax(link);
  const health = max ? healthOf(state.initiative, link, max) : undefined;
  const connected = !remote && (lss || usesRoom(link, card));
  if (connected && live) {
    const focus = systemOf(card.system).tracker.concentration;
    live.conditions = focus ? live.conditions.filter(focus.is) : [];
  }
  const sheetConditions = !remote && !connected && card.kind === 'character' ? conditionsOf(state.initiative, link) : undefined;
  const book = remote ? null : bookOf(lss ?? card);
  const ap = remote ? null : deps.puzzleOf();
  const advances = link.scope === 'vault' && card.kind === 'character' && sheetAdvancement(card.system, card.stats).length > 0;
  const requests = remote ? state.players.relayAdvancements : state.players.advancements;
  const request = advances ? requests?.[refKey(link)] : undefined;
  const submission = request && request.system === card.system
    ? { id: request.id, status: request.status, changes: request.changes, comment: request.comment }
    : undefined;
  return {
    lang: state.vault.lang,
    ...(!remote ? { theme: adventureTheme(state.adventures) ?? state.vault.theme } : {}),
    card: playerCard(card),
    ...(lss ? { lss } : {}),
    ...(health ? { health } : {}),
    ...(sheetTheme ? { sheetTheme } : {}),
    ...(pack ? { pack: remote ? { ...pack, compendium: undefined } : pack } : {}),
    // Not the path: the name of a folder can say more than the GM wants.
    portrait: !remote && card.portraits[0] ? createHash('sha1').update(card.portraits[0]).digest('hex').slice(0, 10) : null,
    live,
    usage: state.players.used[card.id] ?? {},
    ...(advances ? { advancement: { submission } } : {}),
    entries: book?.names ?? [],
    ...(!remote ? { itemEntries: [...inventoryBook(card, state.players.used[card.id] ?? {}).keys()] } : {}),
    ...(sheetConditions ? { sheetConditions } : {}),
    conditions: book ? conditionNames(card, sheetConditions ?? live?.conditions ?? [], lss).filter((c) => conditionEntry(book, card.system, c)) : [],
    ...(!remote && state.handouts ? { handout: sharedHandout(state.handouts) } : {}),
    puzzle: ap ? { grid: ap.grid, play: ap.play } : null,
  };
}

function relayView(): PlayerView | null {
  const config = relay?.config;
  const vault = deps.vaultRoot();
  if (!config || !relayMatchesVault(vault, config.vault)) return null;
  const view = viewFor({ vault, scope: 'vault', id: config.id }, true);
  return view?.advancement ? view : null;
}

function submitAdvancement(token: string, raw: unknown): Promise<boolean> {
  const link = Object.hasOwn(links, token) ? links[token] : undefined;
  if (!link || link.scope !== 'vault' || !cardOf(link)) return Promise.resolve(false);
  return deps.submitAdvancement({ scope: link.scope, id: link.id }, raw);
}

function entryOf(token: string, name: string, itemId?: string): Entry | null {
  const link = Object.hasOwn(links, token) ? links[token] : undefined;
  const card = link && cardOf(link);
  if (!link || !card) return null;
  if (itemId !== undefined) {
    const item = inventoryBook(card, deps.state().players.used[card.id] ?? {}).get(itemId);
    return item ? publicEntry(item) : null;
  }
  const book = bookOf(phoneSheet(link, card) ?? card);
  const hit = book.names.some((n) => searchKey(n) === searchKey(name.trim())) ? book.sheet.get(searchKey(name.trim()))?.entry : undefined;
  const state = deps.state().initiative;
  const local = usesRoom(link, card) ? [] : conditionsOf(state, link) ?? playerLive(state, link)?.conditions ?? [];
  const conditions = conditionNames(card, local, phoneSheet(link, card));
  const found = hit ?? (conditions.includes(name) ? conditionEntry(book, card.system, name) : null);
  return found ? publicEntry(found) : null;
}

// A player's own character and only what its sheet has.
async function actOn(token: string, raw: unknown): Promise<boolean> {
  const link = Object.hasOwn(links, token) ? links[token] : undefined;
  const card = link && cardOf(link);
  if (!link || !card) return false;
  if (raw && typeof raw === 'object' && 'type' in raw && raw.type === 'reveal') {
    const { id, answer } = raw as { id?: unknown; answer?: unknown };
    if (!deps.revealNote || typeof id !== 'string' || id.length !== 36 ||
        typeof answer !== 'string' || answer.length > 48 || deps.state().handouts?.reveal?.id !== id) return false;
    return deps.revealNote(id, answer);
  }
  if (raw && typeof raw === 'object' && 'type' in raw && raw.type === 'rest') {
    const valid = () => {
      const current = links[token] === link && cardOf(link);
      return !!current && current.kind === 'character' && current.system === card.system &&
        !usesRoom(link, current) && !phoneSheet(link, current) && !!localHealthMax(link);
    };
    return valid() && deps.rest({ scope: link.scope, id: link.id }, raw as import('../shared/rest').RestRequest, valid);
  }
  const health = healthAction(raw);
  const input = raw as Partial<ConditionEdit> | null;
  const type = input?.type;
  const edit = (type === 'addCondition' || type === 'removeCondition' || type === 'raiseCondition' || type === 'lowerCondition')
    && typeof input?.name === 'string' ? { type, name: input.name } as ConditionEdit : null;
  const mutation = health ?? edit;
  if (mutation) {
    const valid = () => {
      const current = links[token] === link && cardOf(link);
      return !!current && current.kind === 'character' && current.system === card.system && !usesRoom(link, current) && (!health || !!localHealthMax(link)) && !phoneSheet(link, current);
    };
    return valid() && deps.editSheet({ scope: link.scope, id: link.id }, mutation, valid);
  }
  const inventory = inventoryAction(raw);
  // A legacy phone did not distinguish the two balances. Require an explicit SG target when linked.
  if (inventory?.type === 'inventoryCoins' && inventory.wallet !== 'sg' && phoneSheet(link, card)) return false;
  if (inventory) return updateInventory({ scope: link.scope, id: link.id }, inventory, deps.state().players.used[card.id] ?? {});
  const sheet = sheetResources(card);
  const action = checkAction(raw, sheet);
  if (!action) return false;
  const localCounter = action.type === 'count' && sheet.counters?.[action.key]?.local;
  if (!localCounter && action.type !== 'roll' && action.type !== 'puzzle' && phoneSheet(link, card)) return false;
  if (action.type === 'roll') deps.roll(card.name, action);
  else if (action.type === 'puzzle') {
    const ap = deps.puzzleOf();
    if (!ap) return false;
    await deps.updatePuzzlePlay(applyTap(ap.grid, ap.play, action.cell));
  } else if (action.type === 'reset') await deps.dispatch('reset', { card: card.id, keys: sheet.resets[action.id] });
  else if (action.type === 'count') await deps.dispatch('count', { card: card.id, key: action.key, by: action.by, limit: sheet.counters![action.key]!.limit });
  else await deps.dispatch('setUsed', { card: card.id, key: action.key, used: action.used });
  return true;
}

async function portraitOf(token: string): Promise<string | null> {
  const link = Object.hasOwn(links, token) ? links[token] : undefined;
  const card = link && cardOf(link);
  const rel = card ? card.portraits[0] : undefined;
  if (!link || !rel) return null;
  const file = link.scope === 'vault' ? deps.resolveInVault(rel) : resolveInLibrary(rel);
  if (!file) return null;
  return (await deps.thumbnail(file, PORTRAIT).catch(() => null)) ?? file;
}

function viewSheetAvailable(token: string) {
  const link = links[token];
  const card = link && cardOf(link);
  return !!(link && card && phoneSheet(link, card));
}

export function playerStatus(): PlayerStatus {
  const state = deps.state();
  const party = deps.vaultRoot()
    ? listCards()
        .filter((c) => c.kind === 'character' && c.ref.scope === 'vault' && c.folder !== undefined && visibleIn(state.adventures, c.folder))
        .map((c) => {
          const token = tokenOf(c.ref);
          const remote = relay?.config;
          const relayUrl = remote && remote.id === c.ref.id && relayView() ? remote.link : undefined;
          const member = linkedId(c);
          const lss: 'read' | 'off' | 'on' | undefined =
            server && member && !c.roomPaused && viewSheetAvailable(token)
              ? permission(token) ? 'on' : phones.memberWithWriteAccess(member)?.freshness === 'current' ? 'off' : 'read'
              : undefined;
          return { ref: c.ref, name: c.name, token, ...(lss ? { lss } : {}), clients: server?.connected(token) ?? 0, ...(relayUrl ? { relayUrl } : {}) };
        })
    : [];
  return { on: !!server, port: server?.port ?? PLAYER_PORT, addresses: lanAddresses(networkInterfaces()), party, ...(error ? { error } : {}) };
}

function tell() {
  const status = playerStatus();
  const text = JSON.stringify(status);
  if (text === sent) return;
  sent = text;
  deps.notify(status);
}

// After every action and every change of cards. Several at once are one update.
export function playersChanged() {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    for (const token of grants.keys()) permission(token);
    server?.refresh();
    relay?.sync(relayView());
    tell();
  }, 100);
}

export async function setPlayersOn(on: boolean): Promise<PlayerStatus> {
  error = undefined;
  if (on && !server) {
    const s = new PlayerServer({ view: viewOf, lss: changePhoneSheet, portrait: portraitOf, entry: entryOf, act: actOn, inventorySuggestions: inventorySuggestionsFor, submitAdvancement }, deps.root);
    s.onClients = tell;
    try {
      await s.listen(PLAYER_PORT);
      server = s;
    } catch (e) {
      error = (e as Error).message;
    }
  } else if (!on && server) {
    const s = server;
    server = null;
    grants.clear();
    await s.close();
  }
  tell();
  return playerStatus();
}

// A new link for the character: the old one stops working at once.
export function renewPlayer(ref: CardRef): PlayerStatus {
  const vault = deps.vaultRoot() ?? '';
  for (const [token, l] of Object.entries(links)) if (l.vault === vault && refKey(l) === refKey(ref)) {
    grants.delete(token);
    delete links[token];
  }
  saveLinks();
  server?.refresh();
  tell();
  return playerStatus();
}

export function stopPlayers() {
  grants.clear();
  relay?.stop();
  return server?.close();
}

