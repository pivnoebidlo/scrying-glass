// Build each Retina and standard size with macOS before signing. A new resource
// name also lets Launch Services distinguish this artwork from the old eye.
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

module.exports = async ({ electronPlatformName, appOutDir, packager }) => {
  if (electronPlatformName !== 'darwin') return;
  const contents = path.join(appOutDir, packager.appInfo.productFilename + '.app', 'Contents');
  const source = path.join(__dirname, '../build/icon.png');
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'scrying-glass-icon-'));
  const icons = path.join(temp, 'dragon.iconset');
  try {
    fs.mkdirSync(icons);
    for (const size of [16, 32, 128, 256, 512]) {
      for (const scale of [1, 2]) {
        const name = `icon_${size}x${size}${scale === 2 ? '@2x' : ''}.png`;
        execFileSync('/usr/bin/sips', ['-Z', String(size * scale), source, '--out', path.join(icons, name)]);
      }
    }
    const resources = path.join(contents, 'Resources');
    execFileSync('/usr/bin/iconutil', ['-c', 'icns', icons, '-o', path.join(resources, 'dragon.icns')]);
    execFileSync('/usr/bin/plutil', ['-replace', 'CFBundleIconFile', '-string', 'dragon.icns', path.join(contents, 'Info.plist')]);
    fs.unlinkSync(path.join(resources, 'icon.icns'));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
};
