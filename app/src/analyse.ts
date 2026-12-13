// Analyse (Format "analyse-json/1"): einlesen und pruefen, Kennzahlen aus dem Modell, Vergleich Ist/Soll, Report.
// Beschreibung des Formats fuer Menschen und Sprachmodelle: prompts/analyseformat.md
// Die Bewertung stammt vom Sprachmodell und vom Nutzer; Kennzahlen und Vergleich rechnet die App selbst.
import { pruefe, type Befund, type Prozess, type Schritt } from './prozess';

export const ANALYSE_FORMAT = 'analyse-json/1';
export const DIMENSIONEN = ['zeit', 'qualitaet', 'kosten', 'risiko', 'digitalisierung', 'kunde'] as const;
export type Dimension = (typeof DIMENSIONEN)[number];
export type Urteil = 'gut' | 'mittel' | 'kritisch';
export type Stufe = 'hoch' | 'mittel' | 'niedrig';
export type Grundlage = 'modell' | 'nutzer' | 'annahme';

export interface Bewertung { dimension: Dimension; urteil: Urteil; begruendung: string }
export interface Feststellung {
  id: string; dimension: Dimension; titel: string; beschreibung: string;
  schritte: string[]; schwere: Stufe; grundlage: Grundlage;
}
export interface Massnahme { id: string; titel: string; beschreibung: string; befunde: string[]; wirkung: Stufe; aufwand: Stufe }
export interface Analyse {
  prozess: string; fazit: string; bewertung: Bewertung[]; befunde: Feststellung[];
  massnahmen: Massnahme[]; offen: string[]; soll: Prozess | null;
}

const text = (w: unknown): string => (typeof w === 'string' ? w.trim() : typeof w === 'number' ? String(w) : '');
const liste = (w: unknown): unknown[] => (Array.isArray(w) ? w : w == null ? [] : [w]);
const objekt = (w: unknown): Record<string, unknown> => (w && typeof w === 'object' && !Array.isArray(w) ? (w as Record<string, unknown>) : {});
const aus = <T extends string>(w: unknown, erlaubt: readonly T[], sonst: T): T => {
  const v = text(w).toLowerCase().replace('ä', 'ae');
  return (erlaubt as readonly string[]).includes(v) ? (v as T) : sonst;
};
const STUFEN: readonly Stufe[] = ['hoch', 'mittel', 'niedrig'];

export const istAnalyse = (roh: unknown): boolean => text(objekt(roh).format).startsWith('analyse-json');

