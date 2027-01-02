import { recordEdit, replay } from './history';
import { editTactics, type Edit } from './tactics';
// Карты: какая на экране игроков, туман войны, область обзора, сетка.
import { GRID_SHAPES } from './grid';
import { defineModule, type ModuleContext } from '../../shared/module';
import { startVideo, changeVideo, type VideoCommand } from '../../shared/video';
import { addPortal, editWeatherLayer, weatherOf, type Weather, type WeatherEffect, type WeatherKind } from './weather';
import { visualFiles } from '../../shared/vault';
import { dataOf } from './data';
import type { FogOp, Grid, MapCover, MapData, MapPin, MapsState, MapToken, MapView } from './types';

// Туман хранится операциями, но не бесконечно: самые старые сворачивать нечем, поэтому просто ограничиваем.
const MAX_OPS = 2000;

function withMap(s: MapsState, path: string, fn: (d: MapData) => MapData, track = true): MapsState {
  const before = dataOf(s, path);
  const after = recordEdit(before, fn(before), track);
  return after === s.maps[path] ? s : { ...s, maps: { ...s.maps, [path]: after } };
}

function applyWeather(data: MapData, value: Partial<Weather>): MapData {
  const weather = weatherOf(value);
  if (weather.kind !== 'clear') return { ...data, weather };
  const next = { ...data };
  delete next.weather;
  return next;
}

const clampView = (v: MapView): MapView => {
  const w = Math.min(Math.max(v.w, 0.02), 4);
  const h = Math.min(Math.max(v.h, 0.02), 4);
  return { x: v.x, y: v.y, w, h };
};

// Дробная часть: сдвиг сетки на целую клетку ничего не меняет.
const frac = (v: number) => Math.round((((v % 1) + 1) % 1) * 1000) / 1000;

// Убирает карты, файлов которых больше нет в хранилище.
function prune(s: MapsState, ctx: ModuleContext): MapsState {
  const tree = ctx.vault.tree;
  if (!tree) return s;
  const exists = new Set(visualFiles(tree).map((f) => f.path));
  const gone = Object.keys(s.maps).filter((p) => !exists.has(p));
  if (!gone.length && (!s.current || exists.has(s.current))) return s;
  const maps = { ...s.maps };
  for (const p of gone) delete maps[p];
  const current = s.current && exists.has(s.current) ? s.current : null;
  return { ...s, maps, current, video: current ? s.video : undefined };
}

// Карты из сохранений до меток и жетонов.
const withPins = (s: MapsState): MapsState =>
  Object.values(s.maps).every((d) => d.pins && d.tokens)
    ? s
    : { ...s, maps: Object.fromEntries(Object.entries(s.maps).map(([p, d]) => [p, { ...d, pins: d.pins ?? [], tokens: d.tokens ?? [] }])) };

// Place the leader on the exit and fill adjacent spaces outwards. Map coordinates
// are fractional, so prefer a row (grid cells are measured across the map width).
function placeParty(moving: MapToken[], exit: MapPin, data: MapData, keep: MapToken[]) {
  const arrived: MapToken[] = [];
  const cell = (data.tokenScale ?? 1) / data.grid.cells;
  const step = Math.max(1, ...moving.map(t => t.size)) * cell;
  const occupied = [...keep];
  for (const token of moving) {
    if (!arrived.length) {
      arrived.push({ ...token, x: exit.x, y: exit.y });
      continue;
    }
    let spot: MapToken | undefined;
    const offsets = [0];
    for (let i = 1; i <= 200 && i * step <= 1; i++) offsets.push(i * step, -i * step);
    for (const dy of offsets) {
      const y = exit.y + dy;
      if (y < 0 || y > 1) continue;
      for (const dx of offsets) {
        const x = exit.x + dx;
        if (x < 0 || x > 1) continue;
        const overlaps = (t: MapToken) => Math.hypot(x - t.x, y - t.y) + 1e-8 < (token.size + t.size) * cell / 2;
        if (occupied.some(overlaps) || arrived.some(overlaps)) continue;
        spot = { ...token, x, y };
        break;
      }
      if (spot) break;
    }
    if (!spot) return null;
    arrived.push(spot);
  }
  return arrived;
}

type PassageEnd = Pick<MapPin, 'id' | 'title' | 'x' | 'y'> & { path: string };

const initialState: MapsState = { current: null, maps: {}, defaultFog: 'hidden', pinSize: 1 };

