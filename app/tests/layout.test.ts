// Kantenfuehrung: eine Linie darf nicht durch einen fremden Schritt derselben Zeile laufen.
import { describe, expect, it } from 'vitest';
import { erzeuge } from '../src/generator';
import { pruefe } from '../src/prozess';

describe('Layout', () => {
  it('fuehrt den direkten Weg von der Entscheidung zum Ende nicht durch die Aufgabe dazwischen', () => {
    const e = pruefe({ format: 'prozess-json/1', name: 'P', zusammenfassung: 'z', pools: [{ id: 'o', name: 'O', lanes: [{ id: 'l', name: 'L' }] }], schritte: [
      { id: 's', typ: 'start', name: 'Start da', lane: 'l', weiter: ['g'] },
      { id: 'g', typ: 'entscheidung', name: 'Noetig?', lane: 'l', weiter: [{ zu: 't', bedingung: 'ja' }, { zu: 'e', bedingung: 'nein' }] },
      { id: 't', typ: 'aufgabe', name: 'Etwas tun', lane: 'l', beschreibung: 'b', weiter: ['e'] },
      { id: 'e', typ: 'ende', name: 'Ende da', lane: 'l' }] });
    const xml = erzeuge(e.prozess!);
    const formen = [...xml.matchAll(/<bpmndi:BPMNShape id="S_(\w+)_di"[^>]*>\s*<dc:Bounds x="([\d.-]+)" y="([\d.-]+)" width="([\d.-]+)" height="([\d.-]+)"/g)]
      .map((m) => ({ id: m[1], x: +m[2], y: +m[3], b: +m[4], h: +m[5] }));
    expect(formen.map((f) => f.id).sort()).toEqual(['e', 'g', 's', 't']);
    const kanten = [...xml.matchAll(/<bpmndi:BPMNEdge[^>]*>([\s\S]*?)<\/bpmndi:BPMNEdge>/g)].map((m) => [...m[1].matchAll(/x="([\d.-]+)" y="([\d.-]+)"/g)].map((q) => ({ x: +q[1], y: +q[2] })));
    expect(kanten.length).toBe(4);
    const t = formen.find((f) => f.id === 't')!;
    // Ein Abschnitt schneidet das Innere der Aufgabe, wenn sein Rechteck sich mit ihr echt ueberlappt
    const schneidet = (a: { x: number; y: number }, b: { x: number; y: number }) =>
      Math.max(a.x, b.x) > t.x && Math.min(a.x, b.x) < t.x + t.b && Math.max(a.y, b.y) > t.y && Math.min(a.y, b.y) < t.y + t.h;
    for (const k of kanten) for (let i = 1; i < k.length; i++) expect(schneidet(k[i - 1], k[i])).toBe(false);
  });
});
