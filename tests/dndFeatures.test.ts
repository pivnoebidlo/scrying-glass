import { expect, it } from 'vitest';
import { blankCharacter, sheetResources } from '../src/systems/dnd5e/character';
import { featureGroups, featureMatch, featureNotes, localFeatures, type Feature } from '../src/systems/dnd5e/features';
import { checkAction, countUsed } from '../src/shared/players';

const rage: Feature = { id: 'a', name: 'Ярость', description: 'Урон', origin: 'class', uses: 3 };
const vision: Feature = { id: 'b', name: 'Зрение', description: 'Тёмное зрение', origin: 'species' };

it('keeps stable counters by ID when names, limits or positions change', () => {
  const stats = blankCharacter();
  stats.featureList = [rage, vision, { ...rage, id: 'c', uses: 2 }];
  const key = 'feature:a';
  const spend = { type: 'count', key, by: 1 };
  expect(checkAction(spend, sheetResources(stats))).toEqual(spend);
  expect(checkAction({ ...spend, key: 'feature:b' }, sheetResources(stats))).toBeNull();
  expect(checkAction({ type: 'use', key, used: 2 }, sheetResources(stats))).toBeNull();
  stats.featureList = [vision, { ...rage, name: 'Ярость II', uses: 1 }];
  expect(sheetResources(stats).counters).toEqual({ [key]: { limit: 1, local: true } });
  expect(countUsed(3, 1, -1)).toBe(0);
  expect(checkAction({ ...spend, key: 'feature:c' }, sheetResources(stats))).toBeNull();
});

it('rejects invalid IDs, duplicate counters, empty names and invalid limits', () => {
  const stats = blankCharacter();
  stats.featureList = [rage, rage, { ...rage, id: 'slot:1' }, { ...rage, id: 'x', name: ' ' },
    { ...vision, uses: -2 }, { ...rage, id: 'f', uses: 1.5 }];
  expect(localFeatures(stats).map(f => f.id)).toEqual(['a', 'b', 'f']);
  expect(Object.keys(sheetResources(stats).counters!)).toEqual(['feature:a']);
});

it('searches separate class and species sections, preserving imported body text', () => {
  const stats = blankCharacter();
  stats.featureList = [vision, rage];
  stats.text.features = 'Вступление\n\n**Натиск.** Раз в ход\n- первая строка\n- вторая\n\n## Защита\nРеакция';
  const groups = featureGroups(stats, { class: 'Класс', species: 'Раса', features: 'Умения' });
  expect(groups.map(g => g.title)).toEqual(['Класс', 'Раса', 'Умения']);
  expect(groups[2]?.rows).toMatchObject([
    { name: 'Умения', description: 'Вступление' },
    { name: 'Натиск.', description: 'Раз в ход\n- первая строка\n- вторая' },
    { name: 'Защита', description: 'Реакция' },
  ]);
  expect(featureMatch('темное', vision.description)).toBe(true);
  expect(featureNotes('**Огонь**: 1d6\n\n**Лёд** — 1d4', '')).toEqual([
    { name: 'Огонь', description: '1d6' }, { name: 'Лёд', description: '1d4' },
  ]);
});
