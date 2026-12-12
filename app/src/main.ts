import './styles.css';
import glossar from './glossar.json';
import { h, nach } from './dom';
import { hat, setzeSprache, sprache, t } from './i18n';
import { erzeuge } from './generator';
import { leseText, pruefe as pruefeProzess, type Befund, type Prozess } from './prozess';
import { Modell, type Beschreibung, type Farben, type Verweis } from './modell';
import { akzentFarbe, akzentNamen, anwenden, farben, schriftStufen } from './tokens';
import { laden, pruefe, speichern, zuruecksetzen, VORGABE, type Einstellungen, type Sprache, type Theme } from './zustand';

declare const __APP_VERSION__: string;

let e: Einstellungen = laden();
let seite = 'modell';
let wahl: Beschreibung | null = null;
let dateiname = '';
let elemente = 0;
let xml = '';
let prozess: Prozess | null = null;
let hinweise: Befund[] = [];

const diagrammFarben = (): Farben => {
  const f = farben(e);
  return { flaeche: f['flaeche'], strich: f['text'], text: f['text'] };
};

const modell = new Modell(
  nach('leinwand'),
  (b) => { wahl = b; zeichneDetail(); },
  (faktor) => { nach('zoom-wert').textContent = `${Math.round(faktor * 100)} %`; },
);

// ---------- Einstellungen anwenden ----------
function aendere(teil: Partial<Einstellungen>): void {
  const themaVorher = farben(e);
  e = { ...e, ...teil };
  speichern(e);
  alles();
  const jetzt = farben(e);
  if (themaVorher['flaeche'] !== jetzt['flaeche'] || themaVorher['text'] !== jetzt['text']) void modell.faerbeNeu(diagrammFarben());
}

function alles(): void {
  anwenden(e);
  setzeSprache(e.sprache);
  zeichneKopf();
  zeigeSeite(seite);
  zeichneDetail();
  zeichneHinweise();
  zeichneGlossar();
  zeichneEinstellungen();
}

function schalter<T extends string>(ziel: HTMLElement, werte: readonly T[], aktiv: T, text: (w: T) => string, wahlFn: (w: T) => void): void {
  ziel.replaceChildren(...werte.map((w) =>
    h('button', { type: 'button', 'aria-pressed': String(w === aktiv), 'data-wert': w, onclick: () => wahlFn(w) }, text(w))));
}

const THEMES: readonly Theme[] = ['hell', 'dunkel', 'system'];
const SPRACHEN: readonly Sprache[] = ['de', 'en'];

function zeichneKopf(): void {
  schalter(nach('kopf-sprache'), SPRACHEN, e.sprache, (s) => s.toUpperCase(), (s) => aendere({ sprache: s }));
  schalter(nach('kopf-theme'), THEMES, e.theme, (w) => t(`einstellungen.theme_${w}`), (w) => aendere({ theme: w }));
}

// ---------- Seitenwechsel ----------
function zeigeSeite(name: string): void {
  seite = ['modell', 'glossar', 'einstellungen'].includes(name) ? name : 'modell';
  document.querySelectorAll<HTMLElement>('.seite').forEach((s) => { s.hidden = s.id !== `seite-${seite}`; });
  document.querySelectorAll<HTMLElement>('.menue-punkt').forEach((m) => {
    const aktiv = m.dataset.seite === seite;
    m.classList.toggle('aktiv', aktiv);
    if (aktiv) m.setAttribute('aria-current', 'page'); else m.removeAttribute('aria-current');
  });
  nach('seitentitel').textContent = t(`menue.${seite}`);
  nach('dateiname').textContent = seite === 'modell' && dateiname ? `${dateiname} · ${t('modell.geladen', { elemente })}` : '';
  if (location.hash !== `#${seite}`) history.replaceState(null, '', `#${seite}`);
}

// ---------- Modell laden ----------
const befundText = (b: Befund): string => t(`pruef.${b.code}`, b.werte);

