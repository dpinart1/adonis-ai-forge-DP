// Ruecklesen bestehender BPMN-Dateien und Bearbeiten ohne Sprachmodell.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { aendereSchritt, alsRoh, benenne, fuegeEin, kannEinfuegen, kannLoeschen, loesche, merkmaleAlsText, merkmaleAusText } from '../src/bearbeiten';
import { ausBpmn } from '../src/bpmn';
import { erzeuge } from '../src/generator';
import { leseText, pruefe, type Prozess } from '../src/prozess';

const ausDatei = (pfad: string): Prozess => pruefe((leseText(readFileSync(pfad, 'utf8')) as { roh: unknown }).roh).prozess!;
const beispiel = () => ausDatei('prompts/ausgabeformat.md');
const faelle = ['prompts/ausgabeformat.md', ...readdirSync('tests/faelle').filter((f) => f.endsWith('.md') && !f.endsWith('_analyse.md')).map((f) => `tests/faelle/${f}`)];
// Vergleichbare Gestalt ohne IDs: Namen, Typen, Lanes, Wege, Nachrichten
const gestalt = (p: Prozess) => {
  const name = new Map(p.schritte.map((s) => [s.id, `${s.typ}:${s.name}`]));
  const lane = new Map(p.pools.flatMap((pool) => pool.lanes.map((l) => [l.id, `${pool.name}/${l.name}`] as const)));
  return {
    name: p.name, zusammenfassung: p.zusammenfassung,
    pools: p.pools.map((pool) => [pool.name, pool.lanes.map((l) => l.name)]),
    schritte: p.schritte.map((s) => [name.get(s.id), lane.get(s.lane), s.beschreibung, merkmaleAlsText(s.merkmale), s.weiter.map((k) => `${name.get(k.zu)}|${k.bedingung}`).sort()]).sort(),
    nachrichten: p.nachrichten.map((n) => `${name.get(n.von)}>${name.get(n.nach)}:${n.name}`).sort(),
  };
};

describe('BPMN zuruecklesen', () => {
  test.each(faelle)('%s: erzeugen und zuruecklesen ergibt denselben Prozess', async (f) => {
    const p = ausDatei(f);
    const u = await ausBpmn(erzeuge(p), 'x');
    const e = pruefe(u.roh);
    expect(e.befunde.filter((b) => b.art === 'fehler')).toEqual([]);
    expect(u.ausgelassen).toBe(0);
    // Merkmale stehen im BPMN in der Beschreibung; fuer den Vergleich dort einrechnen
    const soll = gestalt(p);
    for (const s of soll.schritte) { s[2] = [s[2], s[3]].filter(Boolean).join('\n'); s[3] = ''; }
    expect(gestalt(e.prozess!)).toEqual(soll);
  });

  const adonis = readdirSync('../Create_BPMN').filter((f) => f.endsWith('.bpmn')).sort();
  test.each(adonis)('Bestandsmodell %s wird uebernommen und bleibt darstellbar', async (f) => {
    const u = await ausBpmn(readFileSync(`../Create_BPMN/${f}`, 'utf8'), f);
    const e = pruefe(u.roh);
    expect(e.befunde.filter((b) => b.art === 'fehler').map((b) => `${b.code} ${JSON.stringify(b.werte)}`)).toEqual([]);
    expect(e.prozess!.schritte.length).toBeGreaterThan(5);
    expect([...u.ids.values()].filter((v) => v.art === 'schritt')).toHaveLength(e.prozess!.schritte.length);
    expect(erzeuge(e.prozess!)).toContain('<bpmn:definitions');
  });

  test('ein einzelner Prozess ohne Pools, mit Teilprozess, angeheftetem Ereignis und Datenobjekt', async () => {
    const xml = `<?xml version="1.0"?><definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="d" targetNamespace="x">
      <process id="p1" name="Reise abrechnen">
        <startEvent id="a" name="Reise beendet"/><userTask id="b" name="Belege erfassen"><documentation>Belege werden erfasst.</documentation></userTask>
        <subProcess id="c" name="Abrechnung prüfen"><task id="c1"/><task id="c2"/></subProcess>
        <boundaryEvent id="g" name="Frist abgelaufen" attachedToRef="c"/><endEvent id="h" name="Abrechnung verfallen"/>
        <endEvent id="e" name="Reise abgerechnet"/><dataObjectReference id="x" name="Beleg"/>
        <sequenceFlow id="f1" sourceRef="a" targetRef="b"/><sequenceFlow id="f2" sourceRef="b" targetRef="c"/>
        <sequenceFlow id="f3" sourceRef="c" targetRef="e"/><sequenceFlow id="f4" sourceRef="g" targetRef="h"/>
      </process></definitions>`;
    const u = await ausBpmn(xml, 'datei');
    const e = pruefe(u.roh);
    expect(e.befunde.filter((b) => b.art === 'fehler')).toEqual([]);
    expect(e.prozess!.name).toBe('Reise abrechnen');
    expect(e.prozess!.pools).toHaveLength(1);
    expect(e.prozess!.schritte.map((s) => s.typ)).toEqual(['start', 'aufgabe', 'aufgabe', 'zwischenereignis', 'ende', 'ende']);
    expect(e.prozess!.schritte[1].beschreibung).toBe('Belege werden erfasst.');
    expect(u.ausgelassen).toBe(3); // zwei Schritte im Teilprozess, ein Datenobjekt
  });

  test('zaehlt Gateways, deren Bedeutung das Prozess-JSON nicht kennt', async () => {
    const mit = await ausBpmn(readFileSync('../Create_BPMN/ADONIS_KOI_Wohngeld_online_beantragen.bpmn', 'utf8'), 'x');
    expect(mit.gateways).toBe(1);
    const ohne = await ausBpmn(erzeuge(beispiel()), 'x');
    expect(ohne.gateways).toBe(0);
  });
  test('nicht lesbare Teile zaehlen als ausgelassen', async () => {
    const xml = '<?xml version="1.0"?><definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="d" targetNamespace="x"><process id="1-p"><startEvent id="a"/></process></definitions>';
    const u = await ausBpmn(xml, 'x');
    expect(u.ausgelassen).toBeGreaterThan(0);
    expect(pruefe(u.roh).prozess).toBeNull();
  });
  test('unlesbares XML wirft', async () => { await expect(ausBpmn('<definitions><process', 'x')).rejects.toThrow(); });
});

