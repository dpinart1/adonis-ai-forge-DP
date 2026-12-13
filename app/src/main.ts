import './styles.css';
import glossar from './glossar.json';
import { h, nach } from './dom';
import { hat, setzeSprache, sprache, t } from './i18n';
import { DIMENSIONEN, KENNZAHLEN, istAnalyse, kennzahlen, pruefeAnalyse, report, vergleiche, type Analyse } from './analyse';
import { aendereSchritt, alsRoh, benenne, fuegeEin, kannEinfuegen, kannLoeschen, loesche, merkmaleAlsText, merkmaleAusText } from './bearbeiten';
import { ausBpmn, type Verweis as Bezug } from './bpmn';
import { erzeuge } from './generator';
import { leseText, pruefe as pruefeProzess, type Befund, type Prozess, type Typ } from './prozess';
import { Modell, type Beschreibung, type Farben, type Verweis } from './modell';
import beispielProzess from '../tests/faelle/wohngeld_beantragen.md?raw';
import beispielAnalyse from '../tests/faelle/wohngeld_beantragen_analyse.md?raw';
import { erstelleAssistent } from './assistent';
import { pruefeRegeln, qualitaet } from './regeln';
import { steckbrief } from './steckbrief';
import { setzeSymbole, symbol, symbolFuerTyp } from './symbole';
import { setzeTafelZurueck, waehleReiter, zeichneTafel } from './tafel';
import { OHNE, ladeStatus, zeichneN8n, zeichneSchnittstellen, zeichneSprachmodell, type Status } from './verbindung';
import { akzentFarbe, akzentNamen, anwenden, druckStil, farben, schriftStufen } from './tokens';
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
// Der Hinweiskasten laesst sich schliessen; die Befunde selbst bleiben fuer Tafel und Qualitaetsurteil bestehen.
let hinweiseZu = false;
// Bei einer geladenen BPMN-Datei bleibt ihr eigenes Layout stehen, bis der Prozess geaendert wird.
// Solange gilt die Zuordnung ihrer Element-IDs zu den Schritten des Prozess-JSON.
let originalIds: Map<string, Bezug> | null = null;
let bearbeitenFehler: Befund[] = [];
let verlauf: Prozess[] = [];
// Analyse zum geladenen Prozess; mit Soll-Prozess laesst sich die Anzeige zwischen Ist und Soll umschalten.
let analyse: Analyse | null = null;
let analyseHinweise: Befund[] = [];
let analyseFehler = '';
// Die Analyse, wie sie geliefert wurde (analyse-json/1): so geht sie unveraendert an n8n.
let analyseRoh: unknown = null;
// Stand des Prozesses, auf den sich die Analyse bezieht. Weicht der Prozess davon ab, gilt die Analyse als veraltet:
// sie bleibt lesbar, geht aber weder in den Report noch an n8n.
let analyseStand = '';
const analyseVeraltet = (): boolean => !!analyse && !!prozess && JSON.stringify(alsRoh(prozess)) !== analyseStand;
let sicht: 'ist' | 'soll' = 'ist';
// Betriebsart und Verbindungen meldet der Server; ohne Antwort gilt enterprise ohne Sprachmodell.
let status: Status = OHNE;
// Lesehilfen im Diagramm: Suchtreffer, Pfad des gewaehlten Elements, Schritte einer Rolle
let treffer: { id: string; name: string }[] = [];
let trefferNr = -1;
let pfadAn = false;
let rollenFokus: string[] = [];

const diagrammFarben = (): Farben => {
  const f = farben(e);
  return { flaeche: f['flaeche'], strich: f['text'], text: f['text'] };
};

const modell = new Modell(
  nach('leinwand'),
  (b) => { wahl = b; bearbeitenFehler = []; zeichneDetail(); fokussiere(); },
  (faktor) => { nach('zoom-wert').textContent = `${Math.round(faktor * 100)} %`; },
);

// ---------- Einstellungen anwenden ----------
function aendere(teil: Partial<Einstellungen>): void {
  const themaVorher = farben(e);
  e = { ...e, ...teil };
  speichern(e);
  alles();
  const jetzt = farben(e);
  if (themaVorher['flaeche'] !== jetzt['flaeche'] || themaVorher['text'] !== jetzt['text']) void modell.faerbeNeu(diagrammFarben()).then(fokussiere);
}

