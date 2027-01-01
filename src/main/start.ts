import { version } from '../../package.json';
import { app, ipcMain } from 'electron';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { activate } from '../systems/generated/load-rules';
import { activeFamilies } from '../systems/runtime';
import { installedModules } from './systemModules';
import { beginTrial, disableUpdate, packetPath } from './systemFeed';
import { rememberLaunch, systemLaunch } from './systemLaunch';
import { readPacket, stageUpdate } from './systemUpdate';

declare const __SYSTEM_PUBLIC_KEY__: string;
function updatedRoot() {
  if (!import.meta.env.PROD || !__SYSTEM_PUBLIC_KEY__ || systemLaunch()) return;
  const profile = process.env['SG_USER_DATA'] || app.getPath('userData');
  const packet = packetPath(profile);
  const root = join(__dirname, '..');
  const key = __SYSTEM_PUBLIC_KEY__;
  rememberLaunch({ root, key, recovered: false });
  if (!existsSync(packet)) return;
  try {
    const bytes = readPacket(packet);
    const ready = beginTrial(packet, bytes);
    if (!ready) {
      rememberLaunch({ root, key, recovered: true });
      return;
    }
    rememberLaunch({ root, key, ready, recovered: false });
    try {
      return stageUpdate(root, version, key, bytes, app.getPath('temp'));
    } catch (error) {
      ready();
      if (readPacket(packet).equals(bytes)) disableUpdate(packet);
      throw error;
    }
  } catch (error) {
    rememberLaunch({ root, key, recovered: true });
    console.warn('Using bundled systems:', error);
    return;
  }
}

async function start() {
  const dir = updatedRoot();
  if (dir) {
    app.once('quit', () => {
      try { rmSync(dir, { recursive: true, force: true, maxRetries: 2 }); }
      catch (error) { console.warn('Cannot clean up staged system', error); }
    });
    require(join(dir, 'main', 'index.js'));
    return;
  }
  if (import.meta.env.PROD) await activate(installedModules(__dirname, version));
  ipcMain.handle('systems:active', activeFamilies);
  await import('./index');
}
void start();
