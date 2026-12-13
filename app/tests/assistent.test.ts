// Assistent: Beurteilung einer Modellantwort und Lesen des Antwortstroms.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { beurteile, copilotAuftrag, liesStrom, pruefAuftrag } from '../src/assistent';
import { leseText, pruefe, type Prozess } from '../src/prozess';

const wohngeld = readFileSync(new URL('./faelle/wohngeld_beantragen.md', import.meta.url), 'utf8');
const strom = (...zeilen: string[]) => new Response(zeilen.map((z) => `data: ${z}\n\n`).join(''));
const stueck = (text: string, ende: string | null = null) => JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: ende }] });

describe('Beurteilung der Antwort', () => {
  it('haelt Text ohne JSON fuer Gespraech und ein gueltiges Ergebnis fuer uebernehmbar', () => {
    expect(beurteile('Wer loest den Prozess aus?', null)).toEqual({ art: 'nichts' });
    expect(beurteile(wohngeld, null)).toMatchObject({ art: 'ok', was: 'prozess' });
  });
  it('meldet einen abgeschnittenen json-Block als Fehler statt als Gespraech', () => {
    const ab = wohngeld.slice(0, wohngeld.lastIndexOf('```'));
    expect(ab).toContain('```json');
    const u = beurteile(ab.slice(0, ab.length - 200), null);
    expect(u.art).toBe('fehler');
    expect(u.art === 'fehler' && u.befunde.map((b) => b.code)).toEqual(['json_offen']);
  });
});

describe('Antwortstrom', () => {
  it('setzt die Stuecke zusammen und liefert den Grund des Endes', async () => {
    let text = '';
    expect(await liesStrom(strom(stueck('Hal'), stueck('lo', 'length'), '[DONE]'), (s) => { text += s; })).toBe('length');
    expect(text).toBe('Hallo');
  });
  it('wirft ein Fehlerereignis im Strom als Fehler mit dem Grund des Anbieters', async () => {
    await expect(liesStrom(strom(stueck('a'), JSON.stringify({ error: { message: 'Rate limit exceeded' } })), () => {})).rejects.toThrow('Rate limit exceeded');
  });
});

describe('Kopierweg zum Copilot-Agenten', () => {
  const geladen = (): Prozess => {
    const fall = leseText(wohngeld);
    if (!('roh' in fall)) throw new Error('Testfall unlesbar');
    return pruefe(fall.roh).prozess!;
  };
  const roh = (auftrag: string) => JSON.parse(/```json\n([\s\S]*?)\n```/.exec(auftrag)![1]);

  it('nennt beim Aendern Weg D, die Aenderung und den vollstaendigen Prozess', () => {
    const prozess = geladen();
    const a = copilotAuftrag('aendern', '  Nach der Prüfung fehlt die Rückfrage.  ', prozess);
    expect(a.startsWith('Arbeite nach Weg D')).toBe(true);
    expect(a).toContain('ÄNDERUNG:\nNach der Prüfung fehlt die Rückfrage.\n');
    expect(a).toContain('Behalte alle übrigen ids');
    expect(a).toContain('prozess-json/1');
    // Der Prozess im Auftrag ist derselbe, den die Werkbank geladen hat
    const zurueck = pruefe(roh(a));
    expect(zurueck.befunde.filter((b) => b.art === 'fehler')).toEqual([]);
    expect(zurueck.prozess!.name).toBe(prozess.name);
    expect(zurueck.prozess!.schritte.map((s) => s.id)).toEqual(prozess.schritte.map((s) => s.id));
  });

  it('verlangt bei der Analyse das Analyseformat und gibt den Prozess mit', () => {
    const a = copilotAuftrag('analysieren', '', geladen());
    expect(a).toContain('Weg C');
    expect(a).toContain('analyse-json/1');
    expect(a).not.toContain('ANLIEGEN');
    expect(roh(a).format).toBe('prozess-json/1');
  });

  it('schickt beim Aufnehmen und bei Unterlagen keinen geladenen Prozess mit', () => {
    const prozess = geladen();
    for (const weg of ['aufnehmen', 'unterlagen'] as const) {
      const a = copilotAuftrag(weg, 'Bestellung von Büromaterial', prozess);
      expect(a).not.toContain('```json');
      expect(a).toContain('ANLIEGEN:\nBestellung von Büromaterial');
      expect(a).toContain(weg === 'aufnehmen' ? 'Weg A' : 'Weg B');
    }
    expect(copilotAuftrag('aendern', 'x', null)).not.toContain('```json');
  });

  it('baut den Korrekturauftrag aus den Befunden', () => {
    expect(pruefAuftrag(['Schritt a: Folgeschritt b fehlt', 'Name fehlt'])).toBe('PRÜFUNG: Die Ausgabe besteht die Prüfung der Werkbank nicht.\n- Schritt a: Folgeschritt b fehlt\n- Name fehlt\nGib das vollständige Ergebnis korrigiert erneut aus.');
  });
});
