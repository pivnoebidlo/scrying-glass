// Adventure sources in the control window: the catalogs of every source turned on, covers, what is being done right
// now (packing, uploading, downloading — with progress), the catalog window, the publish dialog and the download
// flow. The work is the core's (main/repo.ts); here — the window's side and the words for its errors.
import { t } from '../../../renderer/lib/i18n.svelte';
import { dispatch, store } from '../../../renderer/lib/store.svelte';
import { isEnabled, systems } from '../../../systems';
import type { CardRef } from '../../../shared/cards';
import { OFFICIAL_AUTHOR, OFFICIAL_SOURCE, sourceOf, type Need, type SystemMark, type RepoCatalog, type RepoEntry, type RepoInfo, type RepoProgress, type BlockedEntry, type Report, type ReportedEntry, type ReportReason, type SourceInfo } from '../../../shared/repo';

// An entry of a catalog with the source it is in.
export type Found = RepoEntry & { source: string };
// The kinds of things in the Community (the «What» of the window).
export type What = 'everything' | 'adventures' | 'supplements' | 'systems' | 'bestiaries' | 'assets' | 'themes';

export const repo = $state({
  info: null as RepoInfo | null,
  // By source id: its catalog, or why there is none.
  catalogs: {} as Record<string, { catalog: RepoCatalog | null; error: string; loading: boolean }>,
  // Complaints, by source id — only of the repositories the GM is the admin of.
  reports: {} as Record<string, ReportedEntry[]>,
  // Blocked entries, by source id — same.
  blocked: {} as Record<string, BlockedEntry[]>,
  // The complaint dialog: about which entry.
  reporting: null as Found | null,
  // The catalog window is open; the filter it opens with.
  browsing: false,
  startShow: 'all' as 'all' | 'updates',
  startSystem: '',
  startWhat: 'everything' as What,
  // Opened from a section of the settings: closing goes back there.
  backTo: null as string | null,
  // New versions of what this vault downloaded, found on launch and not announced yet.
  updates: [] as { key: string; entry: Found }[],
  covers: {} as Record<string, string | null>,
  // What is going on and how far (null — nothing).
  busy: null as { what: string; progress: RepoProgress | null } | null,
  // The publish dialog: for which adventure; for which system pack (its id).
  publish: null as string | null,
  publishSystem: null as string | null,
  // The bestiary publish dialog is open; a folder — for that bestiary (the Adventures tab).
  publishBestiary: false as boolean | string,
  // A download waits for a name: the adventure of that name is already there.
  naming: null as { file: string; name: string; suggestion: string; entry: Found } | null,
  // The reminder to save the author's key is put off until then (ms; KeyReminder.svelte).
  // The recovery words window: show the key's words, or type words to get the key back.
  words: null as 'show' | 'restore' | null,
  keyLater: Number(localStorage.getItem('sg.repo.keyLater') ?? 0) || 0,
  // An adventure from a file needs what this app lacks: the dialog offering to download it.
  wanted: null as { adventure: string; lines: NeedLine[] } | null,
  // The last result to show (done or failed).
  notice: '',
  // The ids of the packs of map assets in the library now (a mark alone may be stale: the folder removed).
  assetPacks: [] as string[],
});

let listening = false;
export async function loadInfo() {
  if (!listening) {
    listening = true;
    window.api.onRepoProgress((p) => repo.busy && (repo.busy.progress = p));
  }
  repo.info = await window.api.repoInfo();
}

