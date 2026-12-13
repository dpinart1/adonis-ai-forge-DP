// BPMN-Anzeige: laden, zoomen, Element waehlen, Beschreibung des Elements liefern.
import NavigatedViewer from 'bpmn-js/lib/NavigatedViewer';
import minimapModul from 'diagram-js-minimap';
import 'diagram-js-minimap/assets/diagram-js-minimap.css';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Element = any;

export interface Verweis { id: string; name: string; fluss: string; typ: string }
export interface Beschreibung {
  id: string; typ: string; name: string; pool: string; lane: string; doku: string;
  eingehend: Verweis[]; ausgehend: Verweis[]; quelle?: Verweis; ziel?: Verweis;
}
export interface Farben { flaeche: string; strich: string; text: string }

const kurzTyp = (el: Element): string => String(el?.businessObject?.$type ?? el?.type ?? '').replace(/^bpmn:/, '');
const nameVon = (el: Element): string => String(el?.businessObject?.name ?? '').trim();

export class Modell {
  private viewer: any = null;
  private xml = '';
  private gewaehlt = '';
  private laneVon = new Map<string, string>();
  private eingepasst = false;
  private passtGerade = false;
  private marken = new Map<string, string>();
  private fokus: string[] = [];
  private karteAn = false;
  private farben: Farben | null = null;

  constructor(
    private behaelter: HTMLElement,
    private beiWahl: (b: Beschreibung | null) => void,
    private beiZoom: (faktor: number) => void,
  ) {
    // Aendert sich die Groesse der Flaeche (Fenster, schmale Ansicht), muss die Anzeige neu vermessen werden.
    // War das Modell eingepasst, bleibt es eingepasst; ein selbst gewaehlter Ausschnitt bleibt unberuehrt.
    new ResizeObserver(() => {
      if (!this.geladen) return;
      if (!behaelter.clientWidth || !behaelter.clientHeight) return;
      this.viewer.get('canvas').resized();
      if (this.eingepasst) this.passend();
    }).observe(behaelter);
  }

  get geladen(): boolean { return this.xml !== ''; }

  /** Laedt BPMN-XML. Wirft bei unlesbarem Inhalt; der vorherige Stand ist dann verworfen. */
  async lade(xml: string, farben: Farben, marken = new Map<string, string>()): Promise<{ elemente: number; warnungen: number }> {
    this.viewer?.destroy();
    this.marken = marken;
    this.farben = farben;
    this.xml = '';
    this.gewaehlt = '';
    this.beiWahl(null);
    this.fokus = [];
    this.behaelter.classList.remove('fokus-aktiv');
    this.viewer = new NavigatedViewer({
      container: this.behaelter,
      additionalModules: [minimapModul],
      bpmnRenderer: { defaultFillColor: farben.flaeche, defaultStrokeColor: farben.strich, defaultLabelColor: farben.text },
    });
    const { warnings } = await this.viewer.importXML(xml);
    this.xml = xml;

    const register = this.viewer.get('elementRegistry');
    this.laneVon.clear();
    for (const el of register.filter((e: Element) => kurzTyp(e) === 'Lane')) {
      for (const knoten of el.businessObject.flowNodeRef ?? []) this.laneVon.set(knoten.id, nameVon(el));
    }

    for (const [id, klasse] of marken) if (register.get(id)) this.viewer.get('canvas').addMarker(id, klasse);

    const bus = this.viewer.get('eventBus');
    bus.on('element.click', (ev: { element: Element }) => this.waehle(ev.element.id));
    bus.on('canvas.viewbox.changed', () => {
      if (!this.passtGerade) this.eingepasst = false;
      this.beiZoom(this.viewer.get('canvas').zoom());
    });
    this.passend();
    if (this.karteAn) this.viewer.get('minimap').open();
    return { elemente: register.getAll().length, warnungen: warnings.length };
  }

