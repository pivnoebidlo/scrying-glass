import { refKey, type CardRef, type CardSummary } from '../shared/cards';
import { factionsOf, factionsSlice } from '../shared/oldstate';
import { folderRole } from '../shared/vault';
import type { MapData } from '../modules/maps/types';
import type { Encounter } from '../modules/initiative/types';
import type { Scene } from '../modules/scenes/types';
import type { Tray } from '../modules/scenes/tray';
import type { FactionsAdventure } from '../modules/factions/types';
import type { PackSlices } from './packs';

// Folder roles also cover loose portraits, unrecognised sheets and nested folders.
// Card identity catches moved sheets and library references, even after a side change.
export function publicationFilter(adventure: string, cards: Pick<CardSummary, 'ref' | 'kind' | 'file' | 'images'>[]) {
  const refs = new Set<string>();
  const files = new Set<string>();
  const partyFolder = (rel: string) => rel.split('/').some(part => folderRole(part) === 'party');
  const privatePath = (path: string) => files.has(path) ||
    (path.startsWith(adventure + '/') && partyFolder(path.slice(adventure.length + 1)));
  for (const card of cards) {
    if (card.kind !== 'character' && !(card.file && privatePath(card.file))) continue;
    refs.add(refKey(card.ref));
    if (card.file) files.add(card.file);
    for (const image of card.images) files.add(image);
  }
  const exclude = (rel: string) => privatePath(adventure + '/' + rel);
  const keep = (path: string) => !privatePath(path) && !refs.has(path);
  const player = (ref?: CardRef | null) => !!ref && refs.has(refKey(ref));
  const cleanTray = (tray?: Tray) => {
    if (tray) for (const key of Object.keys(tray) as (keyof Tray)[]) {
      if (key !== 'encounters') tray[key] = tray[key].filter(keep);
    }
  };

  function clean(source: PackSlices) {
    const slices = structuredClone(source);
    for (const [path, map] of Object.entries(slices.maps as Record<string, MapData>)) {
      if (!keep(path)) { delete slices.maps[path]; continue; }
      if (map.tokens) map.tokens = map.tokens.filter(t => t.side !== 'party' && (!t.portrait || keep(t.portrait)));
      for (const pin of map.pins ?? []) if (pin.cards) pin.cards = pin.cards.filter(ref => !player(ref));
      if (map.covers) map.covers = map.covers.filter(c => keep(c.image));
    }
    for (const encounter of slices.encounters as Encounter[]) {
      encounter.combatants = (encounter.combatants ?? []).filter(c =>
        c.side !== 'party' && !player(c.card) && (!c.portrait || keep(c.portrait)));
    }
    for (const scene of slices.scenes as Scene[]) {
      if (scene.portraits) scene.portraits.paths = scene.portraits.paths.filter(keep);
      for (const part of [scene.background, scene.map, scene.handout]) {
        if (part?.path && !keep(part.path)) part.path = null;
      }
      if (scene.music?.playlist && !keep(scene.music.playlist)) scene.music.playlist = null;
      if (scene.ambience) scene.ambience.loops = scene.ambience.loops.filter(l => keep(l.path));
      cleanTray(scene.tray);
    }
    cleanTray(slices.tray as Tray | undefined);
    for (const [key, values] of Object.entries(slices.order)) {
      if (!keep(key.replace(/^monsters:/, ''))) delete slices.order[key];
      else slices.order[key] = values.filter(value => keep(value) &&
        !(key.startsWith('monsters:') && refs.has('vault:' + value)));
    }
    for (const key of Object.keys(slices.names)) if (!keep(key)) delete slices.names[key];
    if (Array.isArray(slices.pinned)) slices.pinned = slices.pinned.filter(keep);
    else if (slices.pinned && !keep(slices.pinned)) delete slices.pinned;
    const faction = factionsOf(slices) as FactionsAdventure | undefined;
    if (faction) {
      for (const band of faction.warbands ?? []) if (player(band.card)) delete band.card;
      Object.assign(slices, factionsSlice(faction));
    }
    return slices;
  }
  return { exclude, clean };
}