// An error of the core in words: `repo:<code>` → repo.err.<code>, anything else as it is. The code is the last
// `repo:…` of the message: before it Electron names the call (`Error invoking remote method 'repo:publish'`).
export function errorText(e: unknown): string {
  const m = [...String(e).matchAll(/repo:([a-z0-9-]+)(?![A-Za-z])/g)].at(-1);
  if (!m) return String(e).replace(/^Error: (Error invoking remote method '[^']+': )?(Error: )?/, '');
  const key = `repo.err.${m[1]}`;
  const text = t(key as never);
  return text === key ? t('repo.err.other', { code: m[1]! }) : text;
}

export const sourceName = (s: SourceInfo) => (s.official ? t('repo.official') : s.name);
export const sourcesOn = () => (repo.info?.sources ?? []).filter((s) => !s.off);

async function loadSource(id: string) {
  const was = repo.catalogs[id];
  repo.catalogs[id] = { catalog: was?.catalog ?? null, error: '', loading: true };
  try {
    repo.catalogs[id] = { catalog: await window.api.repoCatalog(id), error: '', loading: false };
  } catch (e) {
    repo.catalogs[id] = { catalog: null, error: errorText(e), loading: false };
  }
  if (repo.info?.sources.find((s) => s.id === id)?.admin) {
    [repo.reports[id], repo.blocked[id]] = await Promise.all([window.api.repoAdminReports(id).catch(() => []), window.api.repoAdminBlocked(id).catch(() => [])]);
  } else {
    delete repo.reports[id];
    delete repo.blocked[id];
  }
}

export const isAdmin = (source: string) => !!repo.info?.sources.find((s) => s.id === source)?.admin;
export const reportsOf = (e: Found): Report[] => repo.reports[e.source]?.find((r) => r.author === e.author && r.id === e.id)?.reports ?? [];

// The catalogs of every source turned on (one source — only it).
export async function loadCatalogs(only?: string) {
  if (!repo.info) await loadInfo();
  void loadAssetPacks();
  await Promise.all(sourcesOn().filter((s) => !only || s.id === only).map((s) => loadSource(s.id)));
}

// Every entry of the sources turned on.
export function allFound(): Found[] {
  return sourcesOn().flatMap((s) => (repo.catalogs[s.id]?.catalog?.entries ?? []).map((e) => ({ ...e, source: s.id })));
}

// Covers are asked for once each; the answer comes later (state is not changed while a page is drawn).
const asked = new Set<string>();
export function coverOf(e: Found): string | null {
  const k = `${e.source}/${e.author}/${e.id}/${e.version}`;
  if (!asked.has(k)) {
    asked.add(k);
    void window.api.repoCover(e.source, e.author, e.id, e.version).then((url) => (repo.covers[k] = url));
  }
  return repo.covers[k] ?? null;
}

function notice(text: string) {
  repo.notice = text;
  setTimeout(() => repo.notice === text && (repo.notice = ''), 8000);
}

async function work<T>(what: string, fn: () => Promise<T>): Promise<T | undefined> {
  if (repo.busy) return undefined;
  repo.busy = { what, progress: null };
  try {
    return await fn();
  } catch (e) {
    notice(t('repo.failed', { error: errorText(e) }));
    return undefined;
  } finally {
    repo.busy = null;
  }
}

// Open the catalog window (on the updates of what was downloaded — after the launch notice).
export function openRepo(show: 'all' | 'updates' = 'all', what: What = 'everything', from: string | null = null, system = '') {
  repo.startSystem = system;
  repo.startShow = show;
  repo.startWhat = what;
  repo.backTo = from;
  repo.browsing = true;
  void loadCatalogs();
}

// What was downloaded and has a newer version in its source: the adventures of this vault (key — the folder) and
// the system packs of the library (key — the pack's id).
export function updatesHere(): { key: string; entry: Found }[] {
  const found = allFound();
  const newer = (m: { author: string; id: string; version: number; source?: string }) =>
    found.find((e) => e.source === sourceOf(m) && e.author === m.author && e.id === m.id && e.version > m.version);
  const adventures = Object.entries(store.state.repo.installed)
    .filter(([folder]) => store.state.adventures.list.includes(folder))
    .flatMap(([folder, m]) => (newer(m) ? [{ key: folder, entry: newer(m)! }] : []));
  const packs = Object.entries(repo.info?.systems.installed ?? {}).flatMap(([pack, m]) => (newer(m) ? [{ key: `system:${pack}`, entry: newer(m)! }] : []));
  const beasts = Object.entries(repo.info?.bestiaries.installed ?? {}).flatMap(([key, m]) => (newer(m) ? [{ key: `bestiary:${key}`, entry: newer(m)! }] : []));
  const content = Object.entries(repo.info?.content.installed ?? {}).flatMap(([id, m]) => (newer(m) ? [{ key: `content:${id}`, entry: newer(m)! }] : []));
  const assets = Object.entries(repo.info?.assets.installed ?? {})
    .filter(([id]) => repo.assetPacks.includes(id))
    .flatMap(([id, m]) => (newer(m) ? [{ key: `assets:${id}`, entry: newer(m)! }] : []));
  return [...adventures, ...packs, ...beasts, ...content, ...assets];
}

// A system pack downloaded: which version this library has (0 — none).
export const systemVersion = (e: Found) =>
  Object.values(repo.info?.systems.installed ?? {}).find((m) => m.source === e.source && m.author === e.author && m.id === e.id)?.version ?? 0;
// What an entry needs (shared/repo.ts Need) and whether this app has it: `ok` — the version needed or newer (or the
// system by other means: a plugin, the GM's own pack, content of the family), `old` — an older version, `missing`,
// `gone` — not in the catalogs any more. Entries published before needs were kept get a guess: the system by id.
export type NeedLine = { need: Need; entry: Found | null; have: 'ok' | 'old' | 'missing' | 'gone' };

// The version of a need this library has (0 — none): downloaded or published from here.
function haveVersion(source: string, n: Need): number {
  const info = repo.info;
  const me = info?.author;
  const at = (m: { source?: string; id: string; author?: string } | undefined, author = m?.author) => !!m && sourceOf(m) === source && m.id === n.id && author === n.author;
  const best = (marks: ({ source?: string; id: string; version: number; author?: string } | undefined)[], mine: boolean) =>
    Math.max(0, ...marks.filter((m) => at(m, mine ? me ?? undefined : m?.author)).map((m) => m!.version));
  if (n.kind === 'system') return Math.max(best(Object.values(info?.systems.installed ?? {}), false), best(Object.values(info?.systems.published ?? {}), true));
  if (n.kind === 'content' || n.kind === 'theme') {
    const here = (marks: Record<string, SystemMark>) => Object.entries(marks).filter(([id]) => store.state.vault.content.some((c) => c.id === id)).map(([, m]) => m);
    return Math.max(best(here(info?.content.installed ?? {}), false), best(here(info?.content.published ?? {}), true));
  }
  if (n.kind === 'bestiary') return Math.max(best(Object.values(info?.bestiaries.installed ?? {}), false), best(Object.values(info?.bestiaries.published ?? {}), true));
  const inVault = (marks: Record<string, { source?: string; id: string; version: number; author?: string }>) =>
    Object.entries(marks).filter(([folder]) => store.state.adventures.list.includes(folder)).map(([, m]) => m);
  return Math.max(best(inVault(store.state.repo.installed), false), best(inVault(store.state.repo.published), true));
}

// The entry that brings a system the app doesn't know: a pack or content of that id, the official first, then the
// same author's, then anyone's.
function providerOf(e: Found): Found | null {
  const all = allFound().filter((x) => (x.kind === 'system' || x.kind === 'content') && x.system === e.system);
  const rank = (x: Found) => (x.source === e.source ? 0 : 4) + (x.author === OFFICIAL_AUTHOR ? 0 : x.author === e.author ? 1 : 2);
  return all.sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

export function needsOf(e: Found): NeedLine[] {
  if (e.kind === 'theme') return [];
  if (!e.needs) {
    if (e.kind === 'system' || e.kind === 'content' || systemKnown(e.system)) return [];
    const p = providerOf(e);
    const need: Need = p ? { kind: p.kind!, author: p.author, id: p.id, version: 1 } : { kind: 'system', author: '', id: e.system, version: 1 };
    return [{ need, entry: p, have: p ? 'missing' : 'gone' }];
  }
  return e.needs.map((need) => lineOf(e.source, need));
}

// A need and what this app has of it. `source` — where to look (null — any source turned on).
function lineOf(source: string | null, need: Need): NeedLine {
  const entry = allFound().find((x) => (!source || x.source === source) && x.author === need.author && x.id === need.id) ?? null;
  const v = haveVersion(entry?.source ?? source ?? OFFICIAL_SOURCE, need);
  // Had another way: the system is known (its own copy, a plugin), content of the family is in the library.
  const other = entry && ((entry.kind === 'system' && systemKnown(entry.system)) || (entry.kind === 'content' && store.state.vault.content.some((c) => c.family === entry.system)));
  const have = v >= need.version ? 'ok' : v ? 'old' : other ? 'ok' : entry ? 'missing' : 'gone';
  return { need, entry, have };
}

// The supplements among the needs that are in the vault now: linked to the adventure (as on the author's side).
async function linkSupplements(adventure: string, lines: NeedLine[]) {
  const sups = lines.flatMap((l) => (l.need.kind === 'supplement' && l.entry ? [installedFolder(l.entry)] : [])).filter((f): f is string => !!f);
  if (sups.length) await dispatch('adventures', 'setUses', { adventure, supplements: [...new Set([...(store.state.adventures.uses?.[adventure] ?? []), ...sups])] });
}

// An adventure came from a file: what its pack says it needs is looked up in the catalogs; what is missing — offered
// in a dialog (Background.svelte), what is here already — the supplements are linked.
export async function offerNeeds(adventure: string, needs: (Need & { source: string | null })[]) {
  if (!needs.length) return;
  await loadCatalogs();
  const lines = needs.map(({ source, ...n }) => lineOf(source, n));
  await linkSupplements(adventure, lines);
  if (lines.some((l) => l.have !== 'ok')) repo.wanted = { adventure, lines };
}

export async function installWanted() {
  const w = repo.wanted;
  if (!w) return;
  repo.wanted = null;
  const seen = new Set<string>();
  for (const l of w.lines) if ((l.have === 'missing' || l.have === 'old') && l.entry) await install(l.entry, seen);
  const after = w.lines.map((l) => lineOf(l.entry?.source ?? null, l.need));
  await linkSupplements(w.adventure, after);
  const left = after.filter((l) => l.have !== 'ok');
  notice(left.length ? t('repo.installedNeeds', { name: w.adventure, what: left.map((l) => l.entry?.title ?? l.need.id).join(', ') }) : t('repo.needsInstalled', { name: w.adventure }));
}

// What is still to download before the entry works (newer versions too).
export const neededFor = (e: Found) => needsOf(e).filter((l) => (l.have === 'missing' || l.have === 'old') && l.entry);
export const systemKnown = (id: string) => systems.some((s) => s.id === id);

// A downloaded bestiary: which version the library has (0 — none).
const bestiaryKey = (e: Found) => `${e.source}/${e.author}/${e.id}`;
export const bestiaryVersion = (e: Found) => repo.info?.bestiaries.installed[bestiaryKey(e)]?.version ?? 0;

// Content of a system (shared/content.ts) downloaded: its id in the library and the version (0 — none).
const contentMark = (e: Found) => Object.entries(repo.info?.content.installed ?? {}).find(([, m]) => m.source === e.source && m.author === e.author && m.id === e.id);
// Only while it lies in the library: a mark alone may be stale (the folder removed by hand).
export const contentVersion = (e: Found) => {
  const m = contentMark(e);
  return m && store.state.vault.content.some((c) => c.id === m[0]) ? m[1].version : 0;
};

export async function publishTheme(p: import('../../../shared/repo').PublishTheme) {
  const entry = await work(t('repo.publishing', { name: p.title }), () => window.api.repoPublishTheme($state.snapshot(p)));
  if (!entry) return false;
  await loadInfo();
  await loadCatalogs(p.source);
  notice(t('repo.published', { name: entry.title, version: entry.version }));
  return true;
}

export async function installContent(e: Found): Promise<boolean> {
  const { source, ...entry } = $state.snapshot(e) as Found;
  const m = await work(t('repo.downloading', { name: e.title }), () => window.api.repoInstallContent(source, entry));
  if (!m) return false;
  repo.info = await window.api.repoInfo();
  notice(t(e.kind === 'theme' ? 'repo.themeInstalled' : 'repo.contentInstalled', { name: e.title }));
  return true;
}

export async function removeContent(id: string, title: string) {
  if (!confirm(t('repo.contentRemoveAsk', { name: title }))) return;
  if (await window.api.removeContent(id)) {
    repo.info = await window.api.repoInfo();
    notice(t('repo.contentRemoved', { name: title }));
  }
}
// The id in the library of a downloaded entry of content (to remove it from the catalog).
export const contentIdOf = (e: Found) => contentMark(e)?.[0] ?? null;

// The official content of a family that the library doesn't have (D&D: its SRD), from the catalogs loaded.
export const officialContent = (family: string) =>
  allFound().filter((e) => e.kind === 'content' && e.system === family && e.author === OFFICIAL_AUTHOR && e.source === OFFICIAL_SOURCE);

// Packs of map assets (shared/mapassets.ts): which are in the library, which version of an entry it has (0 — none).
export async function loadAssetPacks() {
  repo.assetPacks = (await window.api.listMapAssets()).packs.map((p) => p.manifest.id);
}
const assetsMark = (e: Found) => Object.entries(repo.info?.assets.installed ?? {}).find(([, m]) => m.source === e.source && m.author === e.author && m.id === e.id);
export const assetsVersion = (e: Found) => {
  const m = assetsMark(e);
  return m && repo.assetPacks.includes(m[0]) ? m[1].version : 0;
};

export async function installAssets(e: Found) {
  const { source, ...entry } = $state.snapshot(e) as Found;
  const r = await work(t('repo.downloading', { name: e.title }), () => window.api.repoInstallAssets(source, entry));
  if (!r) return;
  repo.info = await window.api.repoInfo();
  await loadAssetPacks();
  notice(t('repo.assetsInstalled', { name: e.title, folder: r.folder }));
}

export async function publishAssets(p: { source: string; folder: string; title: string; description: string; lang: string; author?: string; license?: string }) {
  const entry = await work(t('repo.publishing', { name: p.title }), () => window.api.repoPublishAssets(p));
  if (!entry) return false;
  notice(t('repo.published', { name: entry.title, version: entry.version }));
  repo.info = await window.api.repoInfo();
  remindKey();
  void loadCatalogs(p.source);
  return true;
}

export async function installBestiary(e: Found) {
  const { source, ...entry } = $state.snapshot(e) as Found;
  const n = await work(t('repo.downloading', { name: e.title }), () => window.api.repoInstallBestiary(source, entry));
  if (!n) return;
  repo.info = await window.api.repoInfo();
  notice(t('repo.bestiaryInstalled', { name: e.title, count: n }));
}

export async function removeBestiary(e: Found) {
  if (!confirm(t('repo.bestiaryRemoveAsk', { name: e.title }))) return;
  if (await window.api.repoRemoveBestiary(bestiaryKey(e))) {
    repo.info = await window.api.repoInfo();
    notice(t('repo.bestiaryRemoved', { name: e.title }));
  }
}

export async function publishBestiary(p: { source: string; refs: CardRef[]; title: string; description: string; lang: string; cover?: string; id?: string }) {
  const entry = await work(t('repo.publishing', { name: p.title }), () => window.api.repoPublishBestiary(p));
  if (!entry) return false;
  notice(t('repo.published', { name: entry.title, version: entry.version }));
  repo.info = await window.api.repoInfo();
  remindKey();
  void loadCatalogs(p.source);
  return true;
}

export async function publishSystem(p: { source: string; pack: string; title: string; description: string; lang: string; cover?: string }) {
  const entry = await work(t('repo.publishing', { name: p.title }), () => window.api.repoPublishSystem(p));
  if (!entry) return false;
  notice(t('repo.published', { name: entry.title, version: entry.version }));
  repo.info = await window.api.repoInfo();
  remindKey();
  void loadCatalogs(p.source);
  return true;
}

export async function installSystem(e: Found) {
  const { source, ...entry } = $state.snapshot(e) as Found;
  const id = await work(t('repo.downloading', { name: e.title }), () => window.api.repoInstallSystem(source, entry));
  if (!id) return;
  repo.info = await window.api.repoInfo();
  notice(t('repo.systemInstalled', { name: e.title }));
}

// The author's key lives only on this computer until it is saved to a file: after a publish the reminder shows again
// even if it was put off; «Later» puts it off for a few days.
const KEY_LATER = 'sg.repo.keyLater';
export function remindKey(later = 0) {
  repo.keyLater = later;
  try {
    localStorage.setItem(KEY_LATER, String(later));
  } catch {
    // Only a convenience.
  }
}

// On launch (if the GM didn't turn it off): what has a new version since the last time it was told. A version is
// announced once (the window remembers which, localStorage); things other than adventures will join this list.
const CHECK = 'sg.repo.checkUpdates';
const ANNOUNCED = 'sg.repo.announced';
const stamp = (u: { entry: Found }) => `${u.entry.source}/${u.entry.author}/${u.entry.id}/${u.entry.version}`;
export const checkOnLaunch = () => localStorage.getItem(CHECK) !== 'off';
export const setCheckOnLaunch = (on: boolean) => localStorage.setItem(CHECK, on ? 'on' : 'off');

export async function checkUpdates() {
  if (!checkOnLaunch()) return;
  if (!repo.info) await loadInfo();
  const have = [store.state.repo.installed, repo.info?.systems.installed ?? {}, repo.info?.bestiaries.installed ?? {}, repo.info?.assets.installed ?? {}];
  if (!have.some((m) => Object.keys(m).length)) return;
  await loadCatalogs();
  const told = new Set<string>(JSON.parse(localStorage.getItem(ANNOUNCED) ?? '[]'));
  repo.updates = updatesHere().filter((u) => !told.has(stamp(u)));
}

// Families of the systems turned on that have no content installed: their official content is downloaded once
// (D&D's SRD until 0.65, the books of Fate, FitD and Mausritter until 0.83 came with the installer — an update must
// not lose them; a first launch gets them too). A family with nothing official is simply left.
// Removed by the GM later — not downloaded again. Offline — tried on the next launch.
const AUTO_CONTENT = 'sg.content.auto';
export async function autoContent() {
  let done: string[] = [];
  try {
    done = JSON.parse(localStorage.getItem(AUTO_CONTENT) ?? '[]') as string[];
  } catch {
    // A convenience only.
  }
  const families = [...new Set(systems.filter((s) => isEnabled(s.id)).map((s) => s.family))].filter(
    (f) => !done.includes(f) && !store.state.vault.content.some((c) => c.family === f),
  );
  if (!families.length && !store.state.vault.content.length) return;
  await loadCatalogs(OFFICIAL_SOURCE);
  // Official content follows its catalog: what the system's tools read comes with it (generators in a new release).
  for (const c of store.state.vault.content)
    for (const e of officialContent(c.family)) if (contentVersion(e) && e.version > contentVersion(e)) await installContent(e);
  for (const f of families) {
    const list = officialContent(f);
    if (!list.length) continue;
    let got = false;
    for (const e of list) got = (await installContent(e)) || got;
    if (got) done.push(f);
  }
  try {
    localStorage.setItem(AUTO_CONTENT, JSON.stringify(done));
  } catch {
    // A convenience only.
  }
}

// The notice is seen (closed or followed): these versions aren't announced again.
export function updatesSeen() {
  const told = new Set<string>(JSON.parse(localStorage.getItem(ANNOUNCED) ?? '[]'));
  for (const u of repo.updates) told.add(stamp(u));
  localStorage.setItem(ANNOUNCED, JSON.stringify([...told].slice(-500)));
  repo.updates = [];
}

export async function publish(p: { source: string; adventure: string; title: string; description: string; lang: string; music: boolean; pdf: boolean; cover?: string; id?: string | null }) {
  const entry = await work(t('repo.publishing', { name: p.title }), () => window.api.repoPublish(p));
  if (!entry) return false;
  notice(t('repo.published', { name: entry.title, version: entry.version }));
  repo.info = await window.api.repoInfo();
  remindKey();
  void loadCatalogs(p.source);
  return true;
}

export async function unpublish(e: Found) {
  if (!confirm(t('repo.unpublishAsk', { name: e.title }))) return;
  const ok = await work(t('repo.unpublishing'), async () => (await window.api.repoUnpublish(e.source, e.id), true));
  if (ok) {
    notice(t('repo.unpublished', { name: e.title }));
    void loadCatalogs(e.source);
  }
}

export async function report(e: Found, reason: ReportReason, text: string) {
  repo.reporting = null;
  const ok = await work(t('repo.reporting'), async () => (await window.api.repoReport(e.source, e.author, e.id, reason, text), true));
  if (ok) notice(t('repo.reported'));
}

// The admin takes an entry down (blocked — the author can't publish it again).
export async function adminRemove(e: Found, block: boolean) {
  if (!confirm(t(block ? 'repo.admin.blockAsk' : 'repo.admin.removeAsk', { name: e.title }))) return;
  const ok = await work(t('repo.unpublishing'), async () => (await window.api.repoAdminRemove(e.source, e.author, e.id, block), true));
  if (ok) {
    notice(t('repo.unpublished', { name: e.title }));
    void loadCatalogs(e.source);
  }
}

export async function dismiss(e: Found) {
  const ok = await work(t('repo.admin.dismissing'), async () => (await window.api.repoAdminDismiss(e.source, e.author, e.id), true));
  if (ok) void loadCatalogs(e.source);
}

// A blocked entry with its source.
export type Blocked = BlockedEntry & { source: string };

export async function unblock(b: Blocked) {
  if (!confirm(t('repo.admin.unblockAsk', { name: b.title }))) return;
  const ok = await work(t('repo.admin.unblocking'), async () => (await window.api.repoAdminUnblock(b.source, b.author, b.id), true));
  if (ok) {
    notice(t('repo.admin.unblocked', { name: b.title }));
    void loadCatalogs(b.source);
  }
}

// The vault's folder an entry was installed to (the newest if several).
export function installedFolder(e: Found): string | null {
  const marks = Object.entries(store.state.repo.installed).filter(([, m]) => m.author === e.author && m.id === e.id && sourceOf(m) === e.source);
  return marks.sort(([, a], [, b]) => b.version - a.version)[0]?.[0] ?? null;
}

// Download and install, with what it needs first (each of those with its own needs). An update first offers to move
// the old copy to the trash (and takes its name).
export async function install(e: Found, seen = new Set<string>()) {
  seen.add(`${e.source}/${e.author}/${e.id}`);
  for (const l of neededFor(e)) if (!seen.has(`${l.entry!.source}/${l.entry!.author}/${l.entry!.id}`)) await install(l.entry!, seen);
  return installOnly(e);
}

async function installOnly(e: Found) {
  if (e.kind === 'system') return installSystem(e);
  if (e.kind === 'content' || e.kind === 'theme') return installContent(e);
  if (e.kind === 'bestiary') return installBestiary(e);
  if (e.kind === 'assets') return installAssets(e);
  const old = installedFolder(e);
  const got = await work(t('repo.downloading', { name: e.title }), () => window.api.repoDownload(e.source, e.author, e.id));
  if (!got) return;
  let name = got.name;
  let exists = got.exists;
  if (old && store.state.adventures.list.includes(old) && (await window.api.deleteAdventure(old))) {
    name = old;
    exists = false;
  }
  if (exists && name === got.name) {
    repo.naming = { file: got.file, name: got.name, suggestion: got.suggestion, entry: e };
    return;
  }
  await finishInstall(got.file, name, e);
}

export async function finishInstall(file: string, name: string, e: Found) {
  repo.naming = null;
  const { source, ...entry } = $state.snapshot(e) as Found;
  const r = await work(t('repo.installing'), () => window.api.repoInstall(file, name, entry, source));
  if (r) {
    // The supplements it uses, downloaded just before: linked to it as on the author's side.
    await linkSupplements(r.name, needsOf(e));
    const left = needsOf(e).filter((l) => l.have !== 'ok');
    notice(left.length ? t('repo.installedNeeds', { name: r.name, what: left.map((l) => l.entry?.title ?? l.need.id).join(', ') }) : t('repo.installed', { name: r.name }));
    await dispatch('adventures', 'select', { path: r.name });
  }
}

export function cancelNaming() {
  if (repo.naming) void window.api.repoDiscard(repo.naming.file);
  repo.naming = null;
}

export const mb = (n: number) => (n < 1024 * 1024 ? t('repo.kb', { n: Math.max(1, Math.round(n / 1024)) }) : t('repo.mb', { n: (n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0) }));
