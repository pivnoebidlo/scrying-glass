// Independent config so electron-builder cannot merge in the release protocol handlers.
const path = require('node:path');
const productName = 'Scrying Glass Lab';
const output = '.dev/lab';

module.exports = {
  extends: null,
  appId: 'app.scryingglass.lab',
  productName,
  extraMetadata: { name: 'scrying-glass-lab', productName },
  directories: { output },
  files: ['out/**', 'resources/**', 'package.json'],
  electronDist: path.resolve('node_modules/electron/dist'),
  protocols: [],
  afterPack: 'scripts/mac-icon.cjs',
  mac: { identity: '-', hardenedRuntime: false },
};
