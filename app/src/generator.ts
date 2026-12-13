// Erzeugt aus einem geprueften Prozess eine BPMN-2.0-Datei mit Diagrammdaten.
// Rein rechnerisch und deterministisch: gleiche Eingabe ergibt zeichengleich dieselbe Ausgabe.
import type { Prozess, Schritt } from './prozess';

const SPALTE = 190, ZEILE = 120, BAND = 30, RAND = 30, POOL_ABSTAND = 60, POOL_LEER = 70;
const GROESSE: Record<Schritt['typ'], [number, number]> = {
  aufgabe: [120, 80], start: [36, 36], ende: [36, 36], zwischenereignis: [36, 36], entscheidung: [50, 50], parallel: [50, 50],
};
interface Punkt { x: number; y: number }
interface Feld { x: number; y: number; b: number; h: number }
interface Knoten extends Feld { s: Schritt; spalte: number; zeile: number; cx: number; cy: number }

const esc = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Spalte je Schritt: laengster Weg von links; Nachrichten halten Sender und Empfaenger mindestens in derselben Spalte. */
function spalten(p: Prozess): { spalte: Map<string, number>; rueck: Set<string> } {
  const ids = p.schritte.map((s) => s.id);
  const kanten: { von: string; zu: string; gewicht: number; schluessel: string }[] = [];
  for (const s of p.schritte) s.weiter.forEach((k, i) => kanten.push({ von: s.id, zu: k.zu, gewicht: 1, schluessel: `${s.id}>${i}` }));
  const istSchritt = new Set(ids);
  p.nachrichten.forEach((n, i) => { if (istSchritt.has(n.von) && istSchritt.has(n.nach)) kanten.push({ von: n.von, zu: n.nach, gewicht: 0, schluessel: `n${i}` }); });
  const aus = new Map<string, typeof kanten>(ids.map((id) => [id, []]));
  for (const k of kanten) aus.get(k.von)!.push(k);

  // Rueckwaertskanten (Schleifen) per Tiefensuche finden und fuer die Spaltenberechnung ausnehmen
  const rueck = new Set<string>();
  const zustand = new Map<string, number>();
  for (const start of ids) {
    if (zustand.get(start)) continue;
    const stapel: [string, number][] = [[start, 0]];
    zustand.set(start, 1);
    while (stapel.length) {
      const oben = stapel[stapel.length - 1];
      const k = aus.get(oben[0])![oben[1]++];
      if (!k) { zustand.set(oben[0], 2); stapel.pop(); continue; }
      const z = zustand.get(k.zu) ?? 0;
      if (z === 1) rueck.add(k.schluessel);
      else if (z === 0) { zustand.set(k.zu, 1); stapel.push([k.zu, 0]); }
    }
  }
  const vorwaerts = kanten.filter((k) => !rueck.has(k.schluessel));
  const offen = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const k of vorwaerts) offen.set(k.zu, offen.get(k.zu)! + 1);
  const spalte = new Map<string, number>(ids.map((id) => [id, 0]));
  const bereit = ids.filter((id) => offen.get(id) === 0);
  while (bereit.length) {
    const id = bereit.shift()!;
    for (const k of aus.get(id)!) {
      if (rueck.has(k.schluessel)) continue;
      spalte.set(k.zu, Math.max(spalte.get(k.zu)!, spalte.get(id)! + k.gewicht));
      offen.set(k.zu, offen.get(k.zu)! - 1);
      if (offen.get(k.zu) === 0) bereit.push(k.zu);
    }
  }
  return { spalte, rueck };
}

