#!/usr/bin/env node
/**
 * Writes store/listing/out/{lang}.txt — the Play listing texts in the shape
 * Play Console's fields take them, ready to paste. Source of truth stays
 * store/listing/{lang}.json (checked by store/__tests__/listing.test.ts).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '../store/listing');
mkdirSync(join(dir, 'out'), { recursive: true });
for (const lang of ['en', 'de', 'ru', 'uk']) {
  const l = JSON.parse(readFileSync(join(dir, `${lang}.json`), 'utf8'));
  const full = l.fullDescription.join('\n');
  const n = (s) => [...s].length;
  writeFileSync(
    join(dir, 'out', `${lang}.txt`),
    `=== App name (${n(l.title)}/30) ===\n${l.title}\n\n` +
      `=== Short description (${n(l.shortDescription)}/80) ===\n${l.shortDescription}\n\n` +
      `=== Full description (${n(full)}/4000) ===\n${full}\n`
  );
}
console.log('Wrote store/listing/out/{en,de,ru,uk}.txt');
