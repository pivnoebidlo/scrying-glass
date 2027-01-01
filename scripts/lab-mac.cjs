// A separate local macOS app. Never claim the release app's URL scheme or update channel.
const { build, Platform } = require('electron-builder');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const { productName, directories: { output } } = require('./lab-builder.cjs');
// Build into the other slot so the running app and the last working build stay intact.
const active = path.join(output, 'current');
const slot = fs.existsSync(active) && fs.readFileSync(active, 'utf8').trim() === 'next' ? 'next' : 'main';
const bundle = which => path.join(output, which === 'next' ? 'next' : '.', process.arch === 'arm64' ? 'mac-arm64' : 'mac', productName + '.app');

async function main() {
  if (process.platform !== 'darwin') throw new Error('Lab requires macOS');
  if (process.argv.includes('--open')) {
    execFileSync('/usr/bin/open', [bundle(slot)]);
    return;
  }
  const next = slot === 'main' ? 'next' : 'main';
  const app = bundle(next);
  const executable = path.resolve(app, 'Contents/MacOS', productName);
  const running = execFileSync('/bin/ps', ['-axo', 'comm='], { encoding: 'utf8' }).split('\n');
  if (running.includes(executable)) throw new Error('Close the previous Scrying Glass Lab before rebuilding this slot');
  await build({
    targets: Platform.MAC.createTarget('dir'),
    publish: 'never',
    config: path.join(__dirname, next === 'next' ? 'lab-next.cjs' : 'lab-builder.cjs'),
  });
  execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(active, next);
  const profile = path.join(os.homedir(), 'Library/Application Support', productName);
  for (const id of fs.readdirSync('content').filter(id => id.endsWith('-sheet'))) {
    const dest = path.join(profile, 'library/content', id);
    if (!fs.existsSync(dest)) fs.cpSync(path.join('content', id), dest, { recursive: true });
  }
  console.log(path.resolve(app));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
