// Prozesssteckbrief als Markdown, berechnet aus dem Prozess-JSON. Aufbau angelehnt an die Steckbrief-Vorlage des
// Ausgangsprojekts (Stammdaten, Zweck, Ausloeser und Ergebnisse, Beteiligte, Schritte, Ablauflogik, Nachrichten, Systeme).
// Was das Modell nicht enthaelt, steht als "nn" da: nichts wird ergaenzt oder geschaetzt.
import type { Prozess, Schritt } from './prozess';
import { kennzahlen, type Kennzahlen } from './analyse';

type T = (schluessel: string, werte?: Record<string, string | number>) => string;
/** Text aus dem Modell als reiner Text: nichts davon darf im Betrachter als Markdown, Link, Bild oder HTML wirken. */
const roh = (w: string): string => w.replace(/\\/g, '\\\\').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/[[\]`]/g, '\\$&').replace(/^(\s*)([#+-]|\d+[.)])/gm, '$1\\$2');
const zeile = (w: string): string => roh(w.replace(/\s*\n\s*/g, ' ').trim());
const zelle = (w: string): string => (zeile(w) || 'nn').replace(/\|/g, '\\|');
const tabelle = (kopf: string[], zeilen: string[][]): string =>
  [`| ${kopf.join(' | ')} |`, `| ${kopf.map(() => '---').join(' | ')} |`, ...zeilen.map((z) => `| ${z.map(zelle).join(' | ')} |`)].join('\n');
export const SYSTEM = /^(system|it-system|anwendung|tool|werkzeug)$/i;
export const systemVon = (s: Schritt): string => Object.entries(s.merkmale).find(([k]) => SYSTEM.test(k.trim()))?.[1].trim() ?? '';

export function steckbrief(p: Prozess, t: T, stand: string, offen: string[] = []): string {
  const pool = (id: string) => p.pools.find((x) => x.id === id);
  const lane = (s: Schritt) => { const l = pool(s.pool)?.lanes.find((x) => x.id === s.lane); return l && !l.implizit ? l.name : '–'; };
  const name = (id: string) => p.schritte.find((s) => s.id === id)?.name || pool(id)?.name || id;
  const vor = (id: string) => p.schritte.filter((s) => s.weiter.some((k) => k.zu === id)).map((s) => s.id).join('; ') || '–';
  const typ = (s: Schritt) => t(`bearbeiten.typ_${s.typ}`);
  const k: Kennzahlen = kennzahlen(p);
  const systeme = new Map<string, string[]>();
  for (const s of p.schritte) { const sys = systemVon(s); if (sys) systeme.set(sys, [...(systeme.get(sys) ?? []), s.id]); }
  const teile = [
    `# ${t('steckbrief.titel', { prozess: zeile(p.name) })}`, '',
    `## A ${t('steckbrief.stammdaten')}`,
    tabelle([t('steckbrief.feld'), t('steckbrief.wert')], [
      [t('steckbrief.prozessname'), p.name], [t('steckbrief.stand'), stand], [t('steckbrief.status'), t('steckbrief.entwurf')],
      [t('steckbrief.eigner'), ''], [t('steckbrief.umfang'), t('detail.umfang_text', { pools: p.pools.length, schritte: p.schritte.length, nachrichten: p.nachrichten.length })],
      ...(['aufgaben', 'uebergaben', 'entscheidungen', 'schleifen', 'systeme'] as const).map((z) => [t(`analyse.kz_${z}`), String(k[z])]),
    ]), '',
    `## B ${t('steckbrief.zweck')}`, roh(p.zusammenfassung) || 'nn', '',
    `## C ${t('steckbrief.ausloeser')}`,
    tabelle(['ID', t('steckbrief.bezeichnung'), 'Pool', t('steckbrief.art')],
      p.schritte.filter((s) => s.typ === 'start' || s.typ === 'ende').map((s) => [s.id, s.name, pool(s.pool)?.name ?? '', typ(s)])), '',
    `## D ${t('steckbrief.beteiligte')}`,
    tabelle(['Pool', 'Lane', t('steckbrief.schritte')], p.pools.flatMap((x) => x.lanes.map((l) =>
      [x.name, l.implizit ? '–' : l.name, String(p.schritte.filter((s) => s.lane === l.id).length)]))), '',
    `## E ${t('steckbrief.ablauf')}`,
    tabelle(['ID', t('steckbrief.bezeichnung'), 'Pool', 'Lane', t('bearbeiten.typ'), t('detail.eingehend'), t('detail.ausgehend')],
      p.schritte.filter((s) => s.typ !== 'entscheidung' && s.typ !== 'parallel').map((s) => [s.id, s.name, pool(s.pool)?.name ?? '', lane(s), typ(s), vor(s.id), s.weiter.map((w) => w.zu).join('; ') || '–'])), '',
    `### ${t('steckbrief.details')}`,
    tabelle(['ID', t('detail.beschreibung'), 'System', t('bearbeiten.merkmale')],
      p.schritte.filter((s) => s.typ === 'aufgabe').map((s) => [s.id, s.beschreibung, systemVon(s) || '–',
        Object.entries(s.merkmale).filter(([m]) => !SYSTEM.test(m.trim())).map(([m, v]) => `${m}: ${v}`).join('; ') || '–'])), '',
    `## F ${t('steckbrief.logik')}`,
    tabelle(['ID', t('bearbeiten.typ'), t('steckbrief.frage'), t('steckbrief.ausgaenge')],
      p.schritte.filter((s) => s.typ === 'entscheidung' || s.typ === 'parallel').map((s) =>
        [s.id, typ(s), s.name || '–', s.weiter.map((w) => `${w.bedingung || '–'} → ${w.zu}`).join('; ') || '–'])), '',
    `## H ${t('steckbrief.nachrichten')}`,
    tabelle([t('steckbrief.nachricht'), t('detail.von'), t('detail.nach')], p.nachrichten.map((n) => [n.name, name(n.von), name(n.nach)])), '',
    `## I ${t('steckbrief.systeme')}`,
    tabelle(['System', t('steckbrief.schritte')], [...systeme].map(([sys, ids]) => [sys, ids.join('; ')])), '',
    `## O ${t('steckbrief.offen')}`,
    offen.length ? offen.map((o) => `- ${zeile(o)}`).join('\n') : 'nn', '',
    `_${t('steckbrief.fuss')}_`, '',
  ];
  return teile.join('\n');
}
