#!/usr/bin/env node
/**
 * Builds the compact exercise catalog used by FitTracker (Issue #19).
 *
 * Source: https://github.com/hasaneyldrm/exercises-dataset (data: MIT License).
 * Media (GIF / thumbnails) are © Gym visual — https://gymvisual.com/ and are NOT bundled:
 * the app loads them on demand from the upstream repository and always shows attribution.
 *
 * Usage:
 *   node scripts/build-exercise-catalog.mjs [path/to/exercises.json]
 * Without an argument the script downloads the latest dataset from GitHub.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_URL =
  'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/data/exercises.json';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = resolve(ROOT, 'public/data/exercise-catalog.json');

async function loadSource(inputPath) {
  if (inputPath) {
    return JSON.parse(await readFile(resolve(inputPath), 'utf8'));
  }
  const res = await fetch(SOURCE_URL);
  if (!res.ok) {
    throw new Error(`Download failed: HTTP ${res.status}`);
  }
  return res.json();
}

function steps(record, lang) {
  const list = record.instruction_steps?.[lang];
  if (Array.isArray(list) && list.length > 0) {
    return list.map((s) => String(s).trim()).filter(Boolean);
  }
  const text = record.instructions?.[lang];
  return typeof text === 'string' && text.trim() ? [text.trim()] : [];
}

const raw = await loadSource(process.argv[2]);
if (!Array.isArray(raw)) {
  throw new Error('Unexpected dataset format: expected a JSON array');
}

const exercises = raw
  .filter((r) => r && r.id && r.name)
  .map((r) => ({
    id: String(r.id),
    n: String(r.name).trim(),
    c: String(r.category ?? r.body_part ?? '').trim(),
    e: String(r.equipment ?? '').trim(),
    t: String(r.target ?? '').trim(),
    s: Array.isArray(r.secondary_muscles) ? r.secondary_muscles.map(String) : [],
    m: String(r.gif_url ?? '').replace(/^videos\//, ''),
    i: String(r.image ?? '').replace(/^images\//, ''),
    it: steps(r, 'it'),
    en: steps(r, 'en'),
  }))
  .sort((a, b) => a.n.localeCompare(b.n));

const payload = {
  version: 1,
  source: 'https://github.com/hasaneyldrm/exercises-dataset',
  license: 'Data: MIT. Media: © Gym visual — https://gymvisual.com/',
  mediaBase: 'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/',
  count: exercises.length,
  exercises,
};

await mkdir(dirname(OUTPUT), { recursive: true });
await writeFile(OUTPUT, JSON.stringify(payload));
console.log(`Wrote ${exercises.length} exercises to ${OUTPUT}`);
