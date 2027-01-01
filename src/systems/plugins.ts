import type { SystemPlugin } from './plugin';
import { entries } from './generated/plugin';

const ids = new Set<string>();
export const PLUGINS: SystemPlugin[] = Object.entries(entries).map(([family, plugin]) => {
  if (plugin.family !== family) throw Error(`Invalid module family: ${family}`);
  for (const system of plugin.systems) {
    if (system.family !== family || ids.has(system.id)) throw Error(`Invalid or duplicate system: ${system.id}`);
    ids.add(system.id);
  }
  return plugin;
});