function alles(): void {
  anwenden(e);
  setzeSprache(e.sprache);
  setzeSymbole();
  zeichneKopf();
  zeichneModus();
  zeigeSeite(seite);
  zeichneStart();
  zeichneRahmen();
  zeichneVerbindungen();
  assistent.zeichne();
  zeichneDetail();
  zeichneHinweise(); zeichneLadefehler();
  zeichneSicht();
  zeichneAnalyse();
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
const SEITEN = ['start', 'modell', 'assistent', 'analyse', 'daten', 'sprachmodell', 'schnittstellen', 'n8n', 'glossar', 'einstellungen'];
function zeigeSeite(name: string): void {
  seite = SEITEN.includes(name) ? name : 'modell';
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
  const offen = hinweise.length > 0 && !hinweiseZu;
  ziel.hidden = !offen;
  ziel.replaceChildren(
    ...(offen ? [h('details', {},
      h('summary', {}, t('modell.hinweise', { anzahl: hinweise.length }),
        h('button', { class: 'knopf', type: 'button', onclick: () => { hinweiseZu = true; zeichneHinweise(); } }, t('modell.hinweise_zu'))),
      h('ul', { class: 'befunde' }, ...hinweise.map((b) => h('li', {}, befundText(b)))))] : []));
}

/** Fehlgeschlagenes Laden, waehrend ein Modell geladen ist: das Modell bleibt stehen, der Fehler steht darueber. */
let ladefehler: { text: string; befunde: Befund[] } | null = null;
function zeichneLadefehler(): void {
  const ziel = nach('ladefehler');
  ziel.hidden = !ladefehler;
  ziel.replaceChildren(...(ladefehler ? [
    h('button', { class: 'knopf', type: 'button', id: 'ladefehler-zu', onclick: () => { ladefehler = null; zeichneLadefehler(); } }, t('modell.hinweise_zu')),
    h('strong', {}, ladefehler.text),
    h('ul', { class: 'befunde' }, ...ladefehler.befunde.map((b) => h('li', {}, befundText(b)))),
    h('p', { class: 'gedaempft', id: 'ladefehler-bleibt' }, t('modell.ladefehler_bleibt', { name: prozess?.name || dateiname })),
  ] : []));
}

function knoepfe(): void {
  nach<HTMLButtonElement>('export').disabled = !xml;
  nach<HTMLButtonElement>('export-json').disabled = !prozess;
  nach<HTMLButtonElement>('rueckgaengig').disabled = verlauf.length === 0 || sicht === 'soll';
  nach<HTMLButtonElement>('report').disabled = !analyse || analyseVeraltet();
  nach<HTMLInputElement>('suche').disabled = !xml;
  zeichneRahmen();
}

async function ladeDatei(datei: File): Promise<void> {
  let inhalt = '';
  try { inhalt = await datei.text(); } catch { /* unlesbar: ladeInhalt meldet den leeren Inhalt als Fehler */ }
  await ladeInhalt(datei.name, inhalt);
}
/** Laedt Prozessbeschreibung, BPMN oder Analyse aus Text: aus einer Datei, der Zwischenablage oder vom Assistenten. */
async function ladeInhalt(name: string, text: string, wechsle = true, alsAenderung = false): Promise<boolean> {
  const datei = { name };
  const fehler = nach('fehler');
  const zeigeFehler = (text: string, befunde: Befund[] = []): false => {
    if (xml) {
      // Ein Modell ist geladen: es bleibt samt ungespeicherter Aenderungen und Analyse stehen.
      ladefehler = { text, befunde };
      zeichneLadefehler(); zeigeSeite(wechsle ? 'modell' : seite);
      return false;
    }
    nach('fehler-text').textContent = text;
    nach('fehler-liste').replaceChildren(...befunde.map((b) => h('li', {}, befundText(b))));
    fehler.hidden = false; nach('leer').hidden = true;
    dateiname = ''; elemente = 0; xml = ''; prozess = null; hinweise = []; originalIds = null; verlauf = []; bearbeitenFehler = [];
    analyse = null; analyseRoh = null; analyseHinweise = []; analyseFehler = ''; sicht = 'ist';
    // Der Fehler steht auf der Modellseite; wer von einer anderen Seite aus laedt, muss ihn dort zu sehen bekommen.
    knoepfe(); zeichneHinweise(); zeichneSicht(); zeichneAnalyse(); zeigeSeite(wechsle ? 'modell' : seite);
    return false;
  };
  const endung = /\.([a-z0-9]+)$/i.exec(datei.name)?.[1]?.toLowerCase() ?? '';
  if (!['bpmn', 'xml', 'md', 'json', 'txt'].includes(endung)) return zeigeFehler(t('modell.fehler_typ', { name: datei.name }));
  try {
    let inhalt = text;
    let neuerProzess: Prozess | null = null;
    let neueHinweise: Befund[] = [];
    let neueIds: Map<string, Bezug> | null = null;
    const istBpmn = endung === 'bpmn' || endung === 'xml';
    if (!istBpmn) {
      // Prozessbeschreibung: JSON herausloesen, pruefen, BPMN berechnen
      const gelesen = leseText(inhalt);
      if ('roh' in gelesen && istAnalyse(gelesen.roh)) return ladeAnalyse(gelesen.roh, datei.name, wechsle);
      const ergebnis = 'roh' in gelesen ? pruefeProzess(gelesen.roh) : { prozess: null, befunde: [gelesen] };
      const fehlerListe = ergebnis.befunde.filter((b) => b.art === 'fehler');
      if (!ergebnis.prozess) return zeigeFehler(t('modell.fehler_prozess', { name: datei.name, anzahl: fehlerListe.length }), fehlerListe);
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
          neueHinweise = [...(u.gateways ? [{ art: 'hinweis' as const, code: 'bpmn_gateway_vereinfacht', werte: { anzahl: String(u.gateways) } }] : []),
            ...(u.ausgelassen ? [{ art: 'hinweis' as const, code: 'bpmn_vereinfacht', werte: { anzahl: String(u.ausgelassen) } }] : []), ...geprueft.befunde];
        } else neueHinweise = nurAnsicht(geprueft.befunde.filter((b) => b.art === 'fehler'));
      } catch { neueHinweise = nurAnsicht([]); }
    }
    // Ein Ergebnis des Assistenten ist eine Aenderung am Arbeitsstand: der bisherige Prozess bleibt ueber "Rueckgaengig" erreichbar.
    verlauf = alsAenderung && prozess && neuerProzess ? [...verlauf, prozess] : [];
    dateiname = datei.name; elemente = ergebnis.elemente; xml = inhalt; prozess = neuerProzess; hinweise = neueHinweise; hinweiseZu = false;
    originalIds = neueIds; bearbeitenFehler = [];
    analyse = null; analyseRoh = null; analyseHinweise = []; analyseFehler = ''; sicht = 'ist';
    fehler.hidden = true; nach('leer').hidden = true;
    ladefehler = null; zeichneLadefehler();
    nachLaden();
    knoepfe(); zeichneHinweise(); zeichneSicht(); zeichneAnalyse(); zeichneDetail();
    // Der Assistent zeigt Angaben zum geladenen Prozess (Auftrag, Urteil): nach einem Modellwechsel neu zeichnen.
    assistent.zeichne();
    zeigeSeite(wechsle ? 'modell' : seite);
    return true;
  } catch (grund) {
    // Ein gescheiterter Import hat die Zeichenflaeche geleert: das bisherige Modell wieder zeichnen.
    if (xml) await zeigeSicht(sicht);
    return zeigeFehler(t('modell.fehler_datei', { name: datei.name, grund: grund instanceof Error ? grund.message : String(grund) }));
  }
}

