/**
 * pdf-fingerprint.mjs — impronta delle sorgenti che determinano i PDF del CV.
 *
 * I PDF sono file binari committati: se cambi print-cv.html, data/ o css/ e
 * dimentichi `make pdf`, l'immagine pubblicherebbe un CV vecchio restando verde.
 * Questo script calcola un hash di quelle sorgenti e lo confronta con
 * scripts/pdf-sources.sha256. `make pdf` lo riscrive dopo aver generato i PDF.
 *
 * Uso: node scripts/pdf-fingerprint.mjs --check | --write
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FINGERPRINT = path.join(ROOT, 'scripts', 'pdf-sources.sha256');

// Asset caricati da print-cv.html + JSON letti da js/print-cv.js.
const EXTRA = ['index.html', 'print-cv.html', 'js/print-cv.js', 'js/language.v2.js'];
const DIRS = [
  ['css', ['.css']],
  ['data', ['.json']],
];

async function walk(relDir, exts) {
  const out = [];
  for (const entry of await readdir(path.join(ROOT, relDir), { withFileTypes: true })) {
    const rel = path.join(relDir, entry.name);
    if (entry.isDirectory()) {
      out.push(...await walk(rel, exts));
    } else if (exts.includes(path.extname(entry.name).toLowerCase())) {
      out.push(rel.split(path.sep).join('/'));
    }
  }
  return out;
}

async function collect() {
  const files = new Set(EXTRA);
  for (const [dir, exts] of DIRS) {
    for (const rel of await walk(dir, exts)) files.add(rel);
  }
  return [...files].sort();
}

async function fingerprint() {
  const h = createHash('sha256');
  for (const rel of await collect()) {
    h.update(rel);
    h.update('\0');
    h.update(await readFile(path.join(ROOT, rel)));
    h.update('\0');
  }
  return h.digest('hex');
}

const mode = process.argv[2];
const actual = await fingerprint();

if (mode === '--write') {
  await writeFile(FINGERPRINT, actual + '\n');
  console.log('impronta PDF aggiornata: ' + actual);
  process.exit(0);
}

if (!existsSync(FINGERPRINT)) {
  console.error('::error::impronta PDF assente (scripts/pdf-sources.sha256): lancia `make pdf`');
  process.exit(1);
}

const expected = (await readFile(FINGERPRINT, 'utf8')).trim();
if (actual !== expected) {
  console.error('::error::sorgenti del CV cambiate senza rigenerare i PDF: lancia `make pdf` e committa PDF + impronta');
  console.error('atteso:    ' + expected);
  console.error('calcolato: ' + actual);
  process.exit(1);
}

console.log('PDF allineati alle sorgenti (' + actual + ')');
