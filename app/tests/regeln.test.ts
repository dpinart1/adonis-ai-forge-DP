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

describe('Regeln ohne Fehlalarm', () => {
  const mitText = (text: string) => { const r = basis(); r.schritte[1].beschreibung = text; return pruefeRegeln(lade(r)).filter((x) => x.code === 'regel_personendaten').map((x) => x.werte.art); };
  it('haelt Beleg- und Aktenzeichen nicht fuer Telefonnummern', () => {
    for (const text of ['Belegnummer 0012345678 erfassen', 'Aktenzeichen 0471 123456 vergeben', 'Hotline 0800 1234567 nennen', 'Am 01.02.2026 an 80331 München, 1.250,00 EUR'])
      expect(mitText(text)).toEqual([]);
    expect(mitText('Rückruf unter Tel. 089 1234567')).toEqual(['Telefonnummer']);
    expect(mitText('Rückruf unter +49 89 1234567')).toEqual(['Telefonnummer']);
  });
  it('stuft Personenbezug und doppelte Namen als Empfehlung ein', () => {
    const r = basis(); r.schritte[1].beschreibung = 'Eingang über wohngeld@stadt-beispiel.de'; r.schritte[3].name = 'Antrag prüfen';
    const b = pruefeRegeln(lade(r));
    expect(b.map((x) => x.code)).toEqual(expect.arrayContaining(['regel_personendaten', 'regel_name_doppelt']));
    expect(qualitaet(b)).toBe('hinweise');
  });
  it('meldet gleichnamige Endereignisse und dieselbe Aufgabe bei zwei Rollen nicht als Doppel', () => {
    const r = basis(); r.schritte[4].name = 'Ende'; r.schritte[5].name = 'Ende';
    r.pools[0].lanes.push({ id: 'tl', name: 'Teamleitung' }); r.schritte[3].name = 'Antrag prüfen'; r.schritte[3].lane = 'tl';
    expect(codes(r)).not.toContain('regel_name_doppelt');
  });
  it('unterscheidet offene Teilung (Empfehlung) von wartender Zusammenfuehrung (Nachbesserung)', () => {
    const offen = basis();
    offen.schritte[2] = { id: 'g', typ: 'parallel', name: '', lane: 'sb', weiter: ['b', 'e2'] } as never;
    expect(qualitaet(pruefeRegeln(lade(offen)))).toBe('hinweise');
    const wartet = basis();
    wartet.schritte[3].weiter = ['j']; wartet.schritte[2].weiter = [{ zu: 'b', bedingung: 'ja' }, { zu: 'j', bedingung: 'nein' }];
    wartet.schritte[5] = { id: 'j', typ: 'parallel', name: '', lane: 'sb', weiter: ['e'] } as never;
    wartet.schritte[3].weiter = ['j'];
    const b = pruefeRegeln(lade(wartet));
    expect(b.map((x) => x.code)).toContain('regel_parallel_wartet');
    expect(qualitaet(b)).toBe('nachbessern');
  });
  it('kennt gaengige Abkuerzungen und roemische Zahlen', () => {
    const r = basis(); r.schritte[1].name = 'Anspruch nach SGB II im DMS prüfen';
    expect(codes(r)).not.toContain('regel_abkuerzung');
  });
  it('verlangt fuer eine zusammenfuehrende Entscheidung keinen Namen', () => {
    const r = basis();
    r.schritte[5] = { id: 'e2', typ: 'entscheidung', name: '', lane: 'sb', weiter: ['e'] } as never;
    r.schritte[3].weiter = ['e2'];
    expect(pruefe(r).befunde.map((x) => x.code)).not.toContain('schritt_ohne_name');
    const v = basis(); v.schritte[2].name = '';
    expect(pruefe(v).befunde.map((x) => x.code)).toContain('schritt_ohne_name');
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
  it('laesst Text aus dem Prozess nie als Ueberschrift, Bild, Link oder HTML wirken', () => {
    const r = basis();
    r.name = 'N\n# Neu <img src=x onerror=alert(1)>';
    r.zusammenfassung = '![x](https://evil.example/p.png) <script>x</script>\n# Kopf\n- Punkt';
    r.pools[0].name = 'a\\|b|c';
    const md = steckbrief(lade(r), t, 'x', ['[klick](https://evil.example)']);
    expect(md).not.toMatch(/<img|<script|!\[x\]\(|\[klick\]\(/);
    expect(md.split('\n').filter((z) => /^# /.test(z))).toHaveLength(1);
    expect(md).not.toMatch(/^- Punkt/m);
    expect(md).toContain('a\\\\\\|b\\|c');
  });
});