export function erzeuge(p: Prozess): string {
  const { spalte, rueck } = spalten(p);
  const maxSpalte = Math.max(0, ...spalte.values());
  const breite = BAND * 2 + RAND * 2 + (maxSpalte + 1) * SPALTE;

  // Zeilen je Lane: ein Schritt bleibt moeglichst auf der Hoehe seines Vorgaengers
  const vorgaenger = new Map<string, string[]>();
  for (const s of p.schritte) for (const k of s.weiter) vorgaenger.set(k.zu, [...(vorgaenger.get(k.zu) ?? []), s.id]);
  const zeile = new Map<string, number>();
  const belegt = new Set<string>();
  const laneZeilen = new Map<string, number>();
  const reihenfolge = [...p.schritte].sort((a, b) => spalte.get(a.id)! - spalte.get(b.id)!);
  for (const s of reihenfolge) {
    const vor = (vorgaenger.get(s.id) ?? []).find((v) => zeile.has(v) && p.schritte.find((x) => x.id === v)!.lane === s.lane);
    let z = vor ? zeile.get(vor)! : 0;
    while (belegt.has(`${s.lane}|${spalte.get(s.id)}|${z}`)) z++;
    belegt.add(`${s.lane}|${spalte.get(s.id)}|${z}`);
    zeile.set(s.id, z);
    laneZeilen.set(s.lane, Math.max(laneZeilen.get(s.lane) ?? 1, z + 1));
  }

  // Flaechen fuer Pools, Lanes, Schritte
  const poolFeld = new Map<string, Feld>();
  const laneFeld = new Map<string, Feld>();
  const knoten = new Map<string, Knoten>();
  let y = 0;
  for (const pool of p.pools) {
    const eigene = p.schritte.filter((s) => s.pool === pool.id);
    const oben = y;
    if (!eigene.length) { poolFeld.set(pool.id, { x: 0, y: oben, b: breite, h: POOL_LEER }); y += POOL_LEER + POOL_ABSTAND; continue; }
    for (const lane of pool.lanes) {
      const h = (laneZeilen.get(lane.id) ?? 1) * ZEILE;
      laneFeld.set(lane.id, { x: BAND, y, b: breite - BAND, h });
      for (const s of eigene.filter((e) => e.lane === lane.id)) {
        const [b, hh] = GROESSE[s.typ];
        const cx = BAND * 2 + RAND + spalte.get(s.id)! * SPALTE + SPALTE / 2;
        const cy = y + zeile.get(s.id)! * ZEILE + ZEILE / 2;
        knoten.set(s.id, { s, spalte: spalte.get(s.id)!, zeile: zeile.get(s.id)!, cx, cy, x: cx - b / 2, y: cy - hh / 2, b, h: hh });
      }
      y += h;
    }
    poolFeld.set(pool.id, { x: 0, y: oben, b: breite, h: y - oben });
    y += POOL_ABSTAND;
  }
  const besetzt = new Set([...knoten.values()].map((k) => `${k.spalte}|${k.cy}`));
  const frei = (cy: number, von: number, bis: number): boolean => {
    for (let c = von + 1; c < bis; c++) if (besetzt.has(`${c}|${cy}`)) return false;
    return true;
  };

  // Kennungen. Abgeleitete Kennungen (Diagramm, Ereignisdefinition) tragen einen Punkt: der ist in Schritt-IDs nicht erlaubt,
  // ein Schritt "x_di" oder "x_nachricht" kann also nie mit ihnen zusammenfallen.
  const sid = (id: string) => `S_${id}`;
  const ein = new Map<string, string[]>(); const aus = new Map<string, string[]>();
  const fluesse: { id: string; von: Knoten; zu: Knoten; name: string; rueck: boolean }[] = [];
  for (const s of p.schritte) s.weiter.forEach((k, i) => {
    const id = `F_${s.id}_${i + 1}`;
    fluesse.push({ id, von: knoten.get(s.id)!, zu: knoten.get(k.zu)!, name: k.bedingung, rueck: rueck.has(`${s.id}>${i}`) });
    aus.set(s.id, [...(aus.get(s.id) ?? []), id]); ein.set(k.zu, [...(ein.get(k.zu) ?? []), id]);
  });
  const sendet = new Set(p.nachrichten.map((n) => n.von)); const empfaengt = new Set(p.nachrichten.map((n) => n.nach));

  // ---------- Modell ----------
  const z: string[] = [];
  z.push('<?xml version="1.0" encoding="UTF-8"?>');
  z.push('<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitions_1" targetNamespace="http://bpmn.io/schema/bpmn" exporter="BPMN-Werkbank" exporterVersion="prozess-json/1">');
  z.push(`  <bpmn:collaboration id="Kollaboration_1" name="${esc(p.name)}">`);
  if (p.zusammenfassung) z.push(`    <bpmn:documentation>${esc(p.zusammenfassung)}</bpmn:documentation>`);
  for (const pool of p.pools) {
    const leer = !p.schritte.some((s) => s.pool === pool.id);
    z.push(`    <bpmn:participant id="P_${pool.id}" name="${esc(pool.name)}"${leer ? '' : ` processRef="Prozess_${pool.id}"`} />`);
  }
  const ende = (id: string) => (knoten.has(id) ? sid(id) : `P_${id}`);
  p.nachrichten.forEach((n, i) => z.push(`    <bpmn:messageFlow id="N_${i + 1}"${n.name ? ` name="${esc(n.name)}"` : ''} sourceRef="${ende(n.von)}" targetRef="${ende(n.nach)}" />`));
  z.push('  </bpmn:collaboration>');

  for (const pool of p.pools) {
    const eigene = p.schritte.filter((s) => s.pool === pool.id);
    if (!eigene.length) continue;
    z.push(`  <bpmn:process id="Prozess_${pool.id}" name="${esc(pool.name)}" isExecutable="false">`);
    if (!pool.lanes[0].implizit) {
      z.push(`    <bpmn:laneSet id="Lanes_${pool.id}">`);
      for (const lane of pool.lanes) {
        z.push(`      <bpmn:lane id="L_${lane.id}" name="${esc(lane.name)}">`);
        for (const s of eigene.filter((e) => e.lane === lane.id)) z.push(`        <bpmn:flowNodeRef>${sid(s.id)}</bpmn:flowNodeRef>`);
        z.push('      </bpmn:lane>');
      }
      z.push('    </bpmn:laneSet>');
    }
    for (const s of eigene) {
      const nachricht = (s.typ === 'start' && empfaengt.has(s.id)) || (s.typ === 'ende' && sendet.has(s.id))
        || (s.typ === 'zwischenereignis' && (empfaengt.has(s.id) || sendet.has(s.id)));
      const tag = s.typ === 'aufgabe' ? 'task' : s.typ === 'start' ? 'startEvent' : s.typ === 'ende' ? 'endEvent'
        : s.typ === 'entscheidung' ? 'exclusiveGateway' : s.typ === 'parallel' ? 'parallelGateway'
        : empfaengt.has(s.id) ? 'intermediateCatchEvent' : 'intermediateThrowEvent';
      const doku = [s.beschreibung, ...Object.entries(s.merkmale).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join('\n');
      z.push(`    <bpmn:${tag} id="${sid(s.id)}"${s.name ? ` name="${esc(s.name)}"` : ''}>`);
      if (doku) z.push(`      <bpmn:documentation>${esc(doku)}</bpmn:documentation>`);
      for (const f of ein.get(s.id) ?? []) z.push(`      <bpmn:incoming>${f}</bpmn:incoming>`);
      for (const f of aus.get(s.id) ?? []) z.push(`      <bpmn:outgoing>${f}</bpmn:outgoing>`);
      if (nachricht) z.push(`      <bpmn:messageEventDefinition id="${sid(s.id)}.nachricht" />`);
      z.push(`    </bpmn:${tag}>`);
    }
    for (const f of fluesse.filter((x) => x.von.s.pool === pool.id)) {
      z.push(`    <bpmn:sequenceFlow id="${f.id}"${f.name ? ` name="${esc(f.name)}"` : ''} sourceRef="${sid(f.von.s.id)}" targetRef="${sid(f.zu.s.id)}" />`);
    }
    z.push('  </bpmn:process>');
  }

  // ---------- Diagramm ----------
  const grenzen = (f: Feld) => `<dc:Bounds x="${f.x}" y="${f.y}" width="${f.b}" height="${f.h}" />`;
  const kanten: string[] = [];
  const unten = new Set<string>(), oben = new Set<string>();
  /** Merkt, an welcher Seite eines Schritts eine Linie ansetzt (fuer die Lage der Beschriftung). */
  const merkeSeite = (k: Knoten | undefined, q: Punkt) => {
    if (!k || q.x < k.x || q.x > k.x + k.b) return;
    if (q.y === k.y + k.h) unten.add(k.s.id); else if (q.y === k.y) oben.add(k.s.id);
  };
  const kante = (id: string, punkte: Punkt[], a?: Knoten, b?: Knoten) => {
    // aufeinanderfolgende gleiche Punkte entfernen
    const sauber = punkte.filter((q, i) => i === 0 || q.x !== punkte[i - 1].x || q.y !== punkte[i - 1].y);
    merkeSeite(a, sauber[0]); merkeSeite(b, sauber[sauber.length - 1]);
    kanten.push(`      <bpmndi:BPMNEdge id="${id}.di" bpmnElement="${id}">`);
    for (const q of sauber) kanten.push(`        <di:waypoint x="${q.x}" y="${q.y}" />`);
    kanten.push('      </bpmndi:BPMNEdge>');
  };
  z.push('  <bpmndi:BPMNDiagram id="Diagramm_1">');
  z.push('    <bpmndi:BPMNPlane id="Ebene_1" bpmnElement="Kollaboration_1">');
  for (const pool of p.pools) {
    z.push(`      <bpmndi:BPMNShape id="P_${pool.id}.di" bpmnElement="P_${pool.id}" isHorizontal="true">${grenzen(poolFeld.get(pool.id)!)}</bpmndi:BPMNShape>`);
    for (const lane of pool.lanes) {
      if (!lane.implizit && laneFeld.has(lane.id)) z.push(`      <bpmndi:BPMNShape id="L_${lane.id}.di" bpmnElement="L_${lane.id}" isHorizontal="true">${grenzen(laneFeld.get(lane.id)!)}</bpmndi:BPMNShape>`);
    }
  }
  const istGateway = (k: Knoten) => k.s.typ === 'entscheidung' || k.s.typ === 'parallel';
  for (const f of fluesse) {
    const a = f.von, b = f.zu;
    const rechts = { x: a.x + a.b, y: a.cy }, links = { x: b.x, y: b.cy };
    if (f.rueck || b.spalte <= a.spalte) {
      // Schleife: oben um die Zeile herum zurueck
      const yk = Math.min(a.cy, b.cy) - ZEILE / 2 + 10;
      kante(f.id, [{ x: a.cx, y: a.y }, { x: a.cx, y: yk }, { x: b.cx, y: yk }, { x: b.cx, y: b.y }], a, b);
    } else if (a.cy === b.cy && !frei(a.cy, a.spalte, b.spalte)) {
      // Gleiche Zeile, aber Schritte dazwischen: oben herum statt mitten durch
      const yk = a.cy - ZEILE / 2 + 10;
      kante(f.id, [{ x: a.cx, y: a.y }, { x: a.cx, y: yk }, { x: b.cx, y: yk }, { x: b.cx, y: b.y }], a, b);
    } else if (a.cy === b.cy) {
      kante(f.id, [rechts, links], a, b);
    } else if (istGateway(a)) {
      // Verzweigung: senkrecht aus dem Gateway, dann waagerecht zum Ziel
      kante(f.id, [{ x: a.cx, y: b.cy > a.cy ? a.y + a.h : a.y }, { x: a.cx, y: b.cy }, links], a, b);
    } else if (istGateway(b) && frei(a.cy, a.spalte, b.spalte + 1)) {
      // Zusammenfuehrung: waagerecht bis ueber/unter das Gateway, dann senkrecht hinein
      kante(f.id, [rechts, { x: b.cx, y: a.cy }, { x: b.cx, y: a.cy > b.cy ? b.y + b.h : b.y }], a, b);
    } else {
      const mx = frei(a.cy, a.spalte, b.spalte) ? links.x - 25 : rechts.x + 25;
      kante(f.id, [rechts, { x: mx, y: a.cy }, { x: mx, y: b.cy }, links], a, b);
    }
  }

  p.nachrichten.forEach((n, i) => {
    const a = knoten.get(n.von), b = knoten.get(n.nach);
    const pa = poolFeld.get(a ? a.s.pool : n.von)!, pb = poolFeld.get(b ? b.s.pool : n.nach)!;
    const runter = pb.y > pa.y;
    // Sendet und empfaengt ein Schritt zugleich, liegen die Linien nebeneinander statt uebereinander
    const versatz = (k: Knoten | undefined, sendend: boolean) =>
      k && k.s.typ === 'aufgabe' && sendet.has(k.s.id) && empfaengt.has(k.s.id) ? (sendend ? -20 : 20) : 0;
    // Zwei zugeklappte Beteiligte: die Linie verbindet die Mitten der beiden Pools
    const xa = a ? a.cx + versatz(a, true) : b ? b.cx + versatz(b, false) : Math.round(Math.max(pa.x, pb.x) + Math.min(pa.b, pb.b) / 2);
    const xb = b ? b.cx + versatz(b, false) : xa;
    const ya = a ? (runter ? a.y + a.h : a.y) : (runter ? pa.y + pa.h : pa.y);
    const yb = b ? (runter ? b.y : b.y + b.h) : (runter ? pb.y : pb.y + pb.h);
    const yk = runter ? pa.y + pa.h + POOL_ABSTAND / 2 : pa.y - POOL_ABSTAND / 2;
    kante(`N_${i + 1}`, xa === xb ? [{ x: xa, y: ya }, { x: xb, y: yb }] : [{ x: xa, y: ya }, { x: xa, y: yk }, { x: xb, y: yk }, { x: xb, y: yb }], a, b);
  });
  for (const k of knoten.values()) {
    const marke = k.s.typ === 'entscheidung' ? ' isMarkerVisible="true"' : '';
    // Ereignisse und Gateways tragen ihren Namen ausserhalb: unten, ausser dort setzt eine Linie an und oben ist frei
    const drueber = unten.has(k.s.id) && !oben.has(k.s.id);
    const etikett = k.s.typ !== 'aufgabe' && k.s.name
      ? `<bpmndi:BPMNLabel>${grenzen({ x: k.cx - 55, y: drueber ? k.y - 34 : k.y + k.h + 6, b: 110, h: 28 })}</bpmndi:BPMNLabel>` : '';
    z.push(`      <bpmndi:BPMNShape id="${sid(k.s.id)}.di" bpmnElement="${sid(k.s.id)}"${marke}>${grenzen(k)}${etikett}</bpmndi:BPMNShape>`);
  }
  z.push(...kanten);
  z.push('    </bpmndi:BPMNPlane>');
  z.push('  </bpmndi:BPMNDiagram>');
  z.push('</bpmn:definitions>');
  return z.join('\n') + '\n';
}