/** Prueft eine Analyse gegen den geladenen Ist-Prozess. Fehler verhindern die Uebernahme, Hinweise nicht. */
export function pruefeAnalyse(rohWert: unknown, ist: Prozess): { analyse: Analyse | null; befunde: Befund[] } {
  const roh = objekt(rohWert);
  const befunde: Befund[] = [];
  const hinweis = (code: string, werte: Record<string, string> = {}) => befunde.push({ art: 'hinweis', code, werte });
  const dimension = (w: unknown, stelle: string): Dimension | null => {
    const d = aus<Dimension | ''>(w, DIMENSIONEN, '');
    if (!d) hinweis('analyse_dimension', { stelle, wert: text(w) || '–' });
    return d || null;
  };

  const bewertung: Bewertung[] = [];
  for (const b of liste(roh.bewertung).map(objekt)) {
    const d = dimension(b.dimension, 'bewertung');
    if (!d || bewertung.some((x) => x.dimension === d)) continue;
    const urteil = aus<Urteil | ''>(b.urteil, ['gut', 'mittel', 'kritisch'], '');
    if (!urteil) { hinweis('analyse_urteil', { dimension: d, wert: text(b.urteil) || '–' }); continue; }
    bewertung.push({ dimension: d, urteil, begruendung: text(b.begruendung) });
  }

  const bekannt = new Set(ist.schritte.map((s) => s.id));
  const feststellungen: Feststellung[] = [];
  liste(roh.befunde).map(objekt).forEach((b, i) => {
    const id = text(b.id) || `b${i + 1}`;
    const d = dimension(b.dimension, id);
    if (!d || !text(b.titel)) return;
    const schritte = liste(b.schritte).map(text).filter((s) => {
      if (bekannt.has(s)) return true;
      hinweis('analyse_schritt', { befund: id, schritt: s || '–' });
      return false;
    });
    feststellungen.push({
      id, dimension: d, titel: text(b.titel), beschreibung: text(b.beschreibung), schritte,
      schwere: aus(b.schwere, STUFEN, 'mittel'), grundlage: aus<Grundlage>(b.grundlage, ['modell', 'nutzer', 'annahme'], 'annahme'),
    });
  });

  const befundIds = new Set(feststellungen.map((f) => f.id));
  const massnahmen: Massnahme[] = [];
  liste(roh.massnahmen).map(objekt).forEach((m, i) => {
    const id = text(m.id) || `m${i + 1}`;
    if (!text(m.titel)) return;
    const bezug = liste(m.befunde).map(text).filter((b) => {
      if (befundIds.has(b)) return true;
      hinweis('analyse_bezug', { massnahme: id, befund: b || '–' });
      return false;
    });
    massnahmen.push({ id, titel: text(m.titel), beschreibung: text(m.beschreibung), befunde: bezug, wirkung: aus(m.wirkung, STUFEN, 'mittel'), aufwand: aus(m.aufwand, STUFEN, 'mittel') });
  });

  if (!bewertung.length && !feststellungen.length) {
    return { analyse: null, befunde: [{ art: 'fehler', code: 'analyse_leer', werte: {} }] };
  }
  const name = text(roh.prozess);
  if (name && name !== ist.name) hinweis('analyse_anderer_prozess', { analyse: name, geladen: ist.name });

  // Der Soll-Prozess ist ein vollstaendiges Prozess-JSON und geht durch dieselbe Pruefung wie jeder andere Prozess.
  let soll: Prozess | null = null;
  if (roh.soll != null) {
    const geprueft = pruefe(roh.soll);
    soll = geprueft.prozess;
    if (!soll) {
      const fehler = geprueft.befunde.filter((b) => b.art === 'fehler');
      hinweis('analyse_soll_fehler', { anzahl: String(fehler.length) });
      befunde.push(...fehler.map((b) => ({ ...b, art: 'hinweis' as const })));
    }
  }
  return { analyse: { prozess: name || ist.name, fazit: text(roh.fazit), bewertung, befunde: feststellungen, massnahmen, offen: liste(roh.offen).map(text).filter(Boolean), soll }, befunde };
}

// ---------- Kennzahlen aus dem Modell ----------
export const KENNZAHLEN = ['aufgaben', 'beteiligte', 'rollen', 'uebergaben', 'nachrichten', 'entscheidungen', 'schleifen', 'systeme', 'ohne_system'] as const;
export type Kennzahl = (typeof KENNZAHLEN)[number];
export type Kennzahlen = Record<Kennzahl, number>;

const systemVon = (s: Schritt): string => {
  const k = Object.keys(s.merkmale).find((x) => /^(system|it-system|anwendung|tool|werkzeug)$/i.test(x.trim()));
  return k ? s.merkmale[k].trim() : '';
};

/** Zaehlt, was sich ohne Sprachmodell und ohne Messwerte aus dem Ablauf ablesen laesst. */
export function kennzahlen(p: Prozess): Kennzahlen {
  const nachId = new Map(p.schritte.map((s) => [s.id, s]));
  const aufgaben = p.schritte.filter((s) => s.typ === 'aufgabe');
  // Uebergabe: der Ablauf wechselt die Rolle. Eine Entscheidung dazwischen aendert daran nichts.
  let uebergaben = 0;
  for (const s of p.schritte) for (const k of s.weiter) if (nachId.get(k.zu)!.lane !== s.lane) uebergaben++;
  // Schleife: eine Kante fuehrt zu einem Schritt zurueck, der auf dem aktuellen Weg schon liegt.
  let schleifen = 0;
  const zustand = new Map<string, 1 | 2>();
  // Ohne Rekursion: eine sehr lange Kette darf den Aufrufstapel nicht sprengen.
  const gehe = (start: string): void => {
    const stapel: { id: string; i: number }[] = [{ id: start, i: 0 }];
    zustand.set(start, 1);
    while (stapel.length) {
      const oben = stapel[stapel.length - 1];
      const k = nachId.get(oben.id)!.weiter[oben.i++];
      if (!k) { zustand.set(oben.id, 2); stapel.pop(); continue; }
      const z = zustand.get(k.zu);
      if (z === 1) schleifen++; else if (!z) { zustand.set(k.zu, 1); stapel.push({ id: k.zu, i: 0 }); }
    }
  };
  for (const s of p.schritte) if (!zustand.has(s.id)) gehe(s.id);
  const systeme = new Set(aufgaben.map(systemVon).filter(Boolean).map((x) => x.toLowerCase()));
  return {
    aufgaben: aufgaben.length,
    beteiligte: p.pools.length,
    rollen: p.pools.reduce((n, x) => n + x.lanes.filter((l) => p.schritte.some((s) => s.lane === l.id)).length, 0),
    uebergaben, nachrichten: p.nachrichten.length,
    entscheidungen: p.schritte.filter((s) => s.typ === 'entscheidung' && s.weiter.length > 1).length,
    schleifen, systeme: systeme.size,
    ohne_system: aufgaben.filter((s) => !systemVon(s)).length,
  };
}

