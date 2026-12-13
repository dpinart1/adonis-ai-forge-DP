// Rechenkern fuer Server und MCP: dieselbe Pruefung und derselbe Generator wie im Browser.
// Wird von scripts/kern-bau.mjs zu server/kern.mjs gebuendelt; diese Datei nicht direkt starten.
import { leseText, pruefe } from '../src/prozess.ts';
import { erzeuge } from '../src/generator.ts';
import { istAnalyse, kennzahlen, pruefeAnalyse } from '../src/analyse.ts';
import { pruefeRegeln, qualitaet } from '../src/regeln.ts';
import { steckbrief } from '../src/steckbrief.ts';
import de from '../src/i18n/de.json';
import ausgabeformat from '../prompts/ausgabeformat.md';
import analyseformat from '../prompts/analyseformat.md';

export const FORMATE = { prozess: ausgabeformat, analyse: analyseformat };
const suche = (schluessel) => schluessel.split('.').reduce((k, teil) => (k && typeof k === 'object' ? k[teil] : undefined), de);
const t = (schluessel, werte = {}) => String(suche(schluessel) ?? schluessel).replace(/\{(\w+)\}/g, (_, n) => String(werte[n] ?? ''));
const satz = (b) => ({ art: b.art, code: b.code, text: t(`pruef.${b.code}`, b.werte), ...(b.werte.schritt ? { schritt: b.werte.schritt } : {}) });

function lies(text) {
  const gelesen = leseText(String(text ?? ''));
  return 'roh' in gelesen ? { roh: gelesen.roh } : { befunde: [satz(gelesen)] };
}

/** Prueft eine Prozessbeschreibung (Markdown mit JSON-Block oder reines JSON). */
export function pruefeProzess(text) {
  const g = lies(text);
  if (!g.roh) return { ok: false, befunde: g.befunde };
  const e = pruefe(g.roh);
  if (!e.prozess) return { ok: false, befunde: e.befunde.map(satz) };
  const regeln = pruefeRegeln(e.prozess);
  return { ok: true, name: e.prozess.name, befunde: [...e.befunde, ...regeln].map(satz), kennzahlen: kennzahlen(e.prozess), qualitaet: qualitaet([...e.befunde, ...regeln]), prozess: e.prozess };
}
/** Prueft eine Analyse gegen ihren Ist-Prozess. */
export function pruefeAnalyseText(text, istText) {
  const ist = pruefeProzess(istText);
  if (!ist.ok) return { ok: false, befunde: ist.befunde };
  const g = lies(text);
  if (!g.roh) return { ok: false, befunde: g.befunde };
  if (!istAnalyse(g.roh)) return { ok: false, befunde: [{ art: 'fehler', code: 'keine_analyse', text: 'Die Datei ist keine Analyse im Format analyse-json/1.' }] };
  const e = pruefeAnalyse(g.roh, ist.prozess);
  return { ok: !!e.analyse, befunde: e.befunde.map(satz), ...(e.analyse?.soll ? { sollKennzahlen: kennzahlen(e.analyse.soll) } : {}) };
}
export function bpmn(text) {
  const e = pruefeProzess(text);
  return e.ok ? { ok: true, name: e.name, bpmn: erzeuge(e.prozess), befunde: e.befunde } : e;
}
export function steckbriefText(text) {
  const e = pruefeProzess(text);
  return e.ok ? { ok: true, name: e.name, steckbrief: steckbrief(e.prozess, t, new Date().toISOString().slice(0, 10)) } : e;
}
