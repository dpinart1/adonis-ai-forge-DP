// Aenderungen am Prozess ohne Sprachmodell. Jede Funktion liefert ein neues Prozess-JSON;
// ob es gueltig ist, entscheidet danach die normale Pruefung (prozess.ts).
import { FORMAT, type Prozess, type Schritt, type Typ } from './prozess';

/** Prozess als Prozess-JSON, so wie es auch ein Sprachmodell liefern soll. */
export function alsRoh(p: Prozess): Record<string, unknown> {
  return {
    format: FORMAT, name: p.name, zusammenfassung: p.zusammenfassung,
    pools: p.pools.map((pool) => ({
      id: pool.id, name: pool.name,
      ...(pool.lanes[0]?.implizit ? {} : { lanes: pool.lanes.map((l) => ({ id: l.id, name: l.name })) }),
    })),
    schritte: p.schritte.map((s) => ({
      id: s.id, typ: s.typ, name: s.name, lane: s.lane,
      ...(s.beschreibung ? { beschreibung: s.beschreibung } : {}),
      ...(Object.keys(s.merkmale).length ? { merkmale: s.merkmale } : {}),
      ...(s.weiter.length ? { weiter: s.weiter.map((k) => (k.bedingung ? { zu: k.zu, bedingung: k.bedingung } : k.zu)) } : {}),
    })),
    nachrichten: p.nachrichten.map((n) => ({ ...n })),
  };
}

export interface Aenderung { name?: string; typ?: Typ; lane?: string; beschreibung?: string; merkmale?: Record<string, string>; bedingungen?: string[] }
const kopie = (p: Prozess): Prozess => structuredClone(p);

export function aendereSchritt(p: Prozess, id: string, a: Aenderung): Prozess {
  const q = kopie(p);
  const s = q.schritte.find((x) => x.id === id);
  if (!s) return q;
  if (a.name !== undefined) s.name = a.name.trim();
  if (a.typ !== undefined) s.typ = a.typ;
  if (a.lane !== undefined) s.lane = a.lane;
  if (a.beschreibung !== undefined) s.beschreibung = a.beschreibung.trim();
  if (a.merkmale !== undefined) s.merkmale = a.merkmale;
  a.bedingungen?.forEach((b, i) => { if (s.weiter[i]) s.weiter[i].bedingung = b.trim(); });
  return q;
}

export function benenne(p: Prozess, art: 'pool' | 'lane' | 'prozess', id: string, name: string, zusammenfassung?: string): Prozess {
  const q = kopie(p);
  if (art === 'prozess') { q.name = name.trim(); if (zusammenfassung !== undefined) q.zusammenfassung = zusammenfassung.trim(); }
  for (const pool of q.pools) {
    if (art === 'pool' && pool.id === id) { pool.name = name.trim(); if (pool.lanes[0]?.implizit) pool.lanes[0].name = pool.name; }
    for (const l of pool.lanes) if (art === 'lane' && l.id === id) l.name = name.trim();
  }
  return q;
}

/** Einfuegen ist moeglich, wenn der Schritt genau einen Folgeschritt hat. */
export const kannEinfuegen = (s: Schritt): boolean => s.weiter.length === 1;
/** Loeschen ist moeglich fuer Schritte mit Vorgaenger und genau einem Folgeschritt. */
export const kannLoeschen = (p: Prozess, s: Schritt): boolean =>
  s.typ !== 'start' && s.typ !== 'ende' && s.weiter.length === 1 && p.schritte.some((x) => x.weiter.some((k) => k.zu === s.id));

export function fuegeEin(p: Prozess, nachId: string, name: string): { prozess: Prozess; id: string } {
  const q = kopie(p);
  const s = q.schritte.find((x) => x.id === nachId)!;
  const vergeben = new Set([...q.schritte.map((x) => x.id), ...q.pools.flatMap((pool) => [pool.id, ...pool.lanes.map((l) => l.id)])]);
  let n = q.schritte.length + 1;
  while (vergeben.has(`schritt_${n}`)) n++;
  const id = `schritt_${n}`;
  const neu: Schritt = { id, typ: 'aufgabe', name, lane: s.lane, pool: s.pool, beschreibung: '', merkmale: {}, weiter: [{ zu: s.weiter[0].zu, bedingung: '' }] };
  s.weiter[0].zu = id; // eine Bedingung bleibt am Weg in den neuen Schritt
  q.schritte.splice(q.schritte.indexOf(s) + 1, 0, neu);
  return { prozess: q, id };
}

export function loesche(p: Prozess, id: string): Prozess {
  const q = kopie(p);
  const s = q.schritte.find((x) => x.id === id)!;
  const ziel = s.weiter[0].zu;
  for (const x of q.schritte) for (const k of x.weiter) if (k.zu === id) k.zu = ziel;
  q.schritte = q.schritte.filter((x) => x.id !== id);
  q.nachrichten = q.nachrichten.filter((n) => n.von !== id && n.nach !== id);
  return q;
}

/** "Schluessel: Wert" je Zeile, wie im Bearbeitungsfeld der Merkmale. */
export function merkmaleAusText(text: string): Record<string, string> {
  const m: Record<string, string> = {};
  for (const zeile of text.split('\n')) {
    const i = zeile.indexOf(':');
    if (i > 0 && zeile.slice(i + 1).trim()) m[zeile.slice(0, i).trim()] = zeile.slice(i + 1).trim();
  }
  return m;
}
export const merkmaleAlsText = (m: Record<string, string>): string => Object.entries(m).map(([k, v]) => `${k}: ${v}`).join('\n');
