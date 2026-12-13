// Tafel unter dem Diagramm: Ueberblick, Schrittliste, Beteiligte, Nachrichten und Pruefung des angezeigten Prozesses.
// Jede Zeile fuehrt zum Element im Diagramm; so laesst sich ein grosses Modell auch als Liste lesen.
import { h } from './dom';
import { t } from './i18n';
import { kennzahlen, KENNZAHLEN } from './analyse';
import type { Befund, Prozess, Schritt } from './prozess';
import { WARNUNGEN, qualitaet } from './regeln';
import { systemVon } from './steckbrief';
import { symbol } from './symbole';

export const REITER = ['ueberblick', 'schritte', 'beteiligte', 'nachrichten', 'pruefung'] as const;
export type Reiter = (typeof REITER)[number];
export interface TafelDaten { prozess: Prozess | null; dateiname: string; elemente: number; befunde: Befund[]; soll: boolean }
export interface TafelAktionen { zeige(schrittOderPool: string): void; fokus(schritte: string[]): void; text(b: Befund): string }

let reiter: Reiter = 'ueberblick';
let zu = false;
let filter = '';
let fokusLane = '';

export function waehleReiter(r: Reiter): void { reiter = r; zu = false; }
/** Filter und Rollenfokus gehoeren zum gezeichneten Diagramm; nach einem Neuzeichnen gelten sie nicht mehr. */
export function setzeTafelZurueck(): void { filter = ''; fokusLane = ''; }

export function zeichneTafel(ziel: HTMLElement, d: TafelDaten, a: TafelAktionen): void {
  ziel.hidden = !d.prozess && !d.elemente;
  if (ziel.hidden) return;
  const p = d.prozess;
  const neu = () => zeichneTafel(ziel, d, a);
  const anzahl: Partial<Record<Reiter, number>> = p ? { schritte: p.schritte.length, beteiligte: p.pools.reduce((n, x) => n + x.lanes.length, 0), nachrichten: p.nachrichten.length, pruefung: d.befunde.length } : {};
  const leiste = h('div', { class: 'tafel-kopf', role: 'tablist' },
    ...REITER.filter((r) => p || r === 'ueberblick').map((r) => h('button', {
      type: 'button', role: 'tab', class: 'reiter', 'data-reiter': r, 'aria-selected': String(r === reiter && !zu),
      onclick: () => { zu = r === reiter && !zu; reiter = r; neu(); },
    }, t(`tafel.${r}`), anzahl[r] !== undefined ? h('span', { class: `zahl${r === 'pruefung' && d.befunde.some((b) => WARNUNGEN.has(b.code)) ? ' warn' : ''}` }, String(anzahl[r])) : null)),
    h('span', { class: 'fuell' }),
    h('button', { type: 'button', class: 'knopf klein-knopf', id: 'tafel-zu', 'aria-expanded': String(!zu), onclick: () => { zu = !zu; neu(); } }, zu ? t('tafel.auf') : t('tafel.zu')));
  ziel.classList.toggle('zu', zu);
  if (zu) { ziel.replaceChildren(leiste); return; }
  ziel.replaceChildren(leiste, h('div', { class: 'tafel-inhalt', role: 'tabpanel' }, ...inhalt(p && reiter !== 'ueberblick' ? reiter : 'ueberblick', d, a, neu)));
}

const lane = (p: Prozess, s: Schritt): string => {
  const pool = p.pools.find((x) => x.id === s.pool);
  const l = pool?.lanes.find((x) => x.id === s.lane);
  return l && !l.implizit ? `${pool!.name} · ${l.name}` : pool?.name ?? '';
};
const sprung = (text: string, tu: () => void): HTMLElement => h('button', { type: 'button', class: 'verweis', onclick: tu }, text);
const tabelle = (kopf: string[], zeilen: HTMLElement[]): HTMLElement =>
  h('table', { class: 'liste' }, h('thead', {}, h('tr', {}, ...kopf.map((k) => h('th', { scope: 'col' }, k)))), h('tbody', {}, ...zeilen));

