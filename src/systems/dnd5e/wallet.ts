import type { RoomMember } from '../../shared/lssRoom';
import { coinTypes, type Dnd5eCharacter } from './character';

type Coins = NonNullable<Dnd5eCharacter['coins']>;

export function reportedCoins(raw?: Record<string, number>): Coins {
  const values: Coins = {};
  for (const key of coinTypes) {
    const value = raw?.[key];
    if (value !== undefined && Number.isSafeInteger(value) && value >= 0) values[key] = value;
  }
  return values;
}

// An absent wallet is new. Even an explicit zero can be a player's last purchase.
export function initWallet(member: RoomMember, base: Dnd5eCharacter): Dnd5eCharacter {
  if (member.freshness !== 'current') return base;
  const reported = reportedCoins(member.details?.coins);
  if (!Object.keys(reported).length) return base;
  if (!base.coinSource && !base.coins) return { ...base, coins: reported, coinSource: reported };
  // When the two sheets converge, a subsequent local purchase must not reopen an old conflict.
  const matched = coinTypes.filter(k => reported[k] !== undefined && reported[k] !== base.coinSource?.[k] &&
    reported[k] === (base.coins?.[k] ?? 0));
  if (!matched.length) return base;
  const coinSource = { ...base.coinSource };
  for (const k of matched) coinSource[k] = reported[k];
  return { ...base, coinSource };
}

export function differences(base: Dnd5eCharacter, reported: Coins) {
  return coinTypes.filter(k => reported[k] !== undefined && reported[k] !== base.coinSource?.[k] &&
    reported[k] !== (base.coins?.[k] ?? 0));
}

export function reconcile(base: Dnd5eCharacter, reported: Coins, accept: boolean): Dnd5eCharacter {
  const coins = { ...base.coins };
  if (accept) for (const k of differences(base, reported)) coins[k] = reported[k];
  return { ...base, coins, coinSource: { ...base.coinSource, ...reported } };
}