describe('Bearbeiten', () => {
  const gueltig = (p: Prozess) => { const e = pruefe(alsRoh(p)); expect(e.befunde.filter((b) => b.art === 'fehler')).toEqual([]); return e.prozess!; };

  test('alsRoh ist verlustfrei', () => { for (const f of faelle) { const p = ausDatei(f); expect(pruefe(alsRoh(p)).prozess).toEqual(p); } });
  test('Schritt aendern: Name, Beschreibung, Merkmale, Bedingung', () => {
    let p = aendereSchritt(beispiel(), 'o_pruefen', { name: 'Antrag sichten', beschreibung: 'Neu.', merkmale: merkmaleAusText('System: DMS\nohne wert:\nDauer: 2 Tage') });
    p = gueltig(aendereSchritt(p, 'o_ok', { bedingungen: ['Anspruch besteht', 'kein Anspruch'] }));
    expect(p.schritte.find((s) => s.id === 'o_pruefen')).toMatchObject({ name: 'Antrag sichten', beschreibung: 'Neu.', merkmale: { System: 'DMS', Dauer: '2 Tage' } });
    expect(p.schritte.find((s) => s.id === 'o_ok')!.weiter.map((k) => k.bedingung)).toEqual(['Anspruch besteht', 'kein Anspruch']);
    expect(beispiel().schritte.find((s) => s.id === 'o_pruefen')!.name).toBe('Antrag prüfen'); // Original unberuehrt
  });
  test('Schritt einfuegen haengt den neuen Schritt in den Weg', () => {
    const vorher = beispiel();
    expect(kannEinfuegen(vorher.schritte.find((s) => s.id === 'o_pruefen')!)).toBe(true);
    expect(kannEinfuegen(vorher.schritte.find((s) => s.id === 'o_ok')!)).toBe(false);
    const { prozess, id } = fuegeEin(vorher, 'o_pruefen', 'Unterlagen nachfordern');
    const p = gueltig(prozess);
    expect(p.schritte.find((s) => s.id === 'o_pruefen')!.weiter[0].zu).toBe(id);
    expect(p.schritte.find((s) => s.id === id)).toMatchObject({ typ: 'aufgabe', lane: 'sachbearbeitung', weiter: [{ zu: 'o_ok' }] });
    expect(p.schritte).toHaveLength(vorher.schritte.length + 1);
  });
  test('Schritt loeschen verbindet Vorgaenger und Nachfolger und entfernt seine Nachrichten', () => {
    const vorher = beispiel();
    expect(kannLoeschen(vorher, vorher.schritte.find((s) => s.id === 'k_antrag')!)).toBe(true);
    expect(kannLoeschen(vorher, vorher.schritte.find((s) => s.id === 'k_start')!)).toBe(false);
    expect(kannLoeschen(vorher, vorher.schritte.find((s) => s.id === 'o_ok')!)).toBe(false);
    const p = gueltig(loesche(vorher, 'k_antrag'));
    expect(p.schritte.find((s) => s.id === 'k_start')!.weiter[0].zu).toBe('k_ende');
    expect(p.nachrichten).toEqual([]);
    const q = gueltig(loesche(vorher, 'o_ausstellen')); // Bedingung am Weg bleibt erhalten
    expect(q.schritte.find((s) => s.id === 'o_ok')!.weiter[0]).toEqual({ zu: 'o_ende_ok', bedingung: 'ja' });
  });
  test('Umbenennen von Prozess, Pool und Lane', () => {
    let p = benenne(beispiel(), 'prozess', '', 'Bewohnerparken beantragen', 'Kurz.');
    p = benenne(p, 'pool', 'kunde', 'Bürger');
    p = gueltig(benenne(p, 'lane', 'sachbearbeitung', 'Bürgeramt'));
    expect([p.name, p.zusammenfassung, p.pools[0].name, p.pools[1].lanes[0].name]).toEqual(['Bewohnerparken beantragen', 'Kurz.', 'Bürger', 'Bürgeramt']);
  });
  test('eine ungueltige Aenderung faellt in der Pruefung auf', () => {
    const p = aendereSchritt(beispiel(), 'o_pruefen', { typ: 'ende' });
    expect(pruefe(alsRoh(p)).befunde.map((b) => b.code)).toContain('ende_mit_folge');
  });
});