function inhalt(r: Reiter, d: TafelDaten, a: TafelAktionen, neu: () => void): HTMLElement[] {
  const p = d.prozess;
  if (!p) return [h('p', { class: 'gedaempft' }, t('tafel.nur_ansicht', { elemente: d.elemente }))];
  const name = (id: string): string => p.schritte.find((s) => s.id === id)?.name || p.pools.find((x) => x.id === id)?.name || id;

  if (r === 'ueberblick') {
    const k = kennzahlen(p);
    const eckpunkt = (typ: Schritt['typ']) => p.schritte.filter((s) => s.typ === typ).map((s) => sprung(s.name || s.id, () => a.zeige(s.id)));
    const systeme = [...new Set(p.schritte.map(systemVon).filter(Boolean))];
    const paar = (titel: string, ...wert: (Node | string)[]) => h('div', { class: 'paar' }, h('dt', {}, titel), h('dd', {}, ...(wert.length ? wert : ['–'])));
    const reihe = (teile: HTMLElement[]) => teile.flatMap((x, i) => (i ? [', ', x] : [x]));
    return [h('dl', { class: 'eckdaten' },
      paar(t('tafel.prozess'), p.name), paar(t('tafel.datei'), d.dateiname || '–'), paar(t('tafel.stand'), d.soll ? t('analyse.soll') : t('analyse.ist')),
      paar(t('tafel.ausloeser'), ...reihe(eckpunkt('start'))), paar(t('tafel.ergebnis'), ...reihe(eckpunkt('ende'))),
      paar(t('tafel.systeme'), systeme.join(', ') || '–'),
      paar(t('tafel.qualitaet'), h('span', { class: `urteil ${{ bestanden: 'gut', hinweise: 'mittel', nachbessern: 'kritisch' }[qualitaet(d.befunde)]}`, id: 'qualitaet' }, t(`tafel.q_${qualitaet(d.befunde)}`)))),
      h('div', { class: 'zahlenreihe' }, ...KENNZAHLEN.map((z) => h('span', { class: 'zahlfeld' }, h('strong', {}, String(k[z])), ' ', t(`analyse.kz_${z}`))))];
  }
  if (r === 'schritte') {
    const feld = h('input', { class: 'eingabe', type: 'search', id: 'tafel-filter', placeholder: t('tafel.filter'), 'aria-label': t('tafel.filter'),
      oninput: (ev: Event) => { filter = (ev.target as HTMLInputElement).value; neu(); document.getElementById('tafel-filter')?.focus(); } });
    feld.value = filter;
    const gesucht = filter.trim().toLowerCase();
    const zeilen = p.schritte.map((s, i) => ({ s, nr: i + 1 }))
      .filter(({ s }) => !gesucht || [s.name, s.beschreibung, lane(p, s), systemVon(s)].some((x) => x.toLowerCase().includes(gesucht)))
      .map(({ s, nr }) => h('tr', { 'data-schritt': s.id },
        h('td', { class: 'gedaempft nr' }, String(nr)),
        h('td', {}, h('span', { class: 'typ-symbol', title: t(`bearbeiten.typ_${s.typ}`) }, symbol(s.typ)), sprung(s.name || t(`bearbeiten.typ_${s.typ}`), () => a.zeige(s.id))),
        h('td', {}, lane(p, s)), h('td', {}, systemVon(s) || '–'),
        h('td', { class: 'gedaempft' }, s.weiter.map((w) => (w.bedingung ? `${w.bedingung} → ` : '') + name(w.zu)).join(' · ') || '–')));
    return [h('div', { class: 'tafel-werkzeug' }, feld, h('span', { class: 'gedaempft klein' }, t('tafel.treffer', { anzahl: zeilen.length, gesamt: p.schritte.length }))),
      tabelle(['#', t('tafel.schritt'), t('tafel.rolle'), 'System', t('tafel.weiter')], zeilen)];
  }
  if (r === 'beteiligte') {
    const zeilen = p.pools.flatMap((pool) => pool.lanes.map((l) => {
      const eigene = p.schritte.filter((s) => s.lane === l.id);
      const aktiv = fokusLane === l.id;
      return h('tr', { 'data-lane': l.id },
        h('td', {}, h('span', { class: 'typ-symbol' }, symbol('pool')), pool.name), h('td', {}, l.implizit ? '–' : l.name),
        h('td', {}, String(eigene.filter((s) => s.typ === 'aufgabe').length)),
        h('td', {}, eigene.length ? h('button', { type: 'button', class: 'knopf klein-knopf', 'aria-pressed': String(aktiv), onclick: () => {
          fokusLane = aktiv ? '' : l.id; a.fokus(aktiv ? [] : eigene.map((s) => s.id)); neu();
        } }, aktiv ? t('tafel.fokus_aus') : t('tafel.fokus')) : h('span', { class: 'gedaempft' }, t('tafel.zugeklappt'))));
    }));
    return [tabelle(['Pool', t('detail.lane'), t('analyse.kz_aufgaben'), ''], zeilen)];
  }
  if (r === 'nachrichten') {
    if (!p.nachrichten.length) return [h('p', { class: 'gedaempft' }, t('tafel.keine_nachrichten'))];
    return [tabelle([t('tafel.nachricht'), t('detail.von'), t('detail.nach')], p.nachrichten.map((n) => h('tr', {},
      h('td', {}, h('span', { class: 'typ-symbol' }, symbol('nachricht')), n.name || '–'),
      h('td', {}, sprung(name(n.von), () => a.zeige(n.von))), h('td', {}, sprung(name(n.nach), () => a.zeige(n.nach))))))];
  }
  const q = qualitaet(d.befunde);
  return [h('p', {}, h('span', { class: `urteil ${{ bestanden: 'gut', hinweise: 'mittel', nachbessern: 'kritisch' }[q]}` }, t(`tafel.q_${q}`)), ' ', h('span', { class: 'gedaempft' }, t(`tafel.q_${q}_text`))),
    ...(d.befunde.length ? [h('ul', { class: 'pruefliste', id: 'pruefliste' }, ...[...d.befunde].sort((x, y) => Number(WARNUNGEN.has(y.code)) - Number(WARNUNGEN.has(x.code))).map((b) =>
      h('li', { class: WARNUNGEN.has(b.code) ? 'warn' : '' },
        h('span', { class: 'urteil ' + (WARNUNGEN.has(b.code) ? 'kritisch' : 'mittel') }, WARNUNGEN.has(b.code) ? t('tafel.nachbessern') : t('tafel.empfehlung')), ' ',
        a.text(b), ' ', b.werte.schritt && p.schritte.some((s) => s.id === b.werte.schritt) ? sprung(t('tafel.anzeigen'), () => a.zeige(b.werte.schritt)) : null)))] : [])];
}
