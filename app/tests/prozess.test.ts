// Pruefung und Generator. Die Faelle in tests/faelle/ sind unveraenderte Ergebnisse von Sprachmodellen,
// die nur den Agenten-Prompt und prompts/ausgabeformat.md kannten.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { BpmnModdle } from 'bpmn-moddle';
import { describe, expect, test } from 'vitest';
import { erzeuge } from '../src/generator';
import { leseText, pruefe, type Prozess } from '../src/prozess';

const lies = (pfad: string): unknown => {
  const r = leseText(readFileSync(pfad, 'utf8'));
  if (!('roh' in r)) throw new Error(`${pfad}: ${r.code}`);
  return r.roh;
};
const beispiel = (): any => structuredClone(lies('prompts/ausgabeformat.md'));
const codes = (roh: unknown, art?: string) => pruefe(roh).befunde.filter((b) => !art || b.art === art).map((b) => b.code);
const faelle = readdirSync('tests/faelle').filter((f) => f.endsWith('.md') && !f.endsWith('_analyse.md')).map((f) => `tests/faelle/${f}`);

describe('Einlesen', () => {
  test('reines JSON', () => expect(leseText('{"format":"prozess-json/1","schritte":[]}')).toHaveProperty('roh'));
  test('Markdown: der letzte Prozess-Block gewinnt', () => {
    const md = 'Text\n```json\n{"schritte":[],"name":"alt"}\n```\nmehr\n```json\n{"schritte":[],"name":"neu"}\n```\n';
    expect((leseText(md) as any).roh.name).toBe('neu');
  });
  test('Windows-Zeilenenden und BOM', () => expect(leseText('﻿# T\r\n```json\r\n{"schritte":[]}\r\n```\r\n')).toHaveProperty('roh'));
  test('kein JSON', () => expect(leseText('Schritt 1: Antrag pruefen')).toMatchObject({ code: 'kein_json' }));
  test('kaputtes JSON', () => expect(leseText('```json\n{"schritte":[\n```')).toMatchObject({ code: 'json_kaputt' }));
  test('JSON ohne Prozess', () => expect(leseText('{"theme":"hell"}')).toMatchObject({ code: 'kein_prozess' }));
});

