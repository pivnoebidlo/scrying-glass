// Player entry points must never import the GM registry.
import type { Component } from 'svelte';
import type { Card } from '../shared/cards';
import { familyOf } from '.';
import { entries } from './generated/phone';

type Sheet = Component<{ card: Card<any> }>;
export interface PhoneUi {
  supports(stats: unknown): boolean;
  sheet(): Promise<{ default: Sheet }>;
  editor?(): Promise<{ default: Component<any> }>;
}

const phones = new Map<string, PhoneUi>(Object.entries(entries));
function phoneFor(card: Card) {
  const ui = phones.get(familyOf(card.system));
  return ui?.supports(card.stats) ? ui : undefined;
}

export async function sheetOf(card: Card, pack: boolean): Promise<Sheet> {
  if (pack) return ((await import('./pack/Sheet.svelte')) as { default: Sheet }).default;
  return (await (phoneFor(card)?.sheet() ?? (import('./GenericStats.svelte') as Promise<{ default: Sheet }>))).default;
}

export async function nativeAdvancementEditor(card: Card): Promise<Component<any> | null> {
  return (await phoneFor(card)?.editor?.())?.default ?? null;
}