function zeichneHinweise(): void {
  const ziel = nach('hinweise');
  ziel.hidden = hinweise.length === 0;
  if (!hinweise.length) return;
  ziel.replaceChildren(h('details', {},
    h('summary', {}, t('modell.hinweise', { anzahl: hinweise.length }),
      h('button', { class: 'knopf', type: 'button', onclick: () => { hinweise = []; zeichneHinweise(); } }, t('modell.hinweise_zu'))),
    h('ul', { class: 'befunde' }, ...hinweise.map((b) => h('li', {}, befundText(b))))));
}

async function ladeDatei(datei: File): Promise<void> {
  const fehler = nach('fehler');
  const zeigeFehler = (text: string, befunde: Befund[] = []) => {
    nach('fehler-text').textContent = text;
    nach('fehler-liste').replaceChildren(...befunde.map((b) => h('li', {}, befundText(b))));
    fehler.hidden = false; nach('leer').hidden = true;
    dateiname = ''; elemente = 0; xml = ''; prozess = null; hinweise = [];
    nach<HTMLButtonElement>('export').disabled = true;
    zeichneHinweise(); zeigeSeite(seite);
  };
  const endung = /\.([a-z0-9]+)$/i.exec(datei.name)?.[1]?.toLowerCase() ?? '';
  if (!['bpmn', 'xml', 'md', 'json', 'txt'].includes(endung)) { zeigeFehler(t('modell.fehler_typ', { name: datei.name })); return; }
  try {
    let inhalt = await datei.text();
    let neuerProzess: Prozess | null = null;
    let neueHinweise: Befund[] = [];
    if (endung !== 'bpmn' && endung !== 'xml') {
      // Prozessbeschreibung: JSON herausloesen, pruefen, BPMN berechnen
      const gelesen = leseText(inhalt);
      const ergebnis = 'roh' in gelesen ? pruefeProzess(gelesen.roh) : { prozess: null, befunde: [gelesen] };
      const fehlerListe = ergebnis.befunde.filter((b) => b.art === 'fehler');
      if (!ergebnis.prozess) { zeigeFehler(t('modell.fehler_prozess', { name: datei.name, anzahl: fehlerListe.length }), fehlerListe); return; }
      neuerProzess = ergebnis.prozess;
      neueHinweise = ergebnis.befunde;
      inhalt = erzeuge(neuerProzess);
    }
    const ergebnis = await modell.lade(inhalt, diagrammFarben());
    dateiname = datei.name; elemente = ergebnis.elemente; xml = inhalt; prozess = neuerProzess; hinweise = neueHinweise;
    fehler.hidden = true; nach('leer').hidden = true;
    nach<HTMLButtonElement>('export').disabled = false;
    zeichneHinweise(); zeichneDetail();
    zeigeSeite('modell');
  } catch (grund) {
    zeigeFehler(t('modell.fehler_datei', { name: datei.name, grund: grund instanceof Error ? grund.message : String(grund) }));
  }
}

function exportiereBpmn(): void {
  if (!xml) return;
  const link = h('a', { href: URL.createObjectURL(new Blob([xml], { type: 'application/xml' })), download: `${dateiname.replace(/\.[^.]+$/, '')}.bpmn` });
  link.click();
  URL.revokeObjectURL(link.href);
}

// ---------- Detail-Sidebar ----------
const typText = (typ: string): string => (hat(`typ.${typ}`) ? t(`typ.${typ}`) : typ);

function verweisZeile(v: Verweis): HTMLElement {
  const zusatz = [v.typ === 'MessageFlow' ? t('detail.nachricht') : '', v.fluss ? t('detail.ueber', { fluss: v.fluss }) : ''].filter(Boolean).join(' ');
  return h('li', {},
    h('button', { type: 'button', onclick: () => modell.zeige(v.id) }, v.name),
    zusatz ? h('span', { class: 'gedaempft' }, ` · ${zusatz}`) : null);
}