describe('Pruefung', () => {
  test('Beispiel aus dem Ausgabeformat ist ohne jeden Befund', () => expect(codes(beispiel())).toEqual([]));
  test.each(faelle)('Durchspiel-Ergebnis %s hat keinen Fehler', (f) => expect(codes(lies(f), 'fehler')).toEqual([]));

  const fehlerfaelle: [string, (p: any) => void][] = [
    ['format', (p) => { p.format = 'prozess-json/9'; }],
    ['name_fehlt', (p) => { p.name = ' '; }],
    ['keine_pools', (p) => { p.pools = []; }],
    ['id_ungueltig', (p) => { p.schritte[1].id = 'k antrag'; }],
    ['id_doppelt', (p) => { p.schritte[1].id = 'k_start'; }],
    ['typ_unbekannt', (p) => { p.schritte[1].typ = 'wolke'; }],
    // Geerbte Eigenschaften der Typtabelle sind keine Schritttypen (Codex-Befund)
    ['typ_unbekannt', (p) => { p.schritte[1].typ = 'constructor'; }],
    ['typ_unbekannt', (p) => { p.schritte[1].typ = '__proto__'; }],
    ['typ_unbekannt', (p) => { p.schritte[1].typ = 'toString'; }],
    ['lane_unbekannt', (p) => { p.schritte[1].lane = 'gibtsnicht'; }],
    ['ziel_unbekannt', (p) => { p.schritte[0].weiter = ['nirgends']; }],
    ['ziel_anderer_pool', (p) => { p.schritte[1].weiter = ['o_pruefen']; }],
    ['ziel_selbst', (p) => { p.schritte[1].weiter = ['k_antrag', 'k_ende']; }],
    ['start_mit_vorgaenger', (p) => { p.schritte[1].weiter = ['k_ende', 'k_start']; }],
    ['ohne_folge', (p) => { delete p.schritte[1].weiter; }],
    ['ende_mit_folge', (p) => { p.schritte[2].weiter = ['k_antrag']; }],
    ['ohne_vorgaenger', (p) => { p.schritte[0].weiter = ['k_ende']; }],
    ['pool_ohne_start', (p) => { p.schritte[3].typ = 'aufgabe'; }],
    ['pool_ohne_ende', (p) => { p.schritte = p.schritte.filter((s: any) => s.id !== 'k_ende'); p.schritte[1].weiter = ['k_start']; }],
    ['nachricht_unbekannt', (p) => { p.nachrichten[0].nach = 'nirgends'; }],
    ['nachricht_gleicher_pool', (p) => { p.nachrichten[0].nach = 'k_ende'; }],
  ];
  test.each(fehlerfaelle)('Fehler %s wird gemeldet und verhindert das Modell', (code, veraendere) => {
    const p = beispiel(); veraendere(p);
    const e = pruefe(p);
    expect(e.befunde.filter((b) => b.art === 'fehler').map((b) => b.code)).toContain(code);
    expect(e.prozess).toBeNull();
  });

  const hinweisfaelle: [string, (p: any) => void][] = [
    ['format', (p) => { delete p.format; }],
    ['beschreibung_fehlt', (p) => { p.schritte[1].beschreibung = ''; }],
    ['bedingung_fehlt', (p) => { p.schritte[5].weiter[0] = 'o_ausstellen'; }],
    ['schritt_ohne_name', (p) => { p.schritte[0].name = ''; }],
    ['lane_leer', (p) => { p.pools[0].lanes.push({ id: 'leer', name: 'Leer' }); }],
  ];
  test.each(hinweisfaelle)('Hinweis %s wird gemeldet, das Modell entsteht trotzdem', (code, veraendere) => {
    const p = beispiel(); veraendere(p);
    const e = pruefe(p);
    expect(e.befunde.filter((b) => b.art === 'hinweis').map((b) => b.code)).toContain(code);
    expect(e.prozess).not.toBeNull();
  });

  test('tolerante Schreibweisen: Typ gross, weiter als Text, Pool ohne Lanes', () => {
    const p = beispiel();
    p.schritte[1].typ = 'Task'; p.schritte[0].weiter = 'k_antrag';
    delete p.pools[0].lanes; for (const s of p.schritte.slice(0, 3)) s.lane = 'kunde';
    const e = pruefe(p);
    expect(e.befunde).toEqual([]);
    expect(e.prozess!.schritte[1].typ).toBe('aufgabe');
  });
  test('Pool ohne Schritte darf Nachrichten senden und empfangen', () => {
    const p = beispiel();
    p.pools.push({ id: 'bank', name: 'Bank' });
    p.nachrichten.push({ von: 'o_ausstellen', nach: 'bank', name: 'Gebührenanforderung' });
    expect(codes(p)).toEqual([]);
  });
});

const alle: [string, () => Prozess][] = [
  ['Beispiel', () => pruefe(beispiel()).prozess!],
  ...faelle.map((f): [string, () => Prozess] => [f, () => pruefe(lies(f)).prozess!]),
  ['Schleife und zugeklappter Pool', () => {
    const p = beispiel();
    p.schritte.find((s: any) => s.id === 'o_ablehnen').weiter = ['o_pruefen']; // Rueckfrage: zurueck zur Pruefung
    p.schritte = p.schritte.filter((s: any) => s.id !== 'o_ende_nein');
    p.pools.push({ id: 'bank', name: 'Bank' });
    p.nachrichten.push({ von: 'o_ausstellen', nach: 'bank', name: 'Gebühr' }, { von: 'bank', nach: 'o_ausstellen', name: 'Zahlung' });
    return pruefe(p).prozess!;
  }],
];

