import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Cada texto literal pasado a tr()/t() en client/src debe estar traducido en ca, en y sr.
const srcDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'i18n' ? [] : walk(full);
    return /\.(jsx?)$/.test(entry.name) ? [full] : [];
  });
}

const CALL = /\b(?:tr|t)\(\s*(['"])((?:\\.|(?!\1).)*)\1/g;

test('no faltan traducciones para los textos usados en la interfaz', async () => {
  const used = new Map();
  for (const file of walk(srcDir)) {
    for (const match of fs.readFileSync(file, 'utf8').matchAll(CALL)) {
      const key = match[2].replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\n/g, '\n');
      if (!used.has(key)) used.set(key, path.relative(srcDir, file));
    }
  }
  assert.ok(used.size > 100, 'debería encontrar los textos de la interfaz');
  for (const lang of ['ca', 'en', 'sr']) {
    const dict = (await import(pathToFileURL(path.join(srcDir, 'i18n', `${lang}.js`)).href)).default;
    const missing = [...used.keys()].filter((key) => !(key in dict)).map((key) => `${used.get(key)} :: ${key}`);
    assert.deepEqual(missing, [], `Faltan traducciones en ${lang}.js`);
  }
});
