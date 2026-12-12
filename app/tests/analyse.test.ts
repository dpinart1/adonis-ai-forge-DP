// Analyse: Kennzahlen aus dem Modell, Pruefung des Analyse-JSON, Vergleich Ist/Soll, Report.
// tests/faelle/*_analyse.md sind unveraenderte Ergebnisse eines Sprachmodells, das den Agenten "Prozessanalyst"
// mit seinen Skills und prompts/analyseformat.md gespielt hat.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { BpmnModdle } from 'bpmn-moddle';
import { describe, expect, test } from 'vitest';
import { DIMENSIONEN, istAnalyse, kennzahlen, pruefeAnalyse, report, vergleiche } from '../src/analyse';
import { erzeuge } from '../src/generator';
import { leseText, pruefe, type Prozess } from '../src/prozess';
import de from '../src/i18n/de.json';

const lies = (pfad: string): any => {
  const r = leseText(readFileSync(pfad, 'utf8'));
  if (!('roh' in r)) throw new Error(`${pfad}: ${r.code}`);
  return structuredClone(r.roh);
};
const istRoh = (): any => lies('prompts/ausgabeformat.md');
const prozess = (roh: unknown): Prozess => { const e = pruefe(roh); if (!e.prozess) throw new Error(JSON.stringify(e.befunde)); return e.prozess; };
const ist = (): Prozess => prozess(istRoh());
const analyseRoh = (): any => { const a = lies('prompts/analyseformat.md'); delete a.soll; return a; };
const codes = (roh: unknown) => pruefeAnalyse(roh, ist()).befunde.map((b) => b.code);
/** Soll zum Formatbeispiel: ein neuer Schritt, ein geaenderter, ein entfallener Weg. */
const sollRoh = (): any => {
  const s = istRoh();
  s.name = 'Parkausweis beantragen (Soll)';
  const schritt = (id: string) => s.schritte.find((x: any) => x.id === id);
  schritt('o_start').weiter = ['o_vollstaendig'];
  s.schritte.push({ id: 'o_vollstaendig', typ: 'aufgabe', name: 'Vollständigkeit prüfen', lane: 'sachbearbeitung', beschreibung: 'Neu.', weiter: ['o_pruefen'] });
  schritt('o_ausstellen').beschreibung = 'Der Parkausweis wird digital ausgestellt.';
  schritt('o_ok').weiter = [{ zu: 'o_ausstellen', bedingung: '' }];
  s.schritte = s.schritte.filter((x: any) => !['o_ablehnen', 'o_ende_nein'].includes(x.id));
  return s;
};

describe('Kennzahlen', () => {
  test('Formatbeispiel', () => expect(kennzahlen(ist())).toEqual({
    aufgaben: 4, beteiligte: 2, rollen: 2, uebergaben: 0, nachrichten: 1, entscheidungen: 1, schleifen: 0, systeme: 1, ohne_system: 3,
  }));
  test('Uebergabe zwischen Rollen und Schleife werden gezaehlt', () => {
    const r = istRoh();
    r.pools[1].lanes.push({ id: 'leitung', name: 'Leitung' });
    r.schritte.find((s: any) => s.id === 'o_ausstellen').lane = 'leitung';
    r.schritte.find((s: any) => s.id === 'o_ok').weiter.push({ zu: 'o_pruefen', bedingung: 'unvollständig' });
    expect(kennzahlen(prozess(r))).toMatchObject({ rollen: 3, uebergaben: 2, schleifen: 1 });
  });
  test('dasselbe System in anderer Schreibweise zaehlt einmal', () => {
    const r = istRoh();
    r.schritte.find((s: any) => s.id === 'o_pruefen').merkmale = { system: 'online-portal' };
    expect(kennzahlen(prozess(r))).toMatchObject({ systeme: 1, ohne_system: 2 });
  });
});

