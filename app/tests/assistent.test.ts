// Assistent: Beurteilung einer Modellantwort und Lesen des Antwortstroms.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { beurteile, liesStrom } from '../src/assistent';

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