describe('Generator', () => {
  test.each(alle)('%s: gueltiges BPMN, vollstaendiges und ueberlappungsfreies Diagramm', async (_name, hole) => {
    const p = hole();
    expect(p).not.toBeNull();
    const xml = erzeuge(p);
    expect(erzeuge(hole())).toBe(xml); // deterministisch
    // Ablage fuer die Schemapruefung in scripts/check.sh (BPMN-2.0-XSD der OMG)
    mkdirSync('tests/ausgabe/erzeugt', { recursive: true });
    writeFileSync(`tests/ausgabe/erzeugt/${_name.replace(/[^A-Za-z0-9]+/g, '_')}.bpmn`, xml);

    const { rootElement, warnings } = await new BpmnModdle().fromXML(xml);
    expect(warnings).toEqual([]);
    const defs = rootElement as any;
    const kollab = defs.rootElements.find((r: any) => r.$type === 'bpmn:Collaboration');
    const prozesse = defs.rootElements.filter((r: any) => r.$type === 'bpmn:Process');
    const knoten = prozesse.flatMap((pr: any) => pr.flowElements.filter((e: any) => e.$type !== 'bpmn:SequenceFlow'));
    const fluesse = prozesse.flatMap((pr: any) => pr.flowElements.filter((e: any) => e.$type === 'bpmn:SequenceFlow'));
    expect(kollab.participants).toHaveLength(p.pools.length);
    expect(knoten).toHaveLength(p.schritte.length);
    expect(fluesse).toHaveLength(p.schritte.reduce((n, s) => n + s.weiter.length, 0));
    expect(kollab.messageFlows ?? []).toHaveLength(p.nachrichten.length);
    for (const f of [...fluesse, ...(kollab.messageFlows ?? [])]) { expect(f.sourceRef).toBeTruthy(); expect(f.targetRef).toBeTruthy(); }
    for (const s of p.schritte.filter((x) => x.typ === 'aufgabe' && x.beschreibung)) {
      expect(knoten.find((k: any) => k.id === `S_${s.id}`).documentation[0].text).toContain(s.beschreibung);
    }

    const ebene = defs.diagrams[0].plane.planeElement as any[];
    const form = new Map(ebene.filter((e) => e.$type === 'bpmndi:BPMNShape').map((e) => [e.bpmnElement.id, e.bounds]));
    const kanten = ebene.filter((e) => e.$type === 'bpmndi:BPMNEdge');
    for (const k of knoten) expect(form.has(k.id), `Form fuer ${k.id}`).toBe(true);
    expect(kanten).toHaveLength(fluesse.length + p.nachrichten.length);
    for (const k of kanten) {
      expect(k.waypoint.length).toBeGreaterThanOrEqual(2);
      // nur waagerechte und senkrechte Abschnitte
      for (let i = 1; i < k.waypoint.length; i++) expect(k.waypoint[i].x === k.waypoint[i - 1].x || k.waypoint[i].y === k.waypoint[i - 1].y, `schraeg: ${k.bpmnElement.id}`).toBe(true);
    }
    // Jeder Schritt liegt vollstaendig in seiner Lane (oder seinem Pool) ...
    for (const s of p.schritte) {
      const b = form.get(`S_${s.id}`)!;
      const pool = p.pools.find((x) => x.id === s.pool)!;
      const aussen = form.get(pool.lanes[0].implizit ? `P_${pool.id}` : `L_${s.lane}`)!;
      expect(b.x >= aussen.x + 30 && b.y >= aussen.y && b.x + b.width <= aussen.x + aussen.width && b.y + b.height <= aussen.y + aussen.height, `${s.id} ausserhalb`).toBe(true);
    }
    // ... und keine zwei Schritte ueberlappen
    const flaechen = p.schritte.map((s) => [s.id, form.get(`S_${s.id}`)!] as const);
    for (const [a, fa] of flaechen) for (const [b, fb] of flaechen) {
      if (a < b) expect(fa.x + fa.width <= fb.x || fb.x + fb.width <= fa.x || fa.y + fa.height <= fb.y || fb.y + fb.height <= fa.y, `${a} ueberlappt ${b}`).toBe(true);
    }
    // Pools ueberlappen nicht
    const pools = p.pools.map((x) => form.get(`P_${x.id}`)!);
    for (let i = 1; i < pools.length; i++) expect(pools[i].y).toBeGreaterThanOrEqual(pools[i - 1].y + pools[i - 1].height);
    // Ablauf laeuft von links nach rechts, ausser bei Schleifen
    if (!_name.startsWith('Schleife')) for (const f of fluesse) expect(form.get(f.targetRef.id)!.x).toBeGreaterThan(form.get(f.sourceRef.id)!.x);
  });

  test('Sonderzeichen werden maskiert', async () => {
    const p = beispiel();
    p.name = 'A & B <Test> "x"'; p.schritte[1].beschreibung = 'Betrag < 100 & > 5';
    const xml = erzeuge(pruefe(p).prozess!);
    expect(xml).toContain('name="A &amp; B &lt;Test&gt; &quot;x&quot;"');
    expect(xml).toContain('Betrag &lt; 100 &amp; &gt; 5');
    const { rootElement, warnings } = await new BpmnModdle().fromXML(xml);
    expect(warnings).toEqual([]);
    expect((rootElement as any).rootElements[0].name).toBe('A & B <Test> "x"');
  });
});
