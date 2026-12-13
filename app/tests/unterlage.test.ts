// Unterlagen: Word-Dateien werden ohne Bibliothek entpackt und in Text umgewandelt. (PDF: siehe Abnahme im Browser.)
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { crc32, deflateRawSync } from 'node:zlib';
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

/** Kleines Zip-Archiv mit komprimierten Eintraegen, wie Word es schreibt. */
function zip(dateien: Record<string, string>): Uint8Array {
  const teile: Buffer[] = [], verzeichnis: Buffer[] = [];
  let ort = 0;
  for (const [name, text] of Object.entries(dateien)) {
    const roh = Buffer.from(text), gepackt = deflateRawSync(roh), n = Buffer.from(name);
    const kopf = Buffer.alloc(30);
    kopf.writeUInt32LE(0x04034b50, 0); kopf.writeUInt16LE(20, 4); kopf.writeUInt16LE(8, 8); kopf.writeUInt32LE(crc32(roh), 14);
    kopf.writeUInt32LE(gepackt.length, 18); kopf.writeUInt32LE(roh.length, 22); kopf.writeUInt16LE(n.length, 26);
    const z = Buffer.alloc(46);
    z.writeUInt32LE(0x02014b50, 0); z.writeUInt16LE(20, 4); z.writeUInt16LE(20, 6); z.writeUInt16LE(8, 10); z.writeUInt32LE(crc32(roh), 16);
    z.writeUInt32LE(gepackt.length, 20); z.writeUInt32LE(roh.length, 24); z.writeUInt16LE(n.length, 28); z.writeUInt32LE(ort, 42);
    teile.push(kopf, n, gepackt); verzeichnis.push(z, n);
    ort += 30 + n.length + gepackt.length;
  }
  const v = Buffer.concat(verzeichnis), ende = Buffer.alloc(22);
  ende.writeUInt32LE(0x06054b50, 0); ende.writeUInt16LE(Object.keys(dateien).length, 8); ende.writeUInt16LE(Object.keys(dateien).length, 10);
  ende.writeUInt32LE(v.length, 12); ende.writeUInt32LE(ort, 16);
  return new Uint8Array(Buffer.concat([...teile, v, ende]));
}

describe('Word-Dateien: Haertung nach der getrennten Pruefung', () => {
  it('bleibt bei XML mit vielen nie geschlossenen Absaetzen oder Tabellen schnell (lineare Laufzeit)', () => {
    for (const tag of ['<w:p>', '<w:tbl>', '<w:tbl><w:tr><w:tc>']) {
      const xml = tag.repeat(Math.ceil(400_000 / tag.length));
      const start = performance.now();
      textAusWordXml(xml);
      expect(performance.now() - start).toBeLessThan(1500);
    }
  });
  it('haelt bei einer Tabelle in einer Tabelle die Zeilen der aeusseren Tabelle zusammen', () => {
    const p = (t: string) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`;
    const xml = `${p('vor')}<w:tbl><w:tr><w:tc>${p('au')}<w:tbl><w:tr><w:tc>${p('innen')}</w:tc></w:tr></w:tbl>${p('nach')}</w:tc><w:tc>${p('z2')}</w:tc></w:tr><w:tr><w:tc>${p('r2')}</w:tc></w:tr></w:tbl>${p('ende')}`;
    expect(textAusWordXml(xml)).toBe('vor\nau innen nach | z2\nr2\nende');
  });
  it('kommt mit leeren Absaetzen und abgeschnittenem XML zurecht', () => {
    expect(textAusWordXml('<w:p/><w:p w:rsidR="1"><w:r><w:t xml:space="preserve">A </w:t><w:t>B</w:t></w:r></w:p><w:p><w:r><w:t>offen')).toBe('A B\noffen');
  });
  it('findet das Hauptdokument ueber die Paketbeziehungen, auch wenn es nicht document.xml heisst', async () => {
    const bezug = (ziel: string) => `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${ziel}"/></Relationships>`;
    const haupt = '<w:document><w:body><w:p><w:r><w:t>Hauptteil</w:t></w:r></w:p></w:body></w:document>';
    expect(await leseUnterlage(datei('a.docx', zip({ '_rels/.rels': bezug('word/document2.xml'), 'word/document2.xml': haupt })))).toEqual({ text: 'Hauptteil' });
    expect(await leseUnterlage(datei('b.docx', zip({ '_rels/.rels': bezug('/word/document.xml'), 'word/document.xml': haupt })))).toEqual({ text: 'Hauptteil' });
    expect(await leseUnterlage(datei('c.docx', zip({ 'word/document.xml': haupt })))).toEqual({ text: 'Hauptteil' });
  });
  it('lehnt einen Eintrag ab, der entpackt groesser als 30 MB ist', async () => {
    expect(await leseUnterlage(datei('bombe.docx', zip({ 'word/document.xml': 'A'.repeat(31 * 1024 * 1024) })))).toEqual({ fehler: 'unlesbar' });
  });
});
