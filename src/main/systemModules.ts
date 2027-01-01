import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

// Only the application build writes these catalogs. A content pack cannot
// supply a path to import. The loader contains fixed, compiled import sites.
function verified(root: string, host: string) {
  const valid = new Map<string, number>();
  try {
    const catalog = JSON.parse(readFileSync(join(root, 'system-catalog.json'), 'utf8'));
    if (catalog.api !== 1 || catalog.host !== host) return valid;
    for (const item of catalog.modules) {
      try {
        if (Number.isSafeInteger(item.release) && item.release > 0 && item.files.length && item.files.every(({ file, sha256 }: { file: string; sha256: string }) =>
          /^(assets\/)?[\w.-]+$/.test(file) && createHash('sha256').update(readFileSync(join(root, file))).digest('hex') === sha256))
          valid.set(item.family, item.release);
      } catch { /* Missing module. The rest of the app stays available. */ }
    }
  } catch { /* A distribution without native systems. */ }
  return valid;
}

export function installedModules(main: string, host: string) {
  const rules = verified(main, host);
  const views = verified(join(main, '../renderer'), host);
  return [...rules.keys()].filter(f => rules.get(f) === views.get(f));
}