function herunterladen(inhalt: string | Blob, typ: string, name: string): void {
  const link = h('a', { href: URL.createObjectURL(typeof inhalt === 'string' ? new Blob([inhalt], { type: typ }) : inhalt), download: name });
  link.click();
  URL.revokeObjectURL(link.href);
}
const stamm = (): string => dateiname.replace(/\.[^.]+$/, '') + (sicht === 'soll' ? '_soll' : '');
/** Der Prozess, der gerade im Diagramm steht: der geladene (Ist) oder der Soll-Prozess der Analyse. */
const gezeigt = (): Prozess | null => (sicht === 'soll' && analyse?.soll ? analyse.soll : prozess);
function exportiereBpmn(): void { if (xml) herunterladen(sicht === 'soll' && analyse?.soll ? erzeuge(analyse.soll) : xml, 'application/xml', `${stamm()}.bpmn`); }
async function exportiereBild(art: 'svg' | 'png'): Promise<void> {
  const svg = await modell.svg();
  if (!svg) return;
  if (art === 'svg') { herunterladen(svg, 'image/svg+xml', `${stamm()}.svg`); return; }
  // PNG: das SVG in doppelter Aufloesung auf eine Flaeche in der Hintergrundfarbe des Diagramms zeichnen
  const adresse = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const bild = new Image();
    await new Promise<void>((ok, nein) => { bild.onload = () => ok(); bild.onerror = () => nein(new Error('SVG')); bild.src = adresse; });
    const faktor = bild.width * bild.height * 4 > 30_000_000 ? 1 : 2;
    const flaeche = h('canvas', { width: String(Math.ceil(bild.width * faktor)), height: String(Math.ceil(bild.height * faktor)) });
    const stift = flaeche.getContext('2d')!;
    stift.fillStyle = diagrammFarben().flaeche;
    stift.fillRect(0, 0, flaeche.width, flaeche.height);
    stift.drawImage(bild, 0, 0, flaeche.width, flaeche.height);
    const png = await new Promise<Blob | null>((ok) => flaeche.toBlob(ok, 'image/png'));
    if (png) herunterladen(png, 'image/png', `${stamm()}.png`);
  } finally { URL.revokeObjectURL(adresse); }
}
function exportiereSteckbrief(): void {
  const p = gezeigt();
  if (p) herunterladen(steckbrief(p, t, new Date().toLocaleDateString(sprache() === 'de' ? 'de-DE' : 'en-GB'), analyse?.offen ?? []), 'text/markdown', `${stamm()}_steckbrief.md`);
}
function exportiereJson(): void { const p = gezeigt(); if (p) herunterladen(`${JSON.stringify(alsRoh(p), null, 2)}\n`, 'application/json', `${stamm()}.json`); }

