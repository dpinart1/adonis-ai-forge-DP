// Unterlagen fuer den Assistenten in Text umwandeln: Textdateien, Word (.docx) und PDF.
// Alles geschieht im Browser auf diesem Rechner; die Datei selbst wird nirgendwohin gesendet.
// Grenzen: nur der Text. Bilder, Kommentare, Kopf- und Fusszeilen fehlen; ein gescanntes PDF ohne Textebene ergibt nichts.

export const TEXT_ENDUNGEN = ['md', 'txt', 'json', 'csv', 'bpmn', 'xml'];
export const ENDUNGEN = [...TEXT_ENDUNGEN, 'docx', 'pdf'];
/** Groesste Datei, die gelesen wird. Schuetzt vor versehentlich gewaehlten Riesendateien. */
export const MAX_DATEI = 25 * 1024 * 1024;
/** Groesster entpackter Inhalt einer Word-Datei (Schutz vor praeparierten Archiven). */
const MAX_ENTPACKT = 30 * 1024 * 1024;

export type UnterlageFehler = 'typ' | 'gross' | 'leer' | 'unlesbar';
export type Unterlage = { text: string; seiten?: number } | { fehler: UnterlageFehler };

const endung = (name: string): string => /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
const entitaeten = (s: string): string => s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (_, e: string) => {
  const k = e.toLowerCase();
  if (k === 'lt') return '<'; if (k === 'gt') return '>'; if (k === 'amp') return '&'; if (k === 'quot') return '"'; if (k === 'apos') return "'";
  const zahl = k.startsWith('#x') ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
  return Number.isFinite(zahl) && zahl > 0 && zahl <= 0x10ffff ? String.fromCodePoint(zahl) : '';
});

