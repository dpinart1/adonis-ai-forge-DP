// Unterlagen: Word-Dateien werden ohne Bibliothek entpackt und in Text umgewandelt. (PDF: siehe Abnahme im Browser.)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ausZip, leseUnterlage, textAusWordXml } from '../src/unterlage';

const datei = (name: string, inhalt: Uint8Array | string) => new File([inhalt as BlobPart], name);
const docx = () => new Uint8Array(readFileSync(new URL('./faelle/unterlage.docx', import.meta.url)));

describe('Word-Dateien', () => {
  it('liefert Absaetze als Zeilen und Tabellenzeilen mit Trenner, in der Reihenfolge des Dokuments', async () => {
    const u = await leseUnterlage(datei('Ablauf.DOCX', docx()));
    expect(u).toEqual({ text: ['Ablauf Reisekosten', 'Die Mitarbeiterin reicht den Antrag über das Portal ein & legt Belege bei.', 'Schritt | Rolle', 'Antrag prüfen | Teamleitung', 'Danach zahlt die Buchhaltung aus.'].join('\n') });
  });
  it('gibt keinen Auszeichnungsrest und keine Formatangaben aus', () => {
    expect(textAusWordXml('<w:p><w:pPr><w:pStyle w:val="X"/></w:pPr><w:r><w:t>A</w:t><w:tab/><w:t>B</w:t><w:br/><w:t>&lt;b&gt;C</w:t></w:r></w:p>')).toBe('A\tB\n<b>C');
  });
  it('findet die Datei im Archiv und meldet ein fremdes Archiv als unlesbar', async () => {
    expect(new TextDecoder().decode((await ausZip(docx(), 'word/document.xml'))!)).toContain('<w:document');
    expect(await ausZip(docx(), 'word/gibt-es-nicht.xml')).toBeNull();
    expect(await leseUnterlage(datei('kaputt.docx', 'kein Archiv'))).toEqual({ fehler: 'unlesbar' });
    expect(await leseUnterlage(datei('abgeschnitten.docx', docx().subarray(0, 400)))).toEqual({ fehler: 'unlesbar' });
  });
});

describe('Annahme von Dateien', () => {
  it('liest Textdateien unveraendert und benennt Typ, Leere und Groesse', async () => {
    expect(await leseUnterlage(datei('notiz.txt', 'Antrag kommt per Post.'))).toEqual({ text: 'Antrag kommt per Post.' });
    expect(await leseUnterlage(datei('alt.doc', 'x'))).toEqual({ fehler: 'typ' });
    expect(await leseUnterlage(datei('bild.png', 'x'))).toEqual({ fehler: 'typ' });
    expect(await leseUnterlage(datei('leer.md', '  \n'))).toEqual({ fehler: 'leer' });
    const gross = datei('gross.pdf', 'x'); Object.defineProperty(gross, 'size', { value: 26 * 1024 * 1024 });
    expect(await leseUnterlage(gross)).toEqual({ fehler: 'gross' });
  });
});