// ---------- Vergleich Ist und Soll ----------
export interface Vergleich { neu: string[]; geaendert: string[]; entfallen: Schritt[] }

/** Schritte gelten als derselbe, wenn sie dieselbe id tragen. Darum behaelt der Soll-Prozess die ids unveraenderter Schritte. */
export function vergleiche(ist: Prozess, soll: Prozess): Vergleich {
  const alt = new Map(ist.schritte.map((s) => [s.id, s]));
  const neuIds = new Set(soll.schritte.map((s) => s.id));
  const laneName = (p: Prozess, id: string) => p.pools.flatMap((x) => x.lanes).find((l) => l.id === id)?.name ?? '';
  const kern = (p: Prozess, s: Schritt) => JSON.stringify([s.typ, s.name, laneName(p, s.lane), s.beschreibung, s.merkmale]);
  return {
    neu: soll.schritte.filter((s) => !alt.has(s.id)).map((s) => s.id),
    geaendert: soll.schritte.filter((s) => alt.has(s.id) && kern(ist, alt.get(s.id)!) !== kern(soll, s)).map((s) => s.id),
    entfallen: ist.schritte.filter((s) => !neuIds.has(s.id)),
  };
}

// ---------- Report ----------
export interface ReportTeile {
  titel: string; stand: string; ist: Prozess; analyse: Analyse;
  bildIst: string; bildSoll: string;
  /** Uebersetzung; der Report erscheint in der Sprache der Oberflaeche. */
  t: (schluessel: string, werte?: Record<string, string | number>) => string;
  /** Farben und Schrift aus den Design-Tokens (helles Theme, damit der Ausdruck lesbar ist). */
  stil: Record<string, string>;
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Eigenstaendige HTML-Datei zum Ablegen und Drucken; laedt nichts nach. */
export function report(r: ReportTeile): string {
  const { t, analyse: a, ist, stil } = r;
  const kIst = kennzahlen(ist);
  const kSoll = a.soll ? kennzahlen(a.soll) : null;
  const v = a.soll ? vergleiche(ist, a.soll) : null;
  const nameVon = (p: Prozess, id: string) => { const s = p.schritte.find((x) => x.id === id); return s ? s.name || s.id : id; };
  const zeilen = (kopf: string[], inhalt: string[][]) =>
    `<table><thead><tr>${kopf.map((k) => `<th>${esc(k)}</th>`).join('')}</tr></thead><tbody>${inhalt.map((z) => `<tr>${z.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const marke = (art: string, wert: string) => `<span class="marke ${art}">${esc(wert)}</span>`;
  const teile: string[] = [
    `<h1>${esc(r.titel)}</h1><p class="leise">${esc(t('report.stand', { stand: r.stand }))}</p>`,
  ];
  if (a.fazit) teile.push(`<h2>${esc(t('analyse.fazit'))}</h2><p>${esc(a.fazit)}</p>`);
  if (a.bewertung.length) teile.push(`<h2>${esc(t('analyse.bewertung'))}</h2>`, zeilen(
    [t('analyse.dimension'), t('analyse.urteil'), t('analyse.begruendung')],
    a.bewertung.map((b) => [esc(t(`analyse.dim_${b.dimension}`)), marke(b.urteil, t(`analyse.urteil_${b.urteil}`)), esc(b.begruendung)])));
  teile.push(`<h2>${esc(t('analyse.kennzahlen'))}</h2><p class="leise">${esc(t('analyse.kennzahlen_hinweis'))}</p>`, zeilen(
    [t('analyse.kennzahl'), t('analyse.ist'), ...(kSoll ? [t('analyse.soll'), t('analyse.aenderung')] : [])],
    KENNZAHLEN.map((k) => {
      const d = kSoll ? kSoll[k] - kIst[k] : 0;
      return [esc(t(`analyse.kz_${k}`)), String(kIst[k]), ...(kSoll ? [String(kSoll[k]), d === 0 ? '±0' : d > 0 ? `+${d}` : `−${-d}`] : [])];
    })));
  if (a.befunde.length) teile.push(`<h2>${esc(t('analyse.befunde'))}</h2>`, ...a.befunde.map((b) =>
    `<section class="eintrag"><h3>${esc(b.titel)} ${marke(b.schwere === 'hoch' ? 'kritisch' : b.schwere === 'mittel' ? 'mittel' : 'gut', t(`analyse.schwere_${b.schwere}`))}</h3>`
    + `<p class="leise">${esc(t(`analyse.dim_${b.dimension}`))} · ${esc(t(`analyse.grundlage_${b.grundlage}`))}</p>`
    + (b.beschreibung ? `<p>${esc(b.beschreibung)}</p>` : '')
    + (b.schritte.length ? `<p class="leise">${esc(t('analyse.betrifft'))}: ${b.schritte.map((s) => esc(nameVon(ist, s))).join(', ')}</p>` : '') + '</section>'));
  if (a.massnahmen.length) teile.push(`<h2>${esc(t('analyse.massnahmen'))}</h2>`, zeilen(
    [t('analyse.massnahme'), t('analyse.wirkung'), t('analyse.aufwand'), t('analyse.befunde')],
    a.massnahmen.map((m) => [
      `<strong>${esc(m.titel)}</strong>${m.beschreibung ? `<br>${esc(m.beschreibung)}` : ''}`,
      esc(t(`analyse.schwere_${m.wirkung}`)), esc(t(`analyse.schwere_${m.aufwand}`)),
      m.befunde.map((id) => esc(a.befunde.find((b) => b.id === id)?.titel ?? id)).join('<br>')])));
  if (a.offen.length) teile.push(`<h2>${esc(t('analyse.offen'))}</h2><ul>${a.offen.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>`);
  teile.push(`<h2 class="umbruch">${esc(t('analyse.ist_ablauf'))}</h2><div class="bild">${r.bildIst}</div>`);
  if (a.soll && v) {
    teile.push(`<h2 class="umbruch">${esc(t('analyse.soll_ablauf'))}</h2><div class="bild">${r.bildSoll}</div>`);
    const gruppe = (titel: string, namen: string[]) => (namen.length ? `<h3>${esc(titel)}</h3><ul>${namen.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '');
    teile.push(gruppe(t('analyse.neu'), v.neu.map((id) => nameVon(a.soll!, id))), gruppe(t('analyse.geaendert'), v.geaendert.map((id) => nameVon(a.soll!, id))),
      gruppe(t('analyse.entfallen'), v.entfallen.map((s) => s.name || s.id)));
  }
  const css = `body{font-family:${stil['schrift']};color:${stil['text']};background:${stil['flaeche']};max-width:1100px;margin:0 auto;padding:32px;line-height:1.5}`
    + `h1{font-size:26px;margin:0}h2{font-size:20px;margin:32px 0 8px;border-bottom:1px solid ${stil['rahmen']};padding-bottom:4px}h3{font-size:16px;margin:16px 0 4px}`
    + `.leise{color:${stil['text-gedaempft']};font-size:14px;margin:4px 0}table{border-collapse:collapse;width:100%;font-size:14px}`
    + `th,td{text-align:left;vertical-align:top;padding:6px 8px;border-bottom:1px solid ${stil['rahmen']}}`
    + `.marke{display:inline-block;font-size:12px;font-weight:600;padding:1px 8px;border-radius:999px;border:1px solid currentColor}`
    + `.marke.gut{color:${stil['erfolg']}}.marke.mittel{color:${stil['warnung']}}.marke.kritisch{color:${stil['fehler']}}`
    + `.bild svg{max-width:100%;height:auto}.eintrag{break-inside:avoid}`
    + `.djs-element.befund .djs-visual>:first-child{stroke:${stil['fehler']}!important;stroke-width:3px!important}`
    + `.djs-element.neu .djs-visual>:first-child{stroke:${stil['erfolg']}!important;stroke-width:3px!important}`
    + `.djs-element.geaendert .djs-visual>:first-child{stroke:${stil['warnung']}!important;stroke-width:3px!important}`
    + `@media print{body{padding:0}.umbruch{break-before:page}}`;
  return `<!doctype html>\n<html lang="${esc(t('report.sprache'))}"><head><meta charset="utf-8"><title>${esc(r.titel)}</title><style>${css}</style></head><body>${teile.join('\n')}</body></html>\n`;
}
