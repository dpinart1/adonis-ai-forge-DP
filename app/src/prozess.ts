// Prozess-JSON (Format "prozess-json/1"): einlesen, tolerant normalisieren, pruefen.
// Beschreibung des Formats fuer Menschen und Sprachmodelle: prompts/ausgabeformat.md

export type Typ = 'start' | 'aufgabe' | 'entscheidung' | 'parallel' | 'zwischenereignis' | 'ende';
export interface Lane { id: string; name: string; implizit: boolean }
export interface Pool { id: string; name: string; lanes: Lane[] }
export interface Kante { zu: string; bedingung: string }
export interface Schritt {
  id: string; typ: Typ; name: string; lane: string; pool: string;
  beschreibung: string; merkmale: Record<string, string>; weiter: Kante[];
}
export interface Nachricht { von: string; nach: string; name: string }
export interface Prozess { name: string; zusammenfassung: string; pools: Pool[]; schritte: Schritt[]; nachrichten: Nachricht[] }
export interface Befund { art: 'fehler' | 'hinweis'; code: string; werte: Record<string, string> }
export interface Ergebnis { prozess: Prozess | null; befunde: Befund[] }

export const FORMAT = 'prozess-json/1';
const TYPEN: Record<string, Typ> = {
  start: 'start', startereignis: 'start', startevent: 'start',
  aufgabe: 'aufgabe', task: 'aufgabe', aktivitaet: 'aufgabe', 'aktivität': 'aufgabe',
  entscheidung: 'entscheidung', gateway: 'entscheidung', xor: 'entscheidung', exklusiv: 'entscheidung',
  parallel: 'parallel', and: 'parallel',
  zwischenereignis: 'zwischenereignis', ereignis: 'zwischenereignis', event: 'zwischenereignis',
  ende: 'ende', endereignis: 'ende', endevent: 'ende', end: 'ende',
};
const ID = /^[A-Za-z_][A-Za-z0-9_-]*$/;

const text = (w: unknown): string => (typeof w === 'string' ? w.trim() : typeof w === 'number' ? String(w) : '');
const liste = (w: unknown): unknown[] => (Array.isArray(w) ? w : w == null ? [] : [w]);
const objekt = (w: unknown): Record<string, unknown> => (w && typeof w === 'object' && !Array.isArray(w) ? (w as Record<string, unknown>) : {});

/** Holt das JSON aus einer Datei: reines JSON oder Markdown/Text mit einem ```json-Block. */
export function leseText(inhalt: string): { roh: unknown } | Befund {
  const kandidaten: string[] = [];
  const kern = inhalt.replace(/^﻿/, '').trim();
  if (kern.startsWith('{')) kandidaten.push(kern);
  for (const m of kern.matchAll(/```[a-zA-Z]*[ \t]*\r?\n([\s\S]*?)```/g)) if (m[1].trim().startsWith('{')) kandidaten.push(m[1]);
  if (!kandidaten.length) return { art: 'fehler', code: 'kein_json', werte: {} };
  let grund = '';
  // Der letzte passende Block gewinnt: Ein Beispiel weiter oben im Dokument wird so nicht versehentlich genommen.
  for (const k of kandidaten.reverse()) {
    try {
      const roh: unknown = JSON.parse(k);
      if ('schritte' in objekt(roh) || 'format' in objekt(roh)) return { roh };
      grund ||= 'schritte';
    } catch (f) { grund ||= f instanceof Error ? f.message : String(f); }
  }
  return grund === 'schritte'
    ? { art: 'fehler', code: 'kein_prozess', werte: {} }
    : { art: 'fehler', code: 'json_kaputt', werte: { grund } };
}

