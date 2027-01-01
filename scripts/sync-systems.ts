import { mkdirSync, writeFileSync } from 'node:fs';
import { systemEntries } from './system-modules.ts';

mkdirSync('src/systems/generated', { recursive: true });
for (const [file, code] of systemEntries()) writeFileSync('src/systems/generated/' + file, code);