describe('Pruefung der Analyse', () => {
  test('Erkennung am Format', () => { expect(istAnalyse(analyseRoh())).toBe(true); expect(istAnalyse(istRoh())).toBe(false); });
  test('Formatbeispiel wird uebernommen', () => {
    const e = pruefeAnalyse(analyseRoh(), ist());
    expect(e.befunde).toEqual([]);
    expect(e.analyse).toMatchObject({ prozess: 'Parkausweis beantragen', soll: null });
    expect(e.analyse!.bewertung.map((b) => b.dimension)).toEqual([...DIMENSIONEN]);
    expect(e.analyse!.befunde.map((b) => [b.id, b.schritte, b.schwere, b.grundlage])).toEqual([['b1', ['o_ablehnen'], 'hoch', 'nutzer'], ['b2', ['o_pruefen'], 'mittel', 'modell']]);
    expect(e.analyse!.massnahmen[0]).toMatchObject({ id: 'm1', befunde: ['b1'], wirkung: 'hoch', aufwand: 'niedrig' });
    expect(e.analyse!.offen).toHaveLength(1);
  });
  test('unbekannte Dimension: Eintrag entfaellt mit Hinweis', () => {
    const a = analyseRoh(); a.bewertung[0].dimension = 'tempo';
    const e = pruefeAnalyse(a, ist());
    expect(e.befunde.map((b) => b.code)).toEqual(['analyse_dimension']);
    expect(e.analyse!.bewertung).toHaveLength(5);
  });
  test('unbekanntes Urteil', () => { const a = analyseRoh(); a.bewertung[1].urteil = '3 von 5'; expect(codes(a)).toEqual(['analyse_urteil']); });
  test('Befund nennt unbekannten Schritt: Schritt entfaellt, Befund bleibt', () => {
    const a = analyseRoh(); a.befunde[0].schritte = ['o_ablehnen', 'gibt_es_nicht'];
    const e = pruefeAnalyse(a, ist());
    expect(e.befunde.map((b) => b.code)).toEqual(['analyse_schritt']);
    expect(e.analyse!.befunde[0].schritte).toEqual(['o_ablehnen']);
  });
  test('Massnahme nennt unbekannten Befund', () => { const a = analyseRoh(); a.massnahmen[0].befunde = ['b9']; expect(codes(a)).toEqual(['analyse_bezug']); });
  test('Befund ohne Beleg gilt als Annahme', () => {
    const a = analyseRoh(); delete a.befunde[1].grundlage;
    expect(pruefeAnalyse(a, ist()).analyse!.befunde[1].grundlage).toBe('annahme');
  });
  test('leere Analyse ist ein Fehler', () => {
    const e = pruefeAnalyse({ format: 'analyse-json/1', bewertung: [], befunde: [] }, ist());
    expect(e.analyse).toBeNull();
    expect(e.befunde).toEqual([{ art: 'fehler', code: 'analyse_leer', werte: {} }]);
  });
  test('anderer Prozessname', () => { const a = analyseRoh(); a.prozess = 'Etwas anderes'; expect(codes(a)).toEqual(['analyse_anderer_prozess']); });
  test('fehlerhafter Soll-Prozess wird nicht uebernommen, die Analyse schon', () => {
    const a = analyseRoh(); a.soll = sollRoh(); a.soll.schritte[1].weiter = ['gibt_es_nicht'];
    const e = pruefeAnalyse(a, ist());
    expect(e.analyse!.soll).toBeNull();
    expect(e.befunde.map((b) => b.code)).toContain('analyse_soll_fehler');
    expect(e.befunde.map((b) => b.code)).toContain('ziel_unbekannt');
    expect(e.befunde.every((b) => b.art === 'hinweis')).toBe(true);
  });
  test('gueltiger Soll-Prozess wird uebernommen', () => {
    const a = analyseRoh(); a.soll = sollRoh();
    expect(pruefeAnalyse(a, ist()).analyse!.soll!.schritte).toHaveLength(9);
  });
  test('jeder Befundcode hat einen Text', () => {
    for (const c of ['analyse_dimension', 'analyse_urteil', 'analyse_schritt', 'analyse_bezug', 'analyse_leer', 'analyse_anderer_prozess', 'analyse_soll_fehler']) expect((de.pruef as any)[c]).toBeTruthy();
  });
});

describe('Vergleich Ist und Soll', () => {
  test('neu, geaendert, entfallen', () => {
    const v = vergleiche(ist(), prozess(sollRoh()));
    expect(v.neu).toEqual(['o_vollstaendig']);
    expect(v.geaendert).toEqual(['o_ausstellen']);
    expect(v.entfallen.map((s) => s.id)).toEqual(['o_ablehnen', 'o_ende_nein']);
  });
  test('gleicher Prozess: keine Aenderung; nur geaenderte Verbindung zaehlt nicht als geaenderter Schritt', () => {
    expect(vergleiche(ist(), ist())).toEqual({ neu: [], geaendert: [], entfallen: [] });
  });
  test('umbenannte Lane macht ihre Schritte zu geaenderten', () => {
    const r = istRoh(); r.pools[0].lanes[0].name = 'Bürgerin oder Bürger';
    expect(vergleiche(ist(), prozess(r)).geaendert).toEqual(['k_start', 'k_antrag', 'k_ende']);
  });
});

