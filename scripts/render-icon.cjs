// npm run icon prepares the PNG used by electron-builder for .icns and .ico.
const { nativeImage } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const source = nativeImage.createFromPath(path.join(__dirname, '../build/icon-dragon.png'));
const { width, height } = source.getSize();
if (width !== height || width < 1024) throw new Error('Expected a square icon at least 1024 pixels wide');
const icon = source.resize({ width: 1024, height: 1024, quality: 'best' });
fs.writeFileSync(path.join(__dirname, '../build/icon.png'), icon.toPNG());
process.exit(0);
