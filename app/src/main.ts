import './styles.css';
import glossar from './glossar.json';
import { h, nach } from './dom';
import { hat, setzeSprache, sprache, t } from './i18n';
import { aendereSchritt, alsRoh, benenne, fuegeEin, kannEinfuegen, kannLoeschen, loesche, merkmaleAlsText, merkmaleAusText } from './bearbeiten';
import { ausBpmn, type Verweis as Bezug } from './bpmn';
import { erzeuge } from './generator';
import { leseText, pruefe as pruefeProzess, type Befund, type Prozess, type Typ } from './prozess';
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
// Bei einer geladenen BPMN-Datei bleibt ihr eigenes Layout stehen, bis der Prozess geaendert wird.
// Solange gilt die Zuordnung ihrer Element-IDs zu den Schritten des Prozess-JSON.
let originalIds: Map<string, Bezug> | null = null;
let bearbeitenFehler: Befund[] = [];
let verlauf: Prozess[] = [];

const diagrammFarben = (): Farben => {
  const f = farben(e);
  return { flaeche: f['flaeche'], strich: f['text'], text: f['text'] };
};

const modell = new Modell(
  nach('leinwand'),
  (b) => { wahl = b; bearbeitenFehler = []; zeichneDetail(); },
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

function knoepfe(): void {
  nach<HTMLButtonElement>('export').disabled = !xml;
  nach<HTMLButtonElement>('export-json').disabled = !prozess;
  nach<HTMLButtonElement>('rueckgaengig').disabled = verlauf.length === 0;
}

async function ladeDatei(datei: File): Promise<void> {
  const fehler = nach('fehler');
  const zeigeFehler = (text: string, befunde: Befund[] = []) => {
    nach('fehler-text').textContent = text;
    nach('fehler-liste').replaceChildren(...befunde.map((b) => h('li', {}, befundText(b))));
    fehler.hidden = false; nach('leer').hidden = true;
    dateiname = ''; elemente = 0; xml = ''; prozess = null; hinweise = []; originalIds = null; verlauf = []; bearbeitenFehler = [];
    knoepfe(); zeichneHinweise(); zeigeSeite(seite);
  };
  const endung = /\.([a-z0-9]+)$/i.exec(datei.name)?.[1]?.toLowerCase() ?? '';
  if (!['bpmn', 'xml', 'md', 'json', 'txt'].includes(endung)) { zeigeFehler(t('modell.fehler_typ', { name: datei.name })); return; }
  try {
    let inhalt = await datei.text();
    let neuerProzess: Prozess | null = null;
    let neueHinweise: Befund[] = [];
    let neueIds: Map<string, Bezug> | null = null;
    const istBpmn = endung === 'bpmn' || endung === 'xml';
    if (!istBpmn) {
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
    if (istBpmn) {
      // Bestehendes Modell: in das Prozess-JSON zuruecklesen, damit es bearbeitet und analysiert werden kann
      const nurAnsicht = (gruende: Befund[]): Befund[] => [{ art: 'hinweis', code: 'bpmn_nur_ansicht', werte: {} }, ...gruende.map((g) => ({ ...g, art: 'hinweis' as const }))];
      try {
        const u = await ausBpmn(inhalt, datei.name.replace(/\.[^.]+$/, ''));
        const geprueft = pruefeProzess(u.roh);
        if (geprueft.prozess) {
          neuerProzess = geprueft.prozess; neueIds = u.ids;
          neueHinweise = [...(u.ausgelassen ? [{ art: 'hinweis' as const, code: 'bpmn_vereinfacht', werte: { anzahl: String(u.ausgelassen) } }] : []), ...geprueft.befunde];
        } else neueHinweise = nurAnsicht(geprueft.befunde.filter((b) => b.art === 'fehler'));
      } catch { neueHinweise = nurAnsicht([]); }
    }
    dateiname = datei.name; elemente = ergebnis.elemente; xml = inhalt; prozess = neuerProzess; hinweise = neueHinweise;
    originalIds = neueIds; verlauf = []; bearbeitenFehler = [];
    fehler.hidden = true; nach('leer').hidden = true;
    knoepfe(); zeichneHinweise(); zeichneDetail();
    zeigeSeite('modell');
  } catch (grund) {
    zeigeFehler(t('modell.fehler_datei', { name: datei.name, grund: grund instanceof Error ? grund.message : String(grund) }));
  }
}

function herunterladen(inhalt: string, typ: string, name: string): void {
  const link = h('a', { href: URL.createObjectURL(new Blob([inhalt], { type: typ })), download: name });
  link.click();
  URL.revokeObjectURL(link.href);
}
const stamm = (): string => dateiname.replace(/\.[^.]+$/, '');
function exportiereBpmn(): void { if (xml) herunterladen(xml, 'application/xml', `${stamm()}.bpmn`); }
function exportiereJson(): void { if (prozess) herunterladen(`${JSON.stringify(alsRoh(prozess), null, 2)}\n`, 'application/json', `${stamm()}.json`); }

// ---------- Bearbeiten ----------
const PRAEFIX: Record<string, Bezug['art']> = { S_: 'schritt', L_: 'lane', P_: 'pool' };
/** Welcher Schritt, welche Lane oder welcher Pool des Prozess-JSON steckt hinter einem Diagrammelement? */
function bezugVon(elementId: string): Bezug | undefined {
  if (originalIds) return originalIds.get(elementId);
  const art = PRAEFIX[elementId.slice(0, 2)];
  return art ? { art, id: elementId.slice(2) } : undefined;
}
const elementVon = (b: Bezug): string => `${Object.keys(PRAEFIX).find((k) => PRAEFIX[k] === b.art)}${b.id}`;

/** Uebernimmt einen geaenderten Prozess, wenn er die Pruefung besteht; sonst bleiben die Fehler am Formular stehen. */
async function uebernimm(neu: Prozess, danach?: Bezug, alsRueckschritt = false): Promise<void> {
  const geprueft = pruefeProzess(alsRoh(neu));
  if (!geprueft.prozess) { bearbeitenFehler = geprueft.befunde.filter((b) => b.art === 'fehler'); zeichneDetail(); return; }
  if (prozess && !alsRueckschritt) verlauf.push(prozess);
  prozess = geprueft.prozess; hinweise = geprueft.befunde; bearbeitenFehler = []; originalIds = null;
  xml = erzeuge(prozess);
  elemente = (await modell.lade(xml, diagrammFarben())).elemente;
  knoepfe(); zeichneHinweise(); zeichneDetail(); zeigeSeite(seite);
  if (danach) modell.zeige(elementVon(danach));
}
function rueckgaengig(): void { const vorher = verlauf.pop(); if (vorher) void uebernimm(vorher, undefined, true); }

const TYPEN: readonly Typ[] = ['start', 'aufgabe', 'entscheidung', 'parallel', 'zwischenereignis', 'ende'];
function feld(titel: string, eingabe: HTMLElement): HTMLElement { return h('label', { class: 'feld' }, h('span', {}, titel), eingabe); }
function eingabe(id: string, wert: string): HTMLInputElement { const e = h('input', { class: 'eingabe', id, type: 'text' }); e.value = wert; return e; }
function textfeld(id: string, wert: string, zeilen: number): HTMLTextAreaElement { const e = h('textarea', { class: 'eingabe', id, rows: String(zeilen) }); e.value = wert; return e; }
function auswahl(id: string, werte: [string, string][], aktiv: string): HTMLSelectElement {
  const e = h('select', { class: 'eingabe', id }, ...werte.map(([wert, text]) => h('option', { value: wert }, text)));
  e.value = aktiv;
  return e;
}

/** Formular unter der Beschreibung: aendert das Prozess-JSON, das Diagramm wird daraus neu berechnet. */
function bearbeitenBereich(bezug: Bezug | undefined): HTMLElement[] {
  if (!prozess) return [];
  const p = prozess;
  const teile: HTMLElement[] = [h('hr', { class: 'trenner' }), h('h3', {}, t('bearbeiten.titel'))];
  if (originalIds) teile.push(h('p', { class: 'gedaempft klein' }, t('bearbeiten.hinweis_layout')));
  const knopf = (id: string, text: string, tu: () => void, klasse = 'knopf') => h('button', { class: klasse, id, type: 'button', onclick: tu }, text);

  if (!bezug) {
    const name = eingabe('b-name', p.name), kurz = textfeld('b-beschreibung', p.zusammenfassung, 4);
    teile.push(feld(t('bearbeiten.prozessname'), name), feld(t('detail.beschreibung'), kurz),
      h('div', { class: 'gruppe' }, knopf('b-uebernehmen', t('bearbeiten.uebernehmen'), () => void uebernimm(benenne(p, 'prozess', '', name.value, kurz.value)), 'knopf knopf-haupt')));
  } else if (bezug.art !== 'schritt') {
    const pool = p.pools.find((x) => x.id === bezug.id), lane = p.pools.flatMap((x) => x.lanes).find((l) => l.id === bezug.id);
    const name = eingabe('b-name', (bezug.art === 'pool' ? pool?.name : lane?.name) ?? '');
    teile.push(feld(t('bearbeiten.name'), name),
      h('div', { class: 'gruppe' }, knopf('b-uebernehmen', t('bearbeiten.uebernehmen'), () => void uebernimm(benenne(p, bezug.art as 'pool' | 'lane', bezug.id, name.value), bezug), 'knopf knopf-haupt')));
  } else {
    const s = p.schritte.find((x) => x.id === bezug.id);
    if (!s) return [];
    const lanes = p.pools.find((x) => x.id === s.pool)!.lanes;
    const name = eingabe('b-name', s.name);
    const typ = auswahl('b-typ', TYPEN.map((w) => [w, t(`bearbeiten.typ_${w}`)]), s.typ);
    const lane = auswahl('b-lane', lanes.map((l) => [l.id, l.name]), s.lane);
    const text = textfeld('b-beschreibung', s.beschreibung, 5);
    const merkmale = textfeld('b-merkmale', merkmaleAlsText(s.merkmale), 3);
    merkmale.placeholder = t('bearbeiten.merkmale_beispiel');
    const bedingungen = s.weiter.map((k) => { const e = eingabe('', k.bedingung); e.classList.add('b-bedingung'); return e; });
    const nameVon = (id: string) => p.schritte.find((x) => x.id === id)?.name || id;
    teile.push(feld(t('bearbeiten.name'), name), feld(t('bearbeiten.typ'), typ));
    if (lanes.length > 1) teile.push(feld(t('detail.lane'), lane));
    teile.push(feld(t('detail.beschreibung'), text), feld(t('bearbeiten.merkmale'), merkmale));
    if (s.weiter.length > 1) s.weiter.forEach((k, i) => teile.push(feld(t('bearbeiten.bedingung', { ziel: nameVon(k.zu) }), bedingungen[i])));
    const aenderung = () => aendereSchritt(p, s.id, {
      name: name.value, typ: typ.value as Typ, lane: lane.value, beschreibung: text.value, merkmale: merkmaleAusText(merkmale.value),
      bedingungen: s.weiter.length > 1 ? bedingungen.map((b) => b.value) : undefined,
    });
    const einfuegen = knopf('b-einfuegen', t('bearbeiten.einfuegen'), () => {
      const { prozess: neu, id } = fuegeEin(aenderung(), s.id, t('bearbeiten.neuer_schritt'));
      void uebernimm(neu, { art: 'schritt', id });
    });
    const weg = knopf('b-loeschen', t('bearbeiten.loeschen'), () => {
      if (confirm(t('bearbeiten.loeschen_frage', { name: s.name || s.id }))) void uebernimm(loesche(p, s.id));
    }, 'knopf knopf-gefahr');
    einfuegen.disabled = !kannEinfuegen(s); weg.disabled = !kannLoeschen(p, s);
    if (einfuegen.disabled) einfuegen.title = t('bearbeiten.einfuegen_nicht');
    if (weg.disabled) weg.title = t('bearbeiten.loeschen_nicht');
    teile.push(h('div', { class: 'gruppe' }, knopf('b-uebernehmen', t('bearbeiten.uebernehmen'), () => void uebernimm(aenderung(), bezug), 'knopf knopf-haupt'), einfuegen, weg));
  }
  if (bearbeitenFehler.length) teile.push(h('ul', { class: 'befunde fehlerliste', id: 'b-fehler' }, ...bearbeitenFehler.map((b) => h('li', {}, befundText(b)))));
  return teile;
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
    ] : []), h(prozess ? 'h3' : 'h2', {}, t('detail.leer_titel')), h('p', { class: 'gedaempft' }, t('detail.leer_text')),
      ...bearbeitenBereich(undefined));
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
  ziel.replaceChildren(...teile.filter((x): x is HTMLElement => x !== null), ...(bezugVon(b.id) ? bearbeitenBereich(bezugVon(b.id)) : []));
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
nach('export-json').addEventListener('click', exportiereJson);
nach('rueckgaengig').addEventListener('click', rueckgaengig);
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
