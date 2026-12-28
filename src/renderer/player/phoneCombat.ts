import type { PlayerView } from '../../shared/players';

// Keep the wire data independent. A stale snapshot must never hide current local HP.
export function phoneCombat(view: PlayerView | null) {
  const live = view?.live ?? null;
  const sheet = view?.lss;
  if (!live || !sheet || sheet.stale) return { live, headerHp: !view?.health && live?.hp != null };
  const hp = sheet.current != null && sheet.max != null
    ? { hp: sheet.current, maxHp: sheet.max, down: !!live.out || sheet.current <= 0 }
    : undefined;
  return {
    headerHp: !hp && live.hp != null,
    live: { ...live, ...hp },
  };
}
