// Kleine Liniensymbole. Die Prozesselemente folgen der BPMN-Zeichensprache (Kreis = Ereignis, Raute = Gateway,
// abgerundetes Rechteck = Aufgabe), damit Liste, Seitenleiste und Diagramm dieselbe Sprache sprechen.
type Form = [tag: string, attribute: Record<string, string | number>];
const d = (pfad: string, mehr: Record<string, string | number> = {}): Form => ['path', { d: pfad, ...mehr }];
const kreis = (r: number, mehr: Record<string, string | number> = {}): Form => ['circle', { cx: 10, cy: 10, r, ...mehr }];
const RAUTE = 'M10 2 18 10 10 18 2 10Z';

const FORMEN: Record<string, Form[]> = {
  // BPMN-Elemente
  start: [kreis(7)],
  ende: [kreis(6.5, { 'stroke-width': 3 })],
  zwischenereignis: [kreis(7.5), kreis(5)],
  aufgabe: [['rect', { x: 2, y: 4.5, width: 16, height: 11, rx: 3 }]],
  entscheidung: [d(RAUTE), d('M7.5 7.5l5 5M12.5 7.5l-5 5')],
  parallel: [d(RAUTE), d('M10 6v8M6 10h8')],
  pool: [['rect', { x: 2, y: 4, width: 16, height: 12 }], d('M6 4v12M6 10h12')],
  nachricht: [['rect', { x: 2.5, y: 5, width: 15, height: 10, rx: 1 }], d('M2.5 5.5l7.5 5.5 7.5-5.5')],
  fluss: [d('M3 10h12M11 6l4 4-4 4')],
  // Menue und Werkzeuge
  uebersicht: [d('M3 9.5 10 3l7 6.5V17h-4.5v-5h-5v5H3Z')],
  modell: [['rect', { x: 1.5, y: 7, width: 6, height: 6, rx: 1.5 }], d('M7.5 10h3'), d('M13.5 6.5 17 10l-3.5 3.5L10 10Z')],
  assistent: [d('M3 4h14v9H9l-4 3.5V13H3Z'), d('M7 8.5h6')],
  analyse: [d('M3 17V3M3 17h14'), d('M7 14v-4M11 14V7M15 14V5')],
  daten: [d('M10 3v9M6.5 8.5 10 12l3.5-3.5'), d('M3 13v4h14v-4')],
  sprachmodell: [kreis(2.5), d('M10 2.5v3M10 14.5v3M2.5 10h3M14.5 10h3M4.7 4.7l2.1 2.1M13.2 13.2l2.1 2.1M4.7 15.3l2.1-2.1M13.2 6.8l2.1-2.1')],
  schnittstellen: [d('M7 3v4M13 3v4'), d('M5 7h10v3a5 5 0 0 1-10 0Z'), d('M10 15v3')],
  n8n: [['circle', { cx: 4, cy: 10, r: 2 }], ['circle', { cx: 10, cy: 10, r: 2 }], ['circle', { cx: 16, cy: 5.5, r: 2 }], ['circle', { cx: 16, cy: 14.5, r: 2 }], d('M6 10h2M12 9.2l2.3-2.4M12 10.8l2.3 2.4')],
  glossar: [d('M4 3h10a2 2 0 0 1 2 2v12H6a2 2 0 0 1-2-2Z'), d('M7.5 7h5M7.5 10h5')],
  einstellungen: [d('M3 6h8M15 6h2M3 14h2M9 14h8'), ['circle', { cx: 13, cy: 6, r: 2 }], ['circle', { cx: 7, cy: 14, r: 2 }]],
  suche: [['circle', { cx: 8.5, cy: 8.5, r: 5 }], d('M12.5 12.5 17 17')],
  vollbild: [d('M3 7.5V3h4.5M12.5 3H17v4.5M17 12.5V17h-4.5M7.5 17H3v-4.5')],
  karte: [['rect', { x: 2.5, y: 3.5, width: 15, height: 13, rx: 1.5 }], ['rect', { x: 10, y: 9.5, width: 5.5, height: 5 }]],
  pfad: [['circle', { cx: 4, cy: 15, r: 2 }], ['circle', { cx: 16, cy: 5, r: 2 }], d('M6 15h4V5h4')],
  pruefung: [d('M10 2.5 16.5 5v5c0 4-2.8 6.5-6.5 7.5C6.3 16.5 3.5 14 3.5 10V5Z'), d('M7 10l2.2 2.2L13.5 8')],
  einpassen: [d('M3 7V3h4M17 7V3h-4M3 13v4h4M17 13v4h-4'), ['rect', { x: 7, y: 7, width: 6, height: 6 }]],
};

/** BPMN-Elementtyp (aus dem Modell oder dem Prozess-JSON) → Symbolname. */
export function symbolFuerTyp(typ: string): string {
  if (typ in FORMEN) return typ;
  if (/StartEvent/.test(typ)) return 'start';
  if (/EndEvent/.test(typ)) return 'ende';
  if (/Event/.test(typ)) return 'zwischenereignis';
  if (/ParallelGateway/.test(typ)) return 'parallel';
  if (/Gateway/.test(typ)) return 'entscheidung';
  if (/Participant|Lane/.test(typ)) return 'pool';
  if (/MessageFlow/.test(typ)) return 'nachricht';
  if (/Flow|Association/.test(typ)) return 'fluss';
  return 'aufgabe';
}

const NS = 'http://www.w3.org/2000/svg';
export function symbol(name: string): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  const setze = (el: Element, a: Record<string, string | number>) => { for (const [k, v] of Object.entries(a)) el.setAttribute(k, String(v)); };
  setze(svg, { viewBox: '0 0 20 20', width: 18, height: 18, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'symbol-bild' });
  for (const [tag, attribute] of FORMEN[name] ?? FORMEN.aufgabe) { const el = document.createElementNS(NS, tag); setze(el, attribute); svg.append(el); }
  return svg;
}
/** Fuellt alle Platzhalter <span data-symbol="name"> des Seitengeruests. */
export function setzeSymbole(wurzel: ParentNode = document): void {
  wurzel.querySelectorAll<HTMLElement>('[data-symbol]').forEach((el) => el.replaceChildren(symbol(el.dataset.symbol!)));
}