// ---------- Analyse ----------
/** Diagrammelement eines Schritts im Ist-Modell (eigenes Layout einer geladenen BPMN-Datei oder berechnetes). */
function elementFuerSchritt(id: string): string {
  if (originalIds) for (const [element, b] of originalIds) if (b.art === 'schritt' && b.id === id) return element;
  return `S_${id}`;
}
/** Diagrammelement im gerade gezeigten Modell: Schritt oder (bei Nachrichten an einen zugeklappten Beteiligten) Pool. */
function elementGezeigt(id: string): string {
  const p = gezeigt();
  if (p && !p.schritte.some((s) => s.id === id)) {
    if (sicht === 'ist' && originalIds) for (const [element, b] of originalIds) if (b.art === 'pool' && b.id === id) return element;
    return `P_${id}`;
  }
  return sicht === 'soll' ? `S_${id}` : elementFuerSchritt(id);
}
function markenIst(): Map<string, string> {
  return new Map((analyse?.befunde ?? []).flatMap((b) => b.schritte).map((id) => [elementFuerSchritt(id), 'befund']));
}
function markenSoll(): Map<string, string> {
  if (!prozess || !analyse?.soll) return new Map();
  const v = vergleiche(prozess, analyse.soll);
  return new Map([...v.neu.map((id): [string, string] => [`S_${id}`, 'neu']), ...v.geaendert.map((id): [string, string] => [`S_${id}`, 'geaendert'])]);
}
/** Zeichnet das Diagramm der gewaehlten Sicht mit den Marken der Analyse. */
async function zeigeSicht(neu: 'ist' | 'soll'): Promise<void> {
  sicht = neu === 'soll' && analyse?.soll ? 'soll' : 'ist';
  if (!xml) return;
  elemente = (await modell.lade(sicht === 'soll' ? erzeuge(analyse!.soll!) : xml, diagrammFarben(), sicht === 'soll' ? markenSoll() : markenIst())).elemente;
  nachLaden();
  knoepfe(); zeichneSicht(); zeichneDetail(); zeigeSeite(seite);
}
function zeichneSicht(): void {
  const ziel = nach('sicht'), legende = nach('legende');
  ziel.hidden = !analyse?.soll;
  legende.hidden = !analyse;
  if (analyse?.soll) schalter(ziel, ['ist', 'soll'] as const, sicht, (w) => t(`analyse.${w}`), (w) => void zeigeSicht(w));
  legende.replaceChildren(...(sicht === 'soll'
    ? [h('span', { class: 'punkt neu' }), t('analyse.neu'), h('span', { class: 'punkt geaendert' }), t('analyse.geaendert')]
    : [h('span', { class: 'punkt befund' }), t('analyse.legende_befund')]));
}

async function ladeAnalyse(roh: unknown, name: string, wechsle = true): Promise<boolean> {
  if (!prozess) { analyseFehler = t('analyse.fehler_ohne_prozess', { name }); zeichneAnalyse(); zeigeSeite('analyse'); return false; }
  const geprueft = pruefeAnalyse(roh, prozess);
  if (!geprueft.analyse) { analyseFehler = t('analyse.fehler_datei', { name, grund: geprueft.befunde.map(befundText).join(' ') }); zeichneAnalyse(); zeigeSeite('analyse'); return false; }
  ladefehler = null; zeichneLadefehler();
  analyseRoh = roh; analyseStand = JSON.stringify(alsRoh(prozess)); analyse = geprueft.analyse; analyseHinweise = geprueft.befunde; analyseFehler = '';
  await zeigeSicht('ist');
  zeichneAnalyse();
  zeigeSeite(wechsle ? 'analyse' : seite);
  return true;
}

async function erstelleReport(): Promise<void> {
  if (!prozess || !analyse || analyseVeraltet()) return;
  const stil = druckStil();
  const f: Farben = { flaeche: stil['flaeche'], strich: stil['text'], text: stil['text'] };
  const inhalt = report({
    titel: t('report.titel', { prozess: prozess.name }), stand: new Date().toLocaleDateString(sprache() === 'de' ? 'de-DE' : 'en-GB'),
    ist: prozess, analyse, t, stil,
    bildIst: await Modell.bild(xml, f, markenIst()),
    bildSoll: analyse.soll ? await Modell.bild(erzeuge(analyse.soll), f, markenSoll()) : '',
  });
  herunterladen(inhalt, 'text/html', `${dateiname.replace(/\.[^.]+$/, '')}_analyse.html`);
}