function zeichneDetail(): void {
  const ziel = nach('detail');
  if (!wahl) {
    // Ohne Auswahl: Ueberblick ueber den Prozess, sofern eine Prozessbeschreibung geladen ist
    ziel.replaceChildren(...(prozess ? [
      h('span', { class: 'typ' }, t('detail.prozess')), h('h2', {}, prozess.name),
      ...(prozess.zusammenfassung ? [h('h3', {}, t('detail.beschreibung')), h('p', {}, prozess.zusammenfassung)] : []),
      h('h3', {}, t('detail.umfang')),
      h('p', {}, t('detail.umfang_text', { pools: prozess.pools.length, schritte: prozess.schritte.length, nachrichten: prozess.nachrichten.length })),
      h('hr', { class: 'trenner' }),
    ] : []), h(prozess ? 'h3' : 'h2', {}, t('detail.leer_titel')), h('p', { class: 'gedaempft' }, t('detail.leer_text')));
    return;
  }
  const b = wahl;
  const teile: (HTMLElement | null)[] = [
    h('span', { class: 'typ' }, typText(b.typ)),
    h('h2', {}, b.name || t('detail.ohne_name')),
  ];
  const feld = (titel: string, wert: string) => { if (wert) teile.push(h('h3', {}, titel), h('p', {}, wert)); };
  if (b.typ !== 'Participant') feld(t('detail.pool'), b.pool);
  feld(t('detail.lane'), b.lane);
  const liste = (titel: string, eintraege: Verweis[]) => {
    if (eintraege.length) teile.push(h('h3', {}, titel), h('ul', {}, ...eintraege.map(verweisZeile)));
  };
  if (b.quelle && b.ziel) {
    liste(t('detail.von'), [{ ...b.quelle, fluss: '', typ: '' }]);
    liste(t('detail.nach'), [{ ...b.ziel, fluss: '', typ: '' }]);
  } else {
    teile.push(h('h3', {}, t('detail.beschreibung')),
      h('p', b.doku ? {} : { class: 'gedaempft' }, b.doku || t('detail.keine_beschreibung')));
    liste(t('detail.eingehend'), b.eingehend);
    liste(t('detail.ausgehend'), b.ausgehend);
  }
  teile.push(h('h3', {}, t('detail.kennung')), h('p', { class: 'gedaempft' }, b.id));
  ziel.replaceChildren(...teile.filter((x): x is HTMLElement => x !== null));
}

// ---------- Glossar ----------
type Eintrag = Record<Sprache, [string, string]>;
function zeichneGlossar(): void {
  const s = sprache();
  const andere: Sprache = s === 'de' ? 'en' : 'de';
  const suche = nach<HTMLInputElement>('glossar-suche').value.trim().toLowerCase();
  const treffer = (glossar as unknown as Eintrag[])
    .filter((g) => !suche || [...g.de, ...g.en].some((text) => text.toLowerCase().includes(suche)))
    .sort((a, b) => a[s][0].localeCompare(b[s][0], s));
  nach('glossar-liste').replaceChildren(...(treffer.length
    ? treffer.map((g) => h('article', { class: 'kachel' },
        h('h2', {}, g[s][0]),
        h('div', { class: 'anders gedaempft', lang: andere }, `${andere.toUpperCase()}: ${g[andere][0]}`),
        h('p', {}, g[s][1])))
    : [h('p', { class: 'gedaempft' }, t('glossar.leer', { suche }))]));
}