/** Holt eine Datei aus einem Zip-Archiv (hier: word/document.xml aus einer .docx). Ohne Bibliothek. */
export async function ausZip(daten: Uint8Array, gesucht: string): Promise<Uint8Array | null> {
  const sicht = new DataView(daten.buffer, daten.byteOffset, daten.byteLength);
  // Ende des zentralen Verzeichnisses von hinten suchen
  let ende = -1;
  for (let i = daten.length - 22; i >= Math.max(0, daten.length - 22 - 65535); i--) if (sicht.getUint32(i, true) === 0x06054b50) { ende = i; break; }
  if (ende < 0) return null;
  const anzahl = sicht.getUint16(ende + 10, true);
  let pos = sicht.getUint32(ende + 16, true);
  const dekoder = new TextDecoder();
  for (let n = 0; n < anzahl && pos + 46 <= daten.length; n++) {
    if (sicht.getUint32(pos, true) !== 0x02014b50) return null;
    const methode = sicht.getUint16(pos + 10, true), gepackt = sicht.getUint32(pos + 20, true), entpackt = sicht.getUint32(pos + 24, true);
    const nameLaenge = sicht.getUint16(pos + 28, true), extra = sicht.getUint16(pos + 30, true), kommentar = sicht.getUint16(pos + 32, true);
    const ort = sicht.getUint32(pos + 42, true);
    const name = dekoder.decode(daten.subarray(pos + 46, pos + 46 + nameLaenge));
    pos += 46 + nameLaenge + extra + kommentar;
    if (name !== gesucht) continue;
    if (entpackt > MAX_ENTPACKT || ort + 30 > daten.length || sicht.getUint32(ort, true) !== 0x04034b50) return null;
    const start = ort + 30 + sicht.getUint16(ort + 26, true) + sicht.getUint16(ort + 28, true);
    const roh = daten.subarray(start, start + gepackt);
    if (methode === 0) return roh;
    if (methode !== 8) return null;
    const strom = new Blob([roh as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const teile: Uint8Array[] = [];
    let gesamt = 0;
    const leser = strom.getReader();
    for (;;) {
      const { done, value } = await leser.read();
      if (done) break;
      gesamt += value.length;
      if (gesamt > MAX_ENTPACKT) { await leser.cancel(); return null; }
      teile.push(value);
    }
    const aus = new Uint8Array(gesamt);
    let o = 0;
    for (const t of teile) { aus.set(t, o); o += t.length; }
    return aus;
  }
  return null;
}

/** Text aus dem Hauptdokument einer Word-Datei: Absaetze als Zeilen, Tabellenzellen mit " | " getrennt.
 *  Ein einziger Durchlauf ueber die Tags: die Laufzeit waechst linear, auch bei kaputtem oder praepariertem XML. */
export function textAusWordXml(xml: string): string {
  const zeilen: string[] = [];
  let tiefe = 0;                       // Tabellen ineinander; nur die aeusserste bildet Zeilen
  let zelle: string[] | null = null;   // Absaetze der aeusseren Zelle
  let reihe: string[] | null = null;   // Zellen der aeusseren Tabellenzeile
  let absatz: string | null = null;
  const schliesseAbsatz = (): void => {
    if (absatz === null) return;
    const text = absatz.trim(); absatz = null;
    if (zelle) { if (text) zelle.push(text); } else if (tiefe === 0) zeilen.push(text);
  };
  const schliesseZelle = (): void => { schliesseAbsatz(); if (zelle && reihe) reihe.push(zelle.join(' ')); zelle = null; };
  const schliesseReihe = (): void => { schliesseZelle(); if (reihe) zeilen.push(reihe.join(' | ')); reihe = null; };
  const tags = /<(\/?)w:(tbl|tab|tr|tc|t|p|br|cr)\b([^>]*)>/g;
  for (let m = tags.exec(xml); m; m = tags.exec(xml)) {
    const zu = m[1] === '/', name = m[2], leer = m[3].endsWith('/');
    if (name === 'tbl') {
      if (zu) { if (tiefe > 0 && --tiefe === 0) schliesseReihe(); } else if (!leer) { if (tiefe === 0) schliesseAbsatz(); tiefe++; }
    } else if (name === 'tr') {
      if (tiefe === 1) { if (zu) schliesseReihe(); else if (!leer) { schliesseReihe(); reihe = []; } }
    } else if (name === 'tc') {
      if (tiefe === 1 && reihe) { if (zu) schliesseZelle(); else if (!leer) { schliesseZelle(); zelle = []; } }
    } else if (name === 'p') {
      if (zu) schliesseAbsatz(); else { schliesseAbsatz(); if (!leer) absatz = ''; }
    } else if (absatz !== null && !zu) {
      if (name === 'tab') absatz += '\t';
      else if (name === 'br' || name === 'cr') absatz += '\n';
      else if (!leer) {
        // <w:t>: der Text reicht bis zum naechsten Tag
        const ende = xml.indexOf('<', tags.lastIndex);
        absatz += entitaeten(xml.slice(tags.lastIndex, ende < 0 ? xml.length : ende));
      }
    }
  }
  schliesseReihe(); schliesseAbsatz();
  return zeilen.filter((z) => z.trim()).join('\n');
}

/** Pfad des Hauptdokuments laut Paketbeziehungen; die meisten Dateien nutzen word/document.xml. */
async function wordHauptteil(daten: Uint8Array): Promise<string> {
  const bezug = await ausZip(daten, '_rels/.rels');
  const ziel = bezug ? /<Relationship\b[^>]*\bType="[^"]*\/officeDocument"[^>]*>/.exec(new TextDecoder().decode(bezug))?.[0].match(/\bTarget="([^"]+)"/)?.[1] : null;
  return ziel ? ziel.replace(/^\//, '') : 'word/document.xml';
}

async function textAusPdf(daten: Uint8Array): Promise<{ text: string; seiten: number }> {
  // Die PDF-Bibliothek wird erst geladen, wenn tatsaechlich ein PDF angehaengt wird.
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  // Keine Skripte, keine Schriften oder Bilder nachladen: gebraucht wird nur der Text.
  const aufgabe = pdfjs.getDocument({ data: daten, disableFontFace: true, useSystemFonts: false, useWasm: false, stopAtErrors: false });
  try {
    const pdf = await aufgabe.promise;
    const seiten: string[] = [];
    for (let nr = 1; nr <= pdf.numPages; nr++) {
      const seite = await pdf.getPage(nr);
      const inhalt = await seite.getTextContent();
      let text = '';
      for (const stueck of inhalt.items) if ('str' in stueck) text += stueck.str + (stueck.hasEOL ? '\n' : '');
      seiten.push(text.trim());
    }
    return { text: seiten.filter(Boolean).join('\n\n'), seiten: pdf.numPages };
  } finally { await aufgabe.destroy(); }
}

/** Liest eine angehaengte Datei als Text. Unbekannte Typen, zu grosse und leere Dateien werden benannt, nie stillschweigend gekuerzt. */
export async function leseUnterlage(datei: File): Promise<Unterlage> {
  const e = endung(datei.name);
  if (!ENDUNGEN.includes(e)) return { fehler: 'typ' };
  if (datei.size > MAX_DATEI) return { fehler: 'gross' };
  try {
    if (TEXT_ENDUNGEN.includes(e)) { const text = await datei.text(); return text.trim() ? { text } : { fehler: 'leer' }; }
    const daten = new Uint8Array(await datei.arrayBuffer());
    if (e === 'docx') {
      const xml = await ausZip(daten, await wordHauptteil(daten)) ?? await ausZip(daten, 'word/document.xml');
      if (!xml) return { fehler: 'unlesbar' };
      const text = textAusWordXml(new TextDecoder().decode(xml));
      return text ? { text } : { fehler: 'leer' };
    }
    const pdf = await textAusPdf(daten);
    return pdf.text ? pdf : { fehler: 'leer' };
  } catch { return { fehler: 'unlesbar' }; }
}