  /** Zeichnet das geladene Modell mit anderen Farben neu (Theme-Wechsel); Ausschnitt und Auswahl bleiben. */
  async faerbeNeu(farben: Farben): Promise<void> {
    if (!this.geladen) return;
    const ausschnitt = this.viewer.get('canvas').viewbox();
    const wahl = this.gewaehlt;
    await this.lade(this.xml, farben, this.marken);
    this.viewer.get('canvas').viewbox(ausschnitt);
    if (wahl) this.waehle(wahl);
  }

  waehle(id: string): void {
    const leinwand = this.viewer.get('canvas');
    const register = this.viewer.get('elementRegistry');
    if (this.gewaehlt && register.get(this.gewaehlt)) leinwand.removeMarker(this.gewaehlt, 'gewaehlt');
    const el = register.get(id);
    // Klick auf die leere Flaeche (Wurzel) oder ein Etikett ohne eigenes Element hebt die Auswahl auf.
    const ziel = el?.labelTarget ?? el;
    if (!ziel || ziel === leinwand.getRootElement()) { this.gewaehlt = ''; this.beiWahl(null); return; }
    this.gewaehlt = ziel.id;
    leinwand.addMarker(ziel.id, 'gewaehlt');
    this.beiWahl(this.beschreibe(ziel));
  }

  private beschreibe(el: Element): Beschreibung {
    const bo = el.businessObject;
    let pool = '';
    for (let p = el; p; p = p.parent) if (kurzTyp(p) === 'Participant') { pool = nameVon(p); break; }
    const verweis = (fluss: Element, anderes: Element): Verweis =>
      ({ id: anderes?.id ?? '', name: nameVon(anderes) || kurzTyp(anderes), fluss: nameVon(fluss), typ: kurzTyp(fluss) });
    const istFluss = Array.isArray(el.waypoints);
    return {
      id: el.id, typ: kurzTyp(el), name: nameVon(el), pool,
      lane: kurzTyp(el) === 'Lane' ? '' : this.laneVon.get(el.id) ?? '',
      doku: (bo.documentation ?? []).map((d: { text?: string }) => (d.text ?? '').trim()).filter(Boolean).join('\n\n'),
      eingehend: istFluss ? [] : (el.incoming ?? []).map((f: Element) => verweis(f, f.source)),
      ausgehend: istFluss ? [] : (el.outgoing ?? []).map((f: Element) => verweis(f, f.target)),
      quelle: istFluss ? verweis(el, el.source) : undefined,
      ziel: istFluss ? verweis(el, el.target) : undefined,
    };
  }

  /** Das Diagramm als SVG-Text, unabhaengig von der Anzeige (fuer den Report). Marken bleiben als Klassen erhalten. */
  static async bild(xml: string, farben: Farben, marken: Map<string, string>): Promise<string> {
    const platz = document.createElement('div');
    platz.style.cssText = 'position:absolute;left:-10000px;top:0;width:1200px;height:800px';
    document.body.append(platz);
    const viewer: any = new NavigatedViewer({
      container: platz,
      bpmnRenderer: { defaultFillColor: farben.flaeche, defaultStrokeColor: farben.strich, defaultLabelColor: farben.text },
    });
    try {
      await viewer.importXML(xml);
      for (const [id, klasse] of marken) if (viewer.get('elementRegistry').get(id)) viewer.get('canvas').addMarker(id, klasse);
      const { svg } = await viewer.saveSVG();
      return String(svg).replace(/^<\?xml[^>]*\?>\s*/, '').replace(/<!DOCTYPE[^>]*>\s*/, '').replace(/<!--[\s\S]*?-->\s*/g, '');
    } finally { viewer.destroy(); platz.remove(); }
  }

  /** Das geladene Diagramm als SVG-Text (Bildexport), ohne Marken. Wird abseits der Anzeige gezeichnet,
   *  weil ein verdecktes Diagramm (andere Seite der App) keine Abmessungen hat und sonst ein leeres Bild entstuende. */
  async svg(): Promise<string> {
    return this.geladen && this.farben ? Modell.bild(this.xml, this.farben, new Map()) : '';
  }