export function pruefe(rohWert: unknown): Ergebnis {
  const befunde: Befund[] = [];
  const fehler = (code: string, werte: Record<string, string> = {}) => { befunde.push({ art: 'fehler', code, werte }); };
  const hinweis = (code: string, werte: Record<string, string> = {}) => { befunde.push({ art: 'hinweis', code, werte }); };
  const roh = objekt(rohWert);

  if (text(roh.format) !== FORMAT) (roh.format == null ? hinweis : fehler)('format', { format: text(roh.format) || '–' });
  const name = text(roh.name);
  if (!name) fehler('name_fehlt');

  const ids = new Set<string>();
  const merke = (id: string, was: string): boolean => {
    if (!ID.test(id)) { fehler('id_ungueltig', { id: id || '–', was }); return false; }
    if (ids.has(id)) { fehler('id_doppelt', { id }); return false; }
    ids.add(id);
    return true;
  };

  // Pools und Lanes
  const pools: Pool[] = [];
  const poolVonLane = new Map<string, string>();
  for (const p of liste(roh.pools).map(objekt)) {
    const id = text(p.id);
    if (!merke(id, 'Pool')) continue;
    const pool: Pool = { id, name: text(p.name) || id, lanes: [] };
    for (const l of liste(p.lanes).map(objekt)) {
      const lid = text(l.id);
      if (!merke(lid, 'Lane')) continue;
      pool.lanes.push({ id: lid, name: text(l.name) || lid, implizit: false });
      poolVonLane.set(lid, id);
    }
    // Pool ohne Lanes: Schritte duerfen direkt die Pool-ID als Lane nennen.
    if (!pool.lanes.length) { pool.lanes.push({ id, name: pool.name, implizit: true }); poolVonLane.set(id, id); }
    pools.push(pool);
  }
  if (!pools.length) fehler('keine_pools');

  // Schritte
  const schritte: Schritt[] = [];
  for (const s of liste(roh.schritte).map(objekt)) {
    const id = text(s.id);
    if (!merke(id, 'Schritt')) continue;
    // Nur eigene Eintraege der Tabelle: 'constructor' oder '__proto__' sind keine Schritttypen
    const typName = text(s.typ).toLowerCase();
    const typ = Object.hasOwn(TYPEN, typName) ? TYPEN[typName] : undefined;
    if (!typ) { fehler('typ_unbekannt', { schritt: id, typ: text(s.typ) || '–' }); continue; }
    const lane = text(s.lane);
    const pool = poolVonLane.get(lane);
    if (!pool) { fehler('lane_unbekannt', { schritt: id, lane: lane || '–' }); continue; }
    const weiter: Kante[] = liste(s.weiter).map((w) =>
      typeof w === 'string' ? { zu: w.trim(), bedingung: '' } : { zu: text(objekt(w).zu), bedingung: text(objekt(w).bedingung) });
    const merkmale: Record<string, string> = {};
    for (const [k, v] of Object.entries(objekt(s.merkmale))) if (text(v)) merkmale[k] = text(v);
    schritte.push({ id, typ, name: text(s.name), lane, pool, beschreibung: text(s.beschreibung), merkmale, weiter });
  }
  if (!schritte.length) fehler('keine_schritte');

  // Ablauf
  const nachId = new Map(schritte.map((s) => [s.id, s]));
  const vorgaenger = new Map<string, number>();
  for (const s of schritte) {
    s.weiter = s.weiter.filter((k) => {
      const ziel = nachId.get(k.zu);
      if (!ziel) { fehler('ziel_unbekannt', { schritt: s.id, ziel: k.zu || '–' }); return false; }
      if (ziel.pool !== s.pool) { fehler('ziel_anderer_pool', { schritt: s.id, ziel: k.zu }); return false; }
      if (ziel.id === s.id) { fehler('ziel_selbst', { schritt: s.id }); return false; }
      vorgaenger.set(k.zu, (vorgaenger.get(k.zu) ?? 0) + 1);
      return true;
    });
  }
  for (const s of schritte) {
    const ein = vorgaenger.get(s.id) ?? 0;
    const aus = s.weiter.length;
    if (s.typ === 'start') {
      if (ein) fehler('start_mit_vorgaenger', { schritt: s.id });
      if (!aus) fehler('ohne_folge', { schritt: s.id });
    } else if (s.typ === 'ende') {
      if (aus) fehler('ende_mit_folge', { schritt: s.id });
      if (!ein) fehler('ohne_vorgaenger', { schritt: s.id });
    } else {
      if (!ein) fehler('ohne_vorgaenger', { schritt: s.id });
      if (!aus) fehler('ohne_folge', { schritt: s.id });
    }
    // Eine Entscheidung mit einem Ausgang fuehrt nur Wege zusammen und traegt ueblicherweise keinen Namen.
    if (!s.name && s.typ !== 'parallel' && !(s.typ === 'entscheidung' && aus < 2)) hinweis('schritt_ohne_name', { schritt: s.id });
    if (s.typ === 'aufgabe' && !s.beschreibung) hinweis('beschreibung_fehlt', { schritt: s.id });
    if (s.typ === 'aufgabe' && aus > 1) hinweis('aufgabe_verzweigt', { schritt: s.id });
    if (s.typ === 'entscheidung') {
      if (aus < 2 && ein < 2) hinweis('entscheidung_ein_weg', { schritt: s.id });
      if (aus > 1 && s.weiter.some((k) => !k.bedingung)) hinweis('bedingung_fehlt', { schritt: s.id });
    }
  }
  for (const p of pools) {
    const eigene = schritte.filter((s) => s.pool === p.id);
    if (!eigene.length) continue; // Pool ohne Schritte ist ein zugeklappter Beteiligter
    if (!eigene.some((s) => s.typ === 'start')) fehler('pool_ohne_start', { pool: p.id });
    if (!eigene.some((s) => s.typ === 'ende')) fehler('pool_ohne_ende', { pool: p.id });
    for (const l of p.lanes) if (!l.implizit && !eigene.some((s) => s.lane === l.id)) hinweis('lane_leer', { lane: l.id });
  }

  // Nachrichten: Enden sind Schritte oder (bei Pools ohne Schritte) Pools
  const leerePools = new Set(pools.filter((p) => !schritte.some((s) => s.pool === p.id)).map((p) => p.id));
  const poolVon = (id: string): string | undefined => nachId.get(id)?.pool ?? (leerePools.has(id) ? id : undefined);
  const nachrichten: Nachricht[] = [];
  for (const n of liste(roh.nachrichten).map(objekt)) {
    const von = text(n.von); const nach = text(n.nach);
    const pv = poolVon(von); const pn = poolVon(nach);
    if (!pv || !pn) { fehler('nachricht_unbekannt', { id: !pv ? von || '–' : nach || '–' }); continue; }
    if (pv === pn) { fehler('nachricht_gleicher_pool', { von, nach }); continue; }
    nachrichten.push({ von, nach, name: text(n.name) });
  }

  const hatFehler = befunde.some((b) => b.art === 'fehler');
  return { prozess: hatFehler ? null : { name, zusammenfassung: text(roh.zusammenfassung), pools, schritte, nachrichten }, befunde };
}