describe('Report', () => {
  const t = (k: string, w: Record<string, string | number> = {}) => {
    const wert = k.split('.').reduce((o: any, teil) => o?.[teil], de);
    if (typeof wert !== 'string') throw new Error(`Text fehlt: ${k}`);
    return wert.replace(/\{(\w+)\}/g, (_, n) => String(w[n] ?? ''));
  };
  const baue = (mitSoll: boolean) => {
    const a = analyseRoh(); a.fazit = 'Dauer <2 Wochen> & mehr';
    if (mitSoll) a.soll = sollRoh();
    return report({ titel: 'Prozessanalyse: Parkausweis', stand: '12.12.2026', ist: ist(), analyse: pruefeAnalyse(a, ist()).analyse!, bildIst: '<svg id="ist"></svg>', bildSoll: '<svg id="soll"></svg>', t,
      stil: { schrift: 'sans-serif', text: 'black', flaeche: 'white', rahmen: 'gray', 'text-gedaempft': 'gray', erfolg: 'green', warnung: 'orange', fehler: 'red' } });
  };
  test('enthaelt Bewertung, Kennzahlen Ist und Soll, Befunde, Massnahmen, beide Bilder und die Aenderungen', () => {
    const html = baue(true);
    for (const teil of ['Prozessanalyse: Parkausweis', 'Kundensicht', 'Ablehnung ohne Begründung', 'Ablehnungsgrund mitteilen', 'Wie viele Anträge',
      '<svg id="ist">', '<svg id="soll">', 'Vollständigkeit prüfen', 'Ablehnung versenden', '<td>Aufgaben</td><td>4</td><td>4</td><td>±0</td>', '<td>Entscheidungen</td><td>1</td><td>0</td><td>−1</td>']) expect(html).toContain(teil);
  });
  test('Text aus der Analyse wird maskiert', () => {
    const html = baue(false);
    expect(html).toContain('Dauer &lt;2 Wochen&gt; &amp; mehr');
    expect(html).not.toContain('<2 Wochen>');
  });
  test('ohne Soll: keine Soll-Spalte, kein Soll-Bild', () => {
    const html = baue(false);
    expect(html).not.toContain('id="soll"');
    expect(html).toContain('<td>Aufgaben</td><td>4</td></tr>');
  });
  test('laedt nichts nach', () => expect(baue(true)).not.toMatch(/\b(src|href)=|url\(|@import/));
});

describe('Durchgespielte Analysen', () => {
  const faelle = readdirSync('tests/faelle').filter((f) => f.endsWith('_analyse.md'));
  test('es gibt mindestens einen Fall', () => expect(faelle.length).toBeGreaterThan(0));
  test.each(faelle)('%s: ohne Befund uebernommen, Soll ergibt gueltiges BPMN', async (f) => {
    const grundlage = `tests/faelle/${f.replace('_analyse', '')}`;
    expect(existsSync(grundlage)).toBe(true);
    const istP = prozess(lies(grundlage));
    const e = pruefeAnalyse(lies(`tests/faelle/${f}`), istP);
    expect(e.befunde).toEqual([]);
    const a = e.analyse!;
    expect(a.bewertung.length).toBeGreaterThanOrEqual(4);
    expect(a.befunde.length).toBeGreaterThan(0);
    expect(a.befunde.every((b) => b.schritte.length > 0)).toBe(true);
    expect(a.massnahmen.length).toBeGreaterThan(0);
    expect(a.massnahmen.every((m) => m.befunde.length > 0)).toBe(true);
    expect(a.soll).not.toBeNull();
    const v = vergleiche(istP, a.soll!);
    expect(v.neu.length + v.geaendert.length + v.entfallen.length).toBeGreaterThan(0);
    // Die meisten Schritte muessen ihre id behalten haben, sonst ist der Vergleich wertlos
    expect(v.neu.length).toBeLessThan(a.soll!.schritte.length / 2);
    const xml = erzeuge(a.soll!);
    const { warnings } = await new BpmnModdle().fromXML(xml);
    expect(warnings).toEqual([]);
    mkdirSync('tests/ausgabe/erzeugt', { recursive: true });
    writeFileSync(`tests/ausgabe/erzeugt/${f.replace('_analyse.md', '_soll.bpmn')}`, xml);
  });
});