export default defineModule({
  id: 'maps',
  persist: true,
  initialState,

  init: (s, ctx) => prune(withPins(s), ctx),
  onTreeChange: prune,

  actions: {
    undo(s, { path }: { path: string }) { return replay(s, path, 'undo'); },
    redo(s, { path }: { path: string }) { return replay(s, path, 'redo'); },

    video(s, command: VideoCommand) {
      return s.video ? { ...s, video: changeVideo(s.video, command) } : s;
    },

    // Подготовить карту к работе (создать данные), не показывая игрокам.
    open(s, { path }: { path: string }) {
      return s.maps[path] ? s : withMap(s, path, (d) => d);
    },

    // A map the generator just made: the grid matches its cells, the pins are its rooms; `open` — fog lifted at the start.
    // `covers` — its roofs, all down.
    generated(s, { path, cells, pins, tokens, open, covers }: { path: string; cells: number; pins: MapPin[]; tokens: MapToken[]; open?: number[]; covers?: MapCover[] }) {
      const ops: FogOp[] = open ? [{ mode: 'reveal', kind: 'rects', rects: open }] : [];
      return withMap(s, path, (d) => ({
        ...d,
        grid: { ...d.grid, on: true, cells: Math.min(200, Math.max(2, cells)), ox: 0, oy: 0 },
        pins,
        tokens,
        fog: { ...d.fog, ops: [...d.fog.ops, ...ops] },
        ...(covers?.length ? { covers } : {}),
      }), false);
    },

    // A roof lifted (the players see inside) or put back, a level underground gone down to or left; no id — all the roofs
    // and storeys lifted, or everything as it was.
    liftCover(s, { path, id, lifted }: { path: string; id?: string; lifted: boolean }) {
      const hit = (c: MapCover) => (id ? c.id === id : !lifted || !c.below);
      return withMap(s, path, (d) => (d.covers ? { ...d, covers: d.covers.map((c) => (hit(c) ? { ...c, lifted } : c)) } : d));
    },

    show(s, { path, weather }: { path: string; weather?: Weather }) {
      const next = withMap(s, path, d => weather ? applyWeather(d, weather) : d, false);
      const video = s.current === path && s.video ? s.video : startVideo(path);
      return { ...next, current: path, video };
    },

    clear(s) {
      return { ...s, current: null, video: undefined };
    },

    addPortal(s, { path, id, center }: { path: string; id: string; center: { x: number; y: number } }) {
      return withMap(s, path, d => applyWeather(d, addPortal(d.weather, id, center)));
    },
    editWeather(s, { path, kind, changes, portalId }: { path: string; kind: WeatherKind; changes?: Partial<WeatherEffect>; portalId?: string }) {
      return withMap(s, path, d => applyWeather(d, editWeatherLayer(d.weather, kind, changes, portalId)));
    },
    setWeather(s, { path, changes }: { path: string; changes: Partial<Weather> }) {
      return withMap(s, path, d => applyWeather(d, { ...d.weather, ...changes }));
    },

    tactics(s, { path, op }: { path: string; op: Edit }) {
      return withMap(s, path, d => ({ ...d, tactics: editTactics(d.tactics, op) }));
    },

    maskEffects(s, { path, op }: { path: string; op: FogOp | 'undo' | 'clear' }) {
      return withMap(s, path, d => {
        const ops = d.effectMask ?? [];
        const effectMask = op === 'clear' ? [] : op === 'undo' ? ops.slice(0, -1) : [...ops, op];
        return { ...d, effectMask: effectMask.length ? effectMask : undefined };
      });
    },

    addFog(s, { path, op }: { path: string; op: FogOp }) {
      return withMap(s, path, (d) => ({ ...d, fog: { ...d.fog, ops: [...d.fog.ops, op].slice(-MAX_OPS) } }));
    },

    undoFog(s, { path }: { path: string }) {
      return withMap(s, path, (d) => ({ ...d, fog: { ...d.fog, ops: d.fog.ops.slice(0, -1) } }));
    },

    // Скрыть или открыть всю карту (история тумана при этом начинается заново).
    resetFog(s, { path, base }: { path: string; base: 'hidden' | 'revealed' }) {
      return withMap(s, path, (d) => ({ ...d, fog: { base, ops: [] } }));
    },

    setView(s, { path, view }: { path: string; view: MapView }) {
      return withMap(s, path, (d) => ({ ...d, view: clampView(view) }), false);
    },

    setGrid(s, { path, grid }: { path: string; grid: Partial<Grid> }) {
      return withMap(s, path, (d) => ({
        ...d,
        grid: {
          ...d.grid,
          ...grid,
          cells: Math.min(200, Math.max(2, grid.cells ?? d.grid.cells)),
          ox: frac(grid.ox ?? d.grid.ox ?? 0),
          oy: frac(grid.oy ?? d.grid.oy ?? 0),
          ...(grid.shape !== undefined ? { shape: GRID_SHAPES.includes(grid.shape) ? grid.shape : 'square' } : {}),
          ...(grid.width !== undefined ? { width: Math.min(8, Math.max(0.5, grid.width)) } : {}),
          ...(grid.alpha !== undefined ? { alpha: Math.min(1, Math.max(0.05, grid.alpha)) } : {}),
          ...(grid.color !== undefined ? { color: /^#[0-9a-f]{6}$/i.test(grid.color) ? grid.color : (d.grid.color ?? '#000000') } : {}),
        },
      }));
    },

    // Create both ends together, without showing either map or changing its fog.
    createPassage(s, { from, to, bothWays, wholeParty }: {
      from: PassageEnd; to: PassageEnd; bothWays: boolean; wholeParty: boolean;
    }, ctx) {
      if (from.path === to.path || from.id === to.id) return s;
      const files = new Set(ctx.vault.tree ? visualFiles(ctx.vault.tree).map(f => f.path) : []);
      for (const end of [from, to]) {
        if (!files.has(end.path) || !end.id || s.maps[end.path]?.pins.some(p => p.id === end.id) ||
            ![end.x, end.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) return s;
      }
      function add(end: PassageEnd, other: PassageEnd, linked: boolean): MapData {
        const d = dataOf(s, end.path);
        const pin: MapPin = {
          id: end.id, x: end.x, y: end.y, title: end.title, note: '', icon: 'door', color: 'blue', shown: false,
          trigger: linked ? {
            radius: 2, repeat: true, spent: false, wholeParty, scene: false, sfx: null,
            destination: { path: other.path, pinId: other.id },
          } : null,
        };
        return recordEdit(d, { ...d, pins: [...d.pins, pin] }, false);
      }
      return { ...s, maps: { ...s.maps, [from.path]: add(from, to, true), [to.path]: add(to, from, bothWays) } };
    },

    addPin(s, { path, pin }: { path: string; pin: MapPin }) {
      return withMap(s, path, (d) => ({ ...d, pins: [...d.pins, pin] }));
    },

    updatePin(s, { path, id, changes }: { path: string; id: string; changes: Partial<Omit<MapPin, 'id'>> }) {
      return withMap(s, path, (d) => ({ ...d, pins: d.pins.map((p) => (p.id === id ? { ...p, ...changes } : p)) }));
    },

    removePin(s, { path, id }: { path: string; id: string }) {
      return withMap(s, path, (d) => ({ ...d, pins: d.pins.filter((p) => p.id !== id) }));
    },

    addTokens(s, { path, tokens }: { path: string; tokens: MapToken[] }) {
      return withMap(s, path, (d) => ({ ...d, tokens: [...d.tokens, ...tokens] }));
    },

    // A single state change moves the token, spends the entrance and switches the player map.
    // Arrival is not a drag, so a return gate never fires immediately.
    teleport(s, { path, id, entrance, party = [] }: {
      path: string; id: string | null; entrance: string; party?: string[];
    }) {
      const from = s.maps[path];
      const gate = from?.pins.find(p => p.id === entrance);
      const tr = gate?.trigger;
      const dest = tr?.destination;
      // null is a deliberate GM click, including games played entirely with miniatures.
      const manual = id === null;
      if ((!manual && s.current !== path) || !from || !tr || tr.spent || tr.scene || !dest) return s;
      const to = s.maps[dest.path];
      const exit = to?.pins?.find(p => p.id === dest.pinId);
      if (!to || !exit || exit === gate || ![exit.x, exit.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) return s;
      const same = path === dest.path;
      const leader = from.tokens.find(t => t.id === id);
      if (!manual && !leader) return s;
      const moving = leader ? [leader] : [];
      if (tr.wholeParty) moving.push(...from.tokens.filter(t => t !== leader && !t.hidden && party.includes(t.id)));
      const pins = tr.repeat ? from.pins : from.pins.map(p => p === gate ? { ...p, trigger: { ...tr, spent: true } } : p);
      const stay = from.tokens.filter(t => !moving.includes(t));
      const keep = same ? stay : to.tokens.filter(t => !moving.some(m => m.id === t.id || (m.combatant && m.combatant === t.combatant)));
      // Reject the whole transfer on a conflicting id, never leave half a party behind.
      if (!same && moving.some(m => to.tokens.some(t => t.id === m.id &&
        (t.combatant !== m.combatant || (!t.combatant && t.name !== m.name))))) return s;
      const arrived = placeParty(moving, exit, to, keep);
      if (!arrived) return s;
      const maps = { ...s.maps, [path]: { ...from, pins, tokens: stay } };
      maps[dest.path] = { ...(same ? maps[path]! : to), tokens: [...keep, ...arrived] };
      for (const p of new Set([path, dest.path])) maps[p] = recordEdit(s.maps[p]!, maps[p]!, false);
      return { ...s, maps, current: dest.path, video: dest.path === s.current ? s.video : startVideo(dest.path) };
    },

    updateToken(s, { path, id, changes }: { path: string; id: string; changes: Partial<Omit<MapToken, 'id'>> }) {
      return withMap(s, path, (d) => ({ ...d, tokens: d.tokens.map((t) => (t.id === id ? { ...t, ...changes } : t)) }));
    },

    // Без id — убрать все жетоны карты.
    removeToken(s, { path, id }: { path: string; id?: string }) {
      return withMap(s, path, (d) => ({ ...d, tokens: id ? d.tokens.filter((t) => t.id !== id) : [] }));
    },

    setTokenScale(s, { path, value }: { path: string; value: number }) {
      return withMap(s, path, (d) => ({ ...d, tokenScale: Math.min(4, Math.max(0.25, value)) }));
    },

    setDefaultFog(s, { value }: { value: 'hidden' | 'revealed' }) {
      return { ...s, defaultFog: value };
    },

    setPinSize(s, { value }: { value: number }) {
      return { ...s, pinSize: Math.min(3, Math.max(0.5, value)) };
    },
  },
});