  /** Elemente, deren Name den Suchtext enthaelt, in Leserichtung von links nach rechts. */
  suche(text: string): { id: string; name: string }[] {
    const gesucht = text.trim().toLowerCase();
    if (!this.geladen || !gesucht) return [];
    return this.viewer.get('elementRegistry')
      .filter((el: Element) => !el.labelTarget && !Array.isArray(el.waypoints) && nameVon(el).toLowerCase().includes(gesucht))
      .sort((a: Element, b: Element) => a.x - b.x || a.y - b.y)
      .map((el: Element) => ({ id: el.id, name: nameVon(el) }));
  }

  /** Alles, was im Ablauf vor einem Element liegt oder von ihm aus erreichbar ist, samt der Verbindungen dazwischen. */
  pfad(id: string): string[] {
    const start = this.viewer?.get('elementRegistry').get(id);
    if (!start || Array.isArray(start.waypoints)) return [];
    const gefunden = new Set<string>([id]);
    const laufe = (richtung: 'incoming' | 'outgoing', ende: 'source' | 'target') => {
      const offen: Element[] = [start];
      const besucht = new Set<string>([id]);
      while (offen.length) {
        for (const fluss of offen.pop()![richtung] ?? []) {
          if (kurzTyp(fluss) !== 'SequenceFlow') continue;
          gefunden.add(fluss.id);
          const n = fluss[ende];
          if (n && !besucht.has(n.id)) { besucht.add(n.id); gefunden.add(n.id); offen.push(n); }
        }
      }
    };
    laufe('incoming', 'source'); laufe('outgoing', 'target');
    return [...gefunden];
  }

  /** Hebt eine Menge von Elementen hervor und blendet den Rest ab. Eine leere Menge hebt das wieder auf. */
  hebe(ids: Iterable<string>): void {
    if (!this.geladen) return;
    const leinwand = this.viewer.get('canvas'), register = this.viewer.get('elementRegistry');
    for (const id of this.fokus) if (register.get(id)) leinwand.removeMarker(id, 'fokus');
    const gewollt = [...ids].flatMap((id) => [id, `${id}_label`]).filter((id) => register.get(id));
    // Pools und Lanes bleiben als Rahmen immer sichtbar
    this.fokus = gewollt.length ? [...gewollt, ...register.filter((el: Element) => ['Participant', 'Lane'].includes(kurzTyp(el))).map((el: Element) => el.id)] : [];
    for (const id of this.fokus) leinwand.addMarker(id, 'fokus');
    this.behaelter.classList.toggle('fokus-aktiv', this.fokus.length > 0);
  }

  /** Uebersichtskarte ein- oder ausschalten; liefert den neuen Zustand. */
  karte(an = !this.karteAn): boolean {
    this.karteAn = an;
    if (this.geladen) this.viewer.get('minimap').toggle(an);
    return an;
  }

  /** Massstab 1:1, Bildmitte bleibt. */
  eins(): void {
    if (!this.geladen) return;
    this.viewer.get('canvas').zoom(1, 'auto');
  }

  zoome(schritt: number): void {
    if (!this.geladen) return;
    this.viewer.get('zoomScroll').stepZoom(schritt);
  }
  passend(): void {
    if (!this.geladen) return;
    // Auf einer verdeckten Seite hat die Flaeche keine Groesse. Dann wird eingepasst, sobald sie wieder sichtbar ist.
    this.eingepasst = true;
    if (!this.behaelter.clientWidth || !this.behaelter.clientHeight) return;
    this.passtGerade = true;
    try { this.viewer.get('canvas').zoom('fit-viewport', 'auto'); } finally { this.passtGerade = false; }
    this.eingepasst = true;
  }
  /** Bringt ein Element in die Bildmitte, ohne den Zoom zu aendern. */
  zeige(id: string): void {
    const el = this.viewer.get('elementRegistry').get(id);
    if (!el) return;
    this.viewer.get('canvas').scrollToElement(el, { top: 80, bottom: 80, left: 80, right: 80 });
    this.waehle(id);
  }
}