// ---------- Einstellungen ----------
function zeichneEinstellungen(): void {
  const zeile = (titel: string, inhalt: HTMLElement) => h('div', { class: 'zeile' }, h('span', {}, titel), inhalt);
  const gruppe = <T extends string>(werte: readonly T[], aktiv: T, text: (w: T) => string, wahlFn: (w: T) => void) => {
    const g = h('div', { class: 'schalter', role: 'group' });
    schalter(g, werte, aktiv, text, wahlFn);
    return g;
  };
  const importFeld = h('input', { type: 'file', accept: '.json', hidden: true, onchange: async (ev: Event) => {
    const datei = (ev.target as HTMLInputElement).files?.[0];
    if (!datei) return;
    try {
      const roh: unknown = JSON.parse(await datei.text());
      if (!roh || typeof roh !== 'object' || !('theme' in roh)) throw new Error('kein Einstellungsobjekt');
      aendere(pruefe(roh));
    } catch { alert(t('einstellungen.import_fehler')); }
  } });
  const exportiere = () => {
    const link = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(e, null, 2)], { type: 'application/json' })), download: 'bpmn-werkbank-einstellungen.json' });
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const akzent = gruppe(akzentNamen, e.akzent, (a) => t(`einstellungen.akzent_${a}`), (a) => aendere({ akzent: a }));
  akzent.querySelectorAll<HTMLElement>('button').forEach((k) => {
    k.prepend(h('span', { 'aria-hidden': 'true', style: `display:inline-block;width:0.7em;height:0.7em;border-radius:50%;margin-right:0.4em;background:${akzentFarbe(k.dataset.wert!, e)};outline:1px solid currentColor` }));
  });

  nach('einstellungen').replaceChildren(
    zeile(t('einstellungen.theme'), gruppe(THEMES, e.theme, (w) => t(`einstellungen.theme_${w}`), (w) => aendere({ theme: w }))),
    zeile(t('einstellungen.sprache'), gruppe(SPRACHEN, e.sprache, (s) => (s === 'de' ? 'Deutsch' : 'English'), (s) => aendere({ sprache: s }))),
    zeile(t('einstellungen.akzent'), akzent),
    zeile(t('einstellungen.schrift'), gruppe(schriftStufen, e.schrift, (g) => t(`einstellungen.schrift_${g}`), (g) => aendere({ schrift: g }))),
    h('hr', { class: 'trenner' }),
    zeile(t('einstellungen.daten'), h('div', { class: 'gruppe' },
      h('button', { class: 'knopf', type: 'button', id: 'einst-export', onclick: exportiere }, t('einstellungen.export')),
      h('button', { class: 'knopf', type: 'button', onclick: () => importFeld.click() }, t('einstellungen.import')),
      importFeld)),
    h('p', { class: 'gedaempft' }, t('einstellungen.hinweis_daten')),
    zeile(t('einstellungen.zuruecksetzen'), h('button', { class: 'knopf knopf-gefahr', type: 'button', id: 'einst-reset', onclick: () => {
      if (!confirm(t('einstellungen.zuruecksetzen_frage'))) return;
      zuruecksetzen();
      aendere({ ...VORGABE });
    } }, t('einstellungen.zuruecksetzen_knopf'))),
    h('hr', { class: 'trenner' }),
    zeile(t('einstellungen.version'), h('span', { class: 'gedaempft' }, __APP_VERSION__)),
  );
}

// ---------- Verdrahtung ----------
document.querySelectorAll<HTMLElement>('.menue-punkt').forEach((m) => m.addEventListener('click', () => zeigeSeite(m.dataset.seite!)));
window.addEventListener('hashchange', () => zeigeSeite(location.hash.slice(1)));
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (e.theme === 'system') { alles(); void modell.faerbeNeu(diagrammFarben()); } });

const dateiFeld = nach<HTMLInputElement>('datei');
nach('oeffnen').addEventListener('click', () => dateiFeld.click());
dateiFeld.addEventListener('change', () => { const d = dateiFeld.files?.[0]; if (d) void ladeDatei(d); dateiFeld.value = ''; });
nach('export').addEventListener('click', exportiereBpmn);
nach('zoom-rein').addEventListener('click', () => modell.zoome(1));
nach('zoom-raus').addEventListener('click', () => modell.zoome(-1));
nach('zoom-passend').addEventListener('click', () => modell.passend());
nach('glossar-suche').addEventListener('input', zeichneGlossar);

const abwurf = nach('abwurf');
abwurf.addEventListener('dragover', (ev) => { ev.preventDefault(); abwurf.classList.add('ziel'); });
abwurf.addEventListener('dragleave', () => abwurf.classList.remove('ziel'));
abwurf.addEventListener('drop', (ev) => {
  ev.preventDefault(); abwurf.classList.remove('ziel');
  const d = ev.dataTransfer?.files?.[0];
  if (d) void ladeDatei(d);
});

seite = location.hash.slice(1) || 'modell';
alles();
