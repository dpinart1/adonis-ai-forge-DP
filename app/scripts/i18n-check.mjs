// Prueft: de.json und en.json haben dieselben Schluessel, kein Wert ist leer,
// und jeder im Code oder Seitengeruest verwendete feste Schluessel existiert.
import { readFileSync, readdirSync } from 'node:fs';

const lies = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const flach = (o, vor = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flach(v, `${vor}${k}.`) : [[`${vor}${k}`, v]]));
const de = new Map(flach(lies('../src/i18n/de.json')));
const en = new Map(flach(lies('../src/i18n/en.json')));
const fehler = [];

for (const k of de.keys()) if (!en.has(k)) fehler.push(`fehlt in en.json: ${k}`);
for (const k of en.keys()) if (!de.has(k)) fehler.push(`fehlt in de.json: ${k}`);
for (const [name, karte] of [['de', de], ['en', en]]) for (const [k, v] of karte) if (!String(v).trim()) fehler.push(`leer in ${name}.json: ${k}`);

const quellen = [new URL('../index.html', import.meta.url), ...readdirSync(new URL('../src/', import.meta.url)).filter((f) => f.endsWith('.ts')).map((f) => new URL(`../src/${f}`, import.meta.url))];
let verwendet = 0;
for (const q of quellen) {
  const text = readFileSync(q, 'utf8');
  const treffer = [...text.matchAll(/\bt\('([a-z_]+\.[A-Za-z_.]+)'/g), ...text.matchAll(/data-i18n(?:-[a-z]+)?="([^"]+)"/g)];
  for (const [, k] of treffer) { verwendet++; if (!de.has(k)) fehler.push(`verwendet, aber nicht vorhanden: ${k} (${q.pathname.split('/').pop()})`); }
}

// Jeder Befundcode der Prozesspruefung braucht einen Text
const pruefung = ['prozess.ts', 'analyse.ts', 'main.ts', 'regeln.ts', 'assistent.ts'].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
const codes = new Set([...pruefung.matchAll(/(?:fehler|hinweis|melde)\)?\('([a-z_]+)'/g), ...pruefung.matchAll(/code: '([a-z_]+)'/g)].map((m) => m[1]));
for (const c of codes) { verwendet++; if (!de.has(`pruef.${c}`)) fehler.push(`Befundcode ohne Text: pruef.${c}`); }
for (const k of de.keys()) if (k.startsWith('pruef.') && !codes.has(k.slice(6))) fehler.push(`Text ohne Befundcode: ${k}`);

if (fehler.length) { console.error(fehler.join('\n')); process.exit(1); }
console.log(`i18n ok: ${de.size} Schluessel je Sprache, ${verwendet} feste Verwendungen geprueft`);
