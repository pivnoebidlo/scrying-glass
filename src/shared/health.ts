export interface Health {
  current: number;
  temp: number;
  max: number;
}

export type HealthAction =
  | { type: 'adjustHp'; amount: number }
  | { type: 'setTempHp'; amount: number; before: number };

export function healthAction(raw: unknown): HealthAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const { type, amount, before } = raw as Record<string, unknown>;
  if (typeof amount !== 'number' || !Number.isSafeInteger(amount) || Math.abs(amount) > 999999) return null;
  if (type === 'adjustHp' && amount !== 0) return { type, amount };
  if (type === 'setTempHp' && amount >= 0 && typeof before === 'number' && Number.isSafeInteger(before) && before >= 0)
    return { type, amount, before };
  return null;
}

// A grant replaces temporary HP. Damage spends them first, healing never restores them.
export function applyHealth(hp: Health, action: HealthAction): Health | null {
  if (action.type === 'setTempHp') return hp.temp === action.before ? { ...hp, temp: action.amount } : null;
  const absorbed = Math.min(hp.temp, Math.max(0, -action.amount));
  return { max: hp.max, temp: hp.temp - absorbed, current: Math.max(0, Math.min(hp.max, hp.current + action.amount + absorbed)) };
}