function zeichneAnalyse(): void {
  const ziel = nach('analyse-inhalt');
  const teile: HTMLElement[] = [];
  if (analyseFehler) teile.push(h('div', { class: 'kachel hinweise', id: 'analyse-fehler' }, analyseFehler));
  if (!prozess) {
    teile.push(h('div', { class: 'kachel' }, h('h2', {}, t('analyse.leer_titel')), h('p', { class: 'gedaempft' }, t('analyse.leer_text'))));
    ziel.replaceChildren(...teile); return;
  }
  if (analyseVeraltet()) teile.push(h('div', { class: 'kachel hinweise', id: 'analyse-veraltet' }, t('analyse.veraltet')));
  const p = prozess, a = analyse;
  const kIst = kennzahlen(p), kSoll = a?.soll ? kennzahlen(a.soll) : null;
  teile.push(h('h2', {}, t('analyse.kennzahlen')), h('p', { class: 'gedaempft klein' }, t('analyse.kennzahlen_hinweis')),
    h('div', { class: 'kennzahlen', id: 'kennzahlen' }, ...KENNZAHLEN.map((k) => {
      const d = kSoll ? kSoll[k] - kIst[k] : 0;
      return h('div', { class: 'kachel kennzahl', 'data-kennzahl': k },
        h('span', { class: 'wert' }, String(kIst[k]), kSoll ? h('span', { class: 'gedaempft soll' }, ` → ${kSoll[k]}${d ? ` (${d > 0 ? '+' : '−'}${Math.abs(d)})` : ''}`) : null),
        h('span', { class: 'gedaempft klein' }, t(`analyse.kz_${k}`)));
    })));
  if (!a) {
    teile.push(h('div', { class: 'kachel' }, h('h2', {}, t('analyse.ohne_titel')), h('p', { class: 'gedaempft' }, t('analyse.ohne_text'))));
    ziel.replaceChildren(...teile); return;
  }
  if (analyseHinweise.length) teile.push(h('div', { class: 'kachel hinweise' }, h('details', {},
    h('summary', {}, t('modell.hinweise', { anzahl: analyseHinweise.length })), h('ul', { class: 'befunde' }, ...analyseHinweise.map((b) => h('li', {}, befundText(b)))))));
  const urteil = (art: string, text: string) => h('span', { class: `urteil ${art}` }, text);
  const zumSchritt = (id: string) => h('button', { class: 'verweis', type: 'button', onclick: async () => {
    await zeigeSicht('ist'); zeigeSeite('modell'); modell.zeige(elementFuerSchritt(id));
  } }, p.schritte.find((s) => s.id === id)?.name || id);
  if (a.fazit) teile.push(h('div', { class: 'kachel' }, h('h2', {}, t('analyse.fazit')), h('p', {}, a.fazit)));
  if (a.bewertung.length) teile.push(h('h2', {}, t('analyse.bewertung')), h('div', { class: 'kachel', id: 'bewertung' },
    ...DIMENSIONEN.flatMap((d) => { const b = a.bewertung.find((x) => x.dimension === d); return b ? [h('div', { class: 'bewertung-zeile' },
      h('strong', {}, t(`analyse.dim_${d}`)), urteil(b.urteil, t(`analyse.urteil_${b.urteil}`)), h('span', {}, b.begruendung))] : []; })));
  if (a.befunde.length) teile.push(h('h2', {}, t('analyse.befunde')), h('div', { class: 'analyse-liste', id: 'befundliste' }, ...a.befunde.map((b) =>
    h('article', { class: 'kachel' },
      h('h3', {}, b.titel, ' ', urteil(b.schwere === 'hoch' ? 'kritisch' : b.schwere === 'mittel' ? 'mittel' : 'gut', t(`analyse.schwere_${b.schwere}`))),
      h('p', { class: 'gedaempft klein' }, `${t(`analyse.dim_${b.dimension}`)} · ${t(`analyse.grundlage_${b.grundlage}`)}`),
      b.beschreibung ? h('p', {}, b.beschreibung) : null,
      b.schritte.length ? h('p', { class: 'klein' }, `${t('analyse.betrifft')}: `, ...b.schritte.flatMap((s, i) => [i ? ', ' : '', zumSchritt(s)])) : null))));
  if (a.massnahmen.length) teile.push(h('h2', {}, t('analyse.massnahmen')), h('div', { class: 'analyse-liste', id: 'massnahmen' }, ...a.massnahmen.map((m) =>
    h('article', { class: 'kachel' }, h('h3', {}, m.titel),
      h('p', { class: 'gedaempft klein' }, `${t('analyse.wirkung')}: ${t(`analyse.schwere_${m.wirkung}`)} · ${t('analyse.aufwand')}: ${t(`analyse.schwere_${m.aufwand}`)}`),
      m.beschreibung ? h('p', {}, m.beschreibung) : null,
      m.befunde.length ? h('p', { class: 'gedaempft klein' }, `${t('analyse.befunde')}: ${m.befunde.map((id) => a.befunde.find((b) => b.id === id)?.titel ?? id).join(' · ')}`) : null))));
  if (a.offen.length) teile.push(h('h2', {}, t('analyse.offen')), h('div', { class: 'kachel' }, h('ul', { class: 'befunde' }, ...a.offen.map((o) => h('li', {}, o)))));
  if (!a.soll) teile.push(h('p', { class: 'gedaempft' }, t('analyse.ohne_soll')));
  ziel.replaceChildren(...teile);
}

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
  prozess = geprueft.prozess; hinweise = geprueft.befunde; hinweiseZu = false; bearbeitenFehler = []; originalIds = null;
  xml = erzeuge(prozess);
  elemente = (await modell.lade(xml, diagrammFarben(), markenIst())).elemente;
  nachLaden();
  knoepfe(); zeichneHinweise(); zeichneAnalyse(); zeichneDetail(); zeigeSeite(seite);
  assistent.zeichne(); // der Auftrag im Kopierweg und sein Urteil gehoeren zum aktuellen Prozess
  if (danach) modell.zeige(elementVon(danach));
}
function rueckgaengig(): void { const vorher = verlauf.pop(); if (vorher) { ladefehler = null; zeichneLadefehler(); void uebernimm(vorher, undefined, true); } }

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
  if (!prozess || sicht === 'soll') return []; // Der Soll-Prozess ist ein Ergebnis der Analyse und wird nur angezeigt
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
    const p = gezeigt();
    ziel.replaceChildren(...(p ? [
      h('span', { class: 'typ' }, sicht === 'soll' ? t('analyse.soll_ablauf') : t('detail.prozess')), h('h2', {}, p.name),
      ...(p.zusammenfassung ? [h('h3', {}, t('detail.beschreibung')), h('p', {}, p.zusammenfassung)] : []),
      h('h3', {}, t('detail.umfang')),
      h('p', {}, t('detail.umfang_text', { pools: p.pools.length, schritte: p.schritte.length, nachrichten: p.nachrichten.length })),
      h('hr', { class: 'trenner' }),
    ] : []), h(p ? 'h3' : 'h2', {}, t('detail.leer_titel')), h('p', { class: 'gedaempft' }, t('detail.leer_text')),
      ...bearbeitenBereich(undefined));
    return;
  }
  const b = wahl;
  const teile: (HTMLElement | null)[] = [
    h('span', { class: 'typ' }, symbol(symbolFuerTyp(b.typ)), typText(b.typ)),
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
  ziel.replaceChildren(...teile.filter((x): x is HTMLElement => x !== null), ...(sicht === 'ist' && bezugVon(b.id) ? bearbeitenBereich(bezugVon(b.id)) : []));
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

// ---------- Lesehilfen im Diagramm ----------
/** Nach jedem Neuzeichnen des Diagramms: Suche, Rollenfokus und Tafelzustand gelten fuer das alte Bild nicht mehr. */
function nachLaden(): void {
  treffer = []; trefferNr = -1; rollenFokus = [];
  nach<HTMLInputElement>('suche').value = '';
  nach('suche-treffer').textContent = '';
  setzeTafelZurueck();
}
/** Eine Hervorhebung zur Zeit: Suchtreffer vor Rollenfokus vor Pfad des gewaehlten Elements. */
function fokussiere(): void {
  if (!modell.geladen) return;
  modell.hebe(treffer.length ? treffer.map((x) => x.id) : rollenFokus.length ? rollenFokus : pfadAn && wahl ? modell.pfad(wahl.id) : []);
}
function suche(): void {
  const text = nach<HTMLInputElement>('suche').value;
  treffer = modell.suche(text); trefferNr = -1;
  nach('suche-treffer').textContent = text.trim() ? t('modell.suche_treffer', { anzahl: treffer.length }) : '';
  fokussiere();
}
function naechsterTreffer(): void {
  if (!treffer.length) return;
  trefferNr = (trefferNr + 1) % treffer.length;
  nach('suche-treffer').textContent = `${trefferNr + 1} / ${treffer.length}`;
  modell.zeige(treffer[trefferNr].id);
}

/** Titelzeile ueber dem Diagramm und Tafel darunter; beides folgt dem gerade gezeigten Prozess. */
function zeichneRahmen(): void {
  const p = gezeigt();
  // Das Urteil gilt dem gezeigten Prozess: fuer den Soll-Prozess wird eigens geprueft.
  const befunde: Befund[] = p ? [...(sicht === 'ist' ? hinweise : pruefeProzess(alsRoh(p)).befunde.filter((b) => b.art === 'hinweis')), ...pruefeRegeln(p)] : [];
  nach('titelzeile').hidden = !xml;
  nach('prozessname').textContent = p?.name ?? dateiname;
  const marke = (text: string, klasse = '') => h('span', { class: `marke-chip ${klasse}` }, text);
  nach('prozess-marken').replaceChildren(...(xml ? [
    analyse ? marke(t(`analyse.${sicht}`), sicht) : null,
    verlauf.length && sicht === 'ist' ? marke(t('modell.geaendert'), 'geaendert') : null,
    p ? h('button', { type: 'button', id: 'qualitaet-chip', class: `marke-chip q-${qualitaet(befunde)}`, title: t('tafel.pruefung'), onclick: () => { waehleReiter('pruefung'); zeichneRahmen(); } }, t(`tafel.q_${qualitaet(befunde)}`)) : marke(t('modell.nur_ansicht')),
  ].filter((x): x is HTMLElement => x !== null) : []));
  zeichneTafel(nach('tafel'), { prozess: p, dateiname, elemente: xml ? elemente : 0, befunde, soll: sicht === 'soll' }, {
    zeige: (id) => modell.zeige(elementGezeigt(id)),
    fokus: (ids) => { rollenFokus = ids.map(elementGezeigt); fokussiere(); },
    text: befundText,
  });
  zeichneDaten();
  zeichneN8nSeite();
  const mitModell = !!status.modell;
  nach('analyse-assistent').hidden = !mitModell;
}

// ---------- Betriebsart ----------
function zeichneModus(): void {
  const text = t(`verbindung.modus_${status.modus}`);
  for (const id of ['kopf-modus', 'fuss-modus']) { const el = nach(id); el.textContent = text; el.className = `modus ${status.modus}`; }
  nach('kopf-modus').title = t(`verbindung.modus_${status.modus}_text`);
  nach('fuss-text').textContent = status.modell?.extern ? t('app.aussen', { host: status.modell.host }) : status.modell ? t('app.lokal_modell') : t('app.lokal');
  nach('fuss-text').classList.toggle('warn', !!status.modell?.extern);
  const marke = nach('marke-assistent');
  marke.hidden = !!status.modell;
  // Ohne Sprachmodell arbeitet der Assistent ueber den Kopierweg zum Copilot-Agenten.
  marke.textContent = t('menue.ueber_copilot');
}
function zeichneVerbindungen(): void {
  zeichneSprachmodell(nach('sprachmodell-inhalt'), status, () => { zeichneVerbindungen(); assistent.zeichne(); });
  zeichneSchnittstellen(nach('schnittstellen-inhalt'), status);
  zeichneN8nSeite();
}
function zeichneN8nSeite(): void {
  const p = gezeigt();
  zeichneN8n(nach('n8n-inhalt'), status, { name: p?.name ?? '', prozess: p ? () => alsRoh(p) : null, analyse: analyse && analyseRoh && !analyseVeraltet() ? () => analyseRoh : null });
}

// ---------- Start ----------
function zeichneStart(): void {
  const knopf = (text: string, tu: () => void, haupt = false) => h('button', { class: haupt ? 'knopf knopf-haupt' : 'knopf', type: 'button', onclick: tu }, text);
  const schritt = (nr: number, bild: string, titel: string, text: string, ...knoepfeDazu: HTMLElement[]) =>
    h('div', { class: 'kachel start-schritt' }, h('span', { class: 'start-nr' }, String(nr)), h('span', { class: 'start-bild' }, symbol(bild)),
      h('div', {}, h('h2', {}, titel), h('p', {}, text), h('div', { class: 'gruppe' }, ...knoepfeDazu)));
  const home = !!status.modell;
  nach('start-inhalt').replaceChildren(
    h('div', { class: 'kachel' }, h('h2', {}, t('start.titel')), h('p', {}, t('start.text')),
      h('p', { class: 'gedaempft' }, h('span', { class: `modus ${status.modus}` }, t(`verbindung.modus_${status.modus}`)), ' ', t(`verbindung.modus_${status.modus}_text`))),
    schritt(1, 'assistent', t('start.s1'), t(home ? 'start.s1_home' : 'start.s1_enterprise'),
      home ? knopf(t('menue.assistent'), () => zeigeSeite('assistent'), true) : knopf(t('start.copilot'), () => zeigeSeite('assistent')),
      ...(home ? [] : [knopf(t('start.einrichtung'), () => zeigeSeite('sprachmodell'))])),
    schritt(2, 'daten', t('start.s2'), t('start.s2_text'), knopf(t('modell.oeffnen'), () => dateiFeld.click(), !home), knopf(t('modell.beispiel'), ladeBeispiel), knopf(t('start.einfuegen'), () => zeigeSeite('daten'))),
    schritt(3, 'modell', t('start.s3'), t('start.s3_text'), knopf(t('menue.modell'), () => zeigeSeite('modell'))),
    schritt(4, 'analyse', t('start.s4'), t(home ? 'start.s4_home' : 'start.s4_enterprise'), knopf(t('menue.analyse'), () => zeigeSeite('analyse'))),
    schritt(5, 'fluss', t('start.s5'), t('start.s5_text'), knopf(t('menue.daten'), () => zeigeSeite('daten'))),
    h('div', { class: 'kachel' }, h('h2', {}, t('start.tasten')), h('p', { class: 'gedaempft' }, t('start.tasten_text'))));
}
function ladeBeispiel(): void { void ladeInhalt('wohngeld_beantragen.md', beispielProzess); }

// ---------- Import und Export ----------
let eingefuegt = '';
function zeichneDaten(): void {
  const p = gezeigt();
  const zeile = (id: string, titel: string, text: string, tu: () => void, an: boolean) => {
    const k = h('button', { class: 'knopf', type: 'button', id, onclick: tu }, t('daten.speichern'));
    k.disabled = !an;
    return h('div', { class: 'export-zeile' }, h('div', {}, h('strong', {}, titel), h('p', { class: 'gedaempft klein' }, text)), k);
  };
  const feld = h('textarea', { class: 'eingabe', id: 'einfuegen', rows: '6', placeholder: t('daten.einfuegen_platz'), 'aria-label': t('daten.einfuegen'),
    oninput: (ev: Event) => { eingefuegt = (ev.target as HTMLTextAreaElement).value; } });
  feld.value = eingefuegt;
  const uebernimmText = () => {
    const text = eingefuegt.trim();
    if (!text) return;
    // Das Feld leert sich erst, wenn der Text geladen ist: ein Fehlgriff kostet die Eingabe nicht.
    void ladeInhalt(text.startsWith('<') ? 'eingefuegt.bpmn' : 'eingefuegt.md', text).then((ok) => { if (ok) { eingefuegt = ''; zeichneDaten(); } });
  };
  nach('daten-inhalt').replaceChildren(
    h('div', { class: 'kachel' }, h('h2', {}, t('daten.import')), h('p', {}, t('daten.import_text')),
      h('div', { class: 'gruppe' }, h('button', { class: 'knopf knopf-haupt', type: 'button', id: 'daten-oeffnen', onclick: () => dateiFeld.click() }, t('modell.oeffnen')),
        h('button', { class: 'knopf', type: 'button', onclick: ladeBeispiel }, t('modell.beispiel'))),
      h('ul', { class: 'befunde' }, h('li', {}, t('daten.f_beschreibung')), h('li', {}, t('daten.f_bpmn')), h('li', {}, t('daten.f_analyse'))),
      h('hr', { class: 'trenner' }), h('h3', {}, t('daten.einfuegen')), h('p', { class: 'gedaempft klein' }, t('daten.einfuegen_text')), feld,
      h('div', { class: 'gruppe' }, h('button', { class: 'knopf', type: 'button', id: 'einfuegen-uebernehmen', onclick: uebernimmText }, t('daten.uebernehmen')))),
    h('div', { class: 'kachel' }, h('h2', {}, t('daten.export')),
      h('p', { class: 'gedaempft' }, xml ? t('daten.export_von', { name: p?.name ?? dateiname, sicht: t(`analyse.${sicht}`) }) : t('daten.export_leer')),
      zeile('ex-bpmn', t('daten.bpmn'), t('daten.bpmn_text'), exportiereBpmn, !!xml),
      zeile('ex-json', t('daten.json'), t('daten.json_text'), exportiereJson, !!p),
      zeile('ex-steckbrief', t('daten.steckbrief'), t('daten.steckbrief_text'), exportiereSteckbrief, !!p),
      zeile('ex-svg', t('daten.svg'), t('daten.svg_text'), () => void exportiereBild('svg'), !!xml),
      zeile('ex-png', t('daten.png'), t('daten.png_text'), () => void exportiereBild('png'), !!xml),
      zeile('ex-report', t('daten.report'), t('daten.report_text'), () => void erstelleReport(), !!analyse && !analyseVeraltet())));
}

// ---------- Assistent ----------
const assistent = erstelleAssistent(nach('assistent-inhalt'), {
  status: () => status, prozess: () => prozess, befundText,
  uebernimm: (name, markdown) => ladeInhalt(name, markdown, false, true),
  speichere: (name, markdown) => herunterladen(markdown, 'text/markdown', name),
  zurSeite: (name) => zeigeSeite(name),
});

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
nach('analyse-oeffnen').addEventListener('click', () => dateiFeld.click());
nach('report').addEventListener('click', () => void erstelleReport());
nach('zoom-rein').addEventListener('click', () => modell.zoome(1));
nach('zoom-raus').addEventListener('click', () => modell.zoome(-1));
nach('zoom-passend').addEventListener('click', () => modell.passend());
nach('glossar-suche').addEventListener('input', zeichneGlossar);
nach('zoom-eins').addEventListener('click', () => modell.eins());
nach('beispiel').addEventListener('click', ladeBeispiel);
nach('leer-beispiel').addEventListener('click', ladeBeispiel);
nach('leer-oeffnen').addEventListener('click', () => dateiFeld.click());
nach('leer-start').addEventListener('click', () => zeigeSeite('start'));
nach('mehr-export').addEventListener('click', () => zeigeSeite('daten'));
nach('analyse-beispiel').addEventListener('click', async () => {
  if (prozess?.name !== 'Wohngeld beantragen') await ladeInhalt('wohngeld_beantragen.md', beispielProzess, false);
  await ladeInhalt('wohngeld_beantragen_analyse.md', beispielAnalyse);
});
nach('analyse-assistent').addEventListener('click', () => { assistent.setzeWeg('analysieren'); zeigeSeite('assistent'); });
nach('suche').addEventListener('input', suche);
nach('suche').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') naechsterTreffer(); });
nach('pfad').addEventListener('click', () => { pfadAn = !pfadAn; nach('pfad').setAttribute('aria-pressed', String(pfadAn)); fokussiere(); });
nach('karte').addEventListener('click', () => nach('karte').setAttribute('aria-pressed', String(modell.karte())));
nach('vollbild').addEventListener('click', () => { if (document.fullscreenElement) void document.exitFullscreen(); else void nach('modell-flaeche').requestFullscreen?.(); });
// Tasten auf der Modellseite: + und - zoomen, 0 passt ein, 1 zeigt 1:1, / springt in die Suche, Esc hebt Suche und Auswahl auf
document.addEventListener('keydown', (ev) => {
  if (seite !== 'modell' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const ziel = ev.target as HTMLElement;
  const imFeld = /^(INPUT|TEXTAREA|SELECT)$/.test(ziel.tagName);
  if (ev.key === 'Escape') { nach<HTMLInputElement>('suche').value = ''; suche(); if (imFeld) ziel.blur(); return; }
  if (imFeld || !modell.geladen) return;
  if (ev.key === '+' || ev.key === '=') modell.zoome(1);
  else if (ev.key === '-') modell.zoome(-1);
  else if (ev.key === '0') modell.passend();
  else if (ev.key === '1') modell.eins();
  else if (ev.key === '/') { ev.preventDefault(); nach('suche').focus(); }
});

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
void ladeStatus().then((s) => { status = s; alles(); });
