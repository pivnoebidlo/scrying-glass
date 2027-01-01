import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { defineConfig } from 'electron-vite';
import type { Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createHash, createPublicKey } from 'node:crypto';
import { modules, systemEntries } from './scripts/system-modules';

// Only a public key belongs in the application. An explicit empty override
// switches off executable updates for a custom distribution.
const systemKey = (process.env['SG_SYSTEM_PUBLIC_KEY'] ??
  readFileSync(resolve('build/system-signing.pub'), 'utf8')).trim();
if (systemKey) {
  const key = createPublicKey({ key: Buffer.from(systemKey, 'base64'), type: 'spki', format: 'der' });
  if (key.asymmetricKeyType !== 'ed25519' || key.export({ type: 'spki', format: 'der' }).toString('base64') !== systemKey)
    throw Error('Expected an Ed25519 public key (SPKI, base64)');
}

// Keep the host's imports stable across compatible rule changes.
function chunkName(chunk: { moduleIds: string[] }) {
  const owner = modules.find(m => !m.adapter && chunk.moduleIds.some(id =>
    id.replaceAll('\\', '/').includes('/src/systems/' + m.family + '/')));
  return owner ? 'system-' + owner.family + '-[name].js' : '[name]-[hash].js';
}

// A development build can omit modules without rewriting the checkout.
function systemModules(): Plugin {
  const exclude = process.env['SG_EXCLUDE_SYSTEMS']?.split(',').map(id => id.trim()).filter(Boolean) ?? [];
  let files = systemEntries(exclude);
  let split = false;
  return {
    name: 'system-modules',
    configResolved(config) {
      split = config.isProduction;
      files = systemEntries(exclude, split);
    },
    generateBundle: { order: 'post', handler(_, bundle) {
      if (!split) return;
      const catalog = modules.filter(m => !m.adapter && !exclude.includes(m.family)).map(({ family, release }) => {
        const files = Object.values(bundle).flatMap(chunk => {
          if (chunk.type !== 'chunk' || !chunk.moduleIds.some(id => id.replaceAll('\\','/').includes('/src/systems/' + family + '/'))) return [];
          return [{ file: chunk.fileName, sha256: createHash('sha256').update(chunk.code).digest('hex') }];
        });
        const css = new Set<string>();
        const owned = new Set(files.map(f => f.file));
        const shared = new Set<string>();
        for (const chunk of Object.values(bundle)) {
          if (chunk.type !== 'chunk') continue;
          for (const file of chunk.viteMetadata?.importedCss ?? [])
            (owned.has(chunk.fileName) ? css : shared).add(file);
        }
        for (const file of css) {
          const asset = bundle[file];
          if (!shared.has(file) && asset?.type === 'asset')
            files.push({ file, sha256: createHash('sha256').update(asset.source).digest('hex') });
        }
        return { family, release, files };
      });
      const host = JSON.parse(readFileSync(resolve('package.json'), 'utf8')).version;
      const owned = new Set(catalog.flatMap(item => item.files.map(f => f.file)));
      const core = Object.keys(bundle).sort().flatMap(name => {
        const item = bundle[name]!;
        if (owned.has(name) || item.type !== 'chunk') return [];
        return [[name, createHash('sha256').update(item.code).digest('hex')]];
      });
      const runtime = createHash('sha256').update(JSON.stringify(core)).digest('hex');
      this.emitFile({ type: 'asset', fileName: 'system-catalog.json', source: JSON.stringify({ api: 1, host, runtime, systemKey, modules: catalog }, null, 2) });
    } },
    enforce: 'pre',
    load(id) {
      return files.get(relative(resolve('src/systems/generated'), id));
    },
  };
}

// pdf.js reads CMaps, standard fonts, ICC profiles and wasm decoders by URL: they go to out/renderer/pdfjs/ (the
// core serves them as sg-asset://p/…; in development — straight from node_modules).
const PDFJS = ['cmaps', 'standard_fonts', 'iccs', 'wasm'];
function pdfjsData(): Plugin {
  return {
    name: 'pdfjs-data',
    apply: 'build',
    generateBundle() {
      for (const dir of PDFJS) {
        const from = resolve('node_modules/pdfjs-dist', dir);
        for (const name of readdirSync(from)) this.emitFile({ type: 'asset', fileName: `pdfjs/${dir}/${name}`, source: readFileSync(join(from, name)) });
      }
    },
  };
}

export default defineConfig({
  main: { define: { __SYSTEM_PUBLIC_KEY__: JSON.stringify(systemKey) }, plugins: [systemModules()], build: { rollupOptions: {
    input: { index: resolve('src/main/start.ts') },
    output: { chunkFileNames: chunkName },
  } } },
  preload: {},
  renderer: {
    root: 'src/renderer',
    plugins: [systemModules(), svelte(), pdfjsData()],
    build: {
      rollupOptions: {
        output: { chunkFileNames: chunk => 'assets/' + chunkName(chunk) },
        input: {
          control: resolve('src/renderer/control/index.html'),
          display: resolve('src/renderer/display/index.html'),
          player: resolve('src/renderer/player/index.html'),
        },
      },
    },
  },
});
