import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { leseText, pruefe, type Prozess } from '../src/prozess';
import { pruefeRegeln, qualitaet } from '../src/regeln';
import { steckbrief } from '../src/steckbrief';

const basis = () => ({
  format: 'prozess-json/1', name: 'Antrag bearbeiten', zusammenfassung: 'Zweck',
  pools: [{ id: 'org', name: 'Amt', lanes: [{ id: 'sb', name: 'Sachbearbeitung' }] }],
  schritte: [
    { id: 's', typ: 'start', name: 'Antrag eingegangen', lane: 'sb', weiter: ['a'] },
    { id: 'a', typ: 'aufgabe', name: 'Antrag prüfen', lane: 'sb', beschreibung: 'Vollständigkeit prüfen', merkmale: { System: 'Fachverfahren' }, weiter: ['g'] },
    { id: 'g', typ: 'entscheidung', name: 'Vollständig?', lane: 'sb', weiter: [{ zu: 'b', bedingung: 'ja' }, { zu: 'e2', bedingung: 'nein' }] },
    { id: 'b', typ: 'aufgabe', name: 'Bescheid erstellen', lane: 'sb', beschreibung: 'Bescheid schreiben', weiter: ['e'] },
    { id: 'e', typ: 'ende', name: 'Bescheid versandt', lane: 'sb' },
    { id: 'e2', typ: 'ende', name: 'Antrag abgelehnt', lane: 'sb' },
  ],
});
const lade = (roh: unknown): Prozess => { const e = pruefe(roh); if (!e.prozess) throw new Error(JSON.stringify(e.befunde)); return e.prozess; };
const codes = (roh: unknown) => pruefeRegeln(lade(roh)).map((b) => b.code);

describe('Modellierungsregeln', () => {
  it('meldet an einem sauberen Prozess nichts', () => {
    expect(codes(basis())).toEqual([]);
    expect(qualitaet([])).toBe('bestanden');
  });
  it('erkennt Platzhalternamen und Ein-Wort-Aufgaben', () => {
    const r = basis(); r.schritte[1].name = 'Task 1'; r.schritte[3].name = 'Bescheid';
    expect(codes(r)).toEqual(expect.arrayContaining(['regel_platzhalter', 'regel_ein_wort']));
    expect(qualitaet(pruefeRegeln(lade(r)))).toBe('nachbessern');
  });
  it('verlangt eine Frage an der verzweigenden Entscheidung', () => {
    const r = basis(); r.schritte[2].name = 'Vollständigkeit';
    const b = pruefeRegeln(lade(r));
    expect(b.map((x) => x.code)).toEqual(['regel_frage']);
    expect(b[0].werte.schritt).toBe('g');
    expect(qualitaet(b)).toBe('hinweise');
  });
  it('findet personenbezogene Daten in Name, Beschreibung und Merkmalen', () => {
    const r = basis(); r.schritte[1].beschreibung = 'Rückfrage an max.muster@example.org';
    r.schritte[3].merkmale = { Konto: 'DE89 3704 0044 0532 0130 00' } as never;
    const b = pruefeRegeln(lade(r)).filter((x) => x.code === 'regel_personendaten');
    expect(b.map((x) => x.werte.art)).toEqual(['E-Mail-Adresse', 'IBAN']);
  });
  it('meldet doppelte Namen, unerklaerte Abkuerzungen und Beschreibung gleich Name', () => {
    const r = basis(); r.schritte[3].name = 'Antrag prüfen'; r.schritte[1].beschreibung = 'antrag prüfen';
    expect(codes(r)).toEqual(expect.arrayContaining(['regel_name_doppelt', 'regel_beschreibung_gleich']));
    const k = basis(); k.schritte[1].name = 'Antrag im ZMS prüfen';
    expect(codes(k)).toContain('regel_abkuerzung');
    k.schritte[1].beschreibung = 'Im Zentralen Meldesystem (ZMS) prüfen';
    expect(codes(k)).not.toContain('regel_abkuerzung');
  });
  it('meldet eine parallele Teilung ohne Zusammenfuehrung', () => {
    const r = basis();
    r.schritte[2] = { id: 'g', typ: 'parallel', name: '', lane: 'sb', weiter: ['b', 'e2'] } as never;
    expect(codes(r)).toContain('regel_parallel_offen');
  });
  it('bleibt bei den Beispielprozessen ohne Absturz und ohne Fehlerart', () => {
    for (const f of ['wohngeld_beantragen.md', 'pruefauftrag_abwickeln.md']) {
      const g = leseText(readFileSync(new URL(`./faelle/${f}`, import.meta.url), 'utf8'));
      const b = pruefeRegeln(lade('roh' in g ? g.roh : null));
      expect(b.every((x) => x.art === 'hinweis' && x.code.startsWith('regel_'))).toBe(true);
    }
  });
});

describe('Steckbrief', () => {
  const t = (k: string, w: Record<string, string | number> = {}) => `${k}${Object.values(w).length ? `(${Object.values(w).join(',')})` : ''}`;
  it('enthaelt alle Abschnitte, jeden Schritt und setzt nn fuer Unbekanntes', () => {
    const md = steckbrief(lade(basis()), t, '2026-01-01');
    for (const a of ['## A ', '## B ', '## C ', '## D ', '## E ', '## F ', '## H ', '## I ', '## O ']) expect(md).toContain(a);
    expect(md).toContain('| a | Antrag prüfen | Amt | Sachbearbeitung |');
    expect(md).toContain('| Fachverfahren | a |');
    expect(md).toContain('ja → b; nein → e2');
    expect(md).toMatch(/steckbrief\.eigner \| nn \|/);
    expect(md).toMatch(/## O steckbrief\.offen\nnn/);
  });
  it('maskiert Tabellenzeichen und Zeilenumbrueche aus dem Prozess', () => {
    const r = basis(); r.schritte[1].beschreibung = 'A | B\nC';
    expect(steckbrief(lade(r), t, 'x')).toContain('A \\| B C');
  });
});
