// Buttons choose the direction explicitly. Enter keeps the original signed shortcut.
export function hpAmount(raw: string, direction?: -1 | 1, integer = false): number | undefined {
  const value = raw.trim().replace(/^−/, '-').replace(',', '.');
  if (!value) return direction;
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) return;
  const n = Math.abs(Number(value));
  if (!n || !Number.isFinite(n) || n > Number.MAX_SAFE_INTEGER || (integer && !Number.isSafeInteger(n))) return;
  return n * (direction ?? (value.startsWith('+') ? 1 : -1));
}
