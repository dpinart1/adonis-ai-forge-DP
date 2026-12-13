// Modellierungsregeln, die sich ohne Sprachmodell pruefen lassen. Herkunft: Modellierungsleitfaden und Review-Kriterien
// des Ausgangsprojekts, reduziert auf das, was fuer Standard-BPMN gilt. Ergebnis sind Hinweise, nie Fehler.
import type { Befund, Prozess } from './prozess';

/** Regeln, deren Verletzung eine Nachbesserung verlangt; alle anderen sind Empfehlungen. */
export const WARNUNGEN = new Set(['regel_platzhalter', 'regel_personendaten', 'regel_parallel_offen', 'regel_zu_viele_wege', 'bedingung_fehlt', 'schritt_ohne_name', 'regel_name_doppelt']);
export type Qualitaet = 'bestanden' | 'hinweise' | 'nachbessern';
export const qualitaet = (befunde: Befund[]): Qualitaet =>
  befunde.some((b) => WARNUNGEN.has(b.code)) ? 'nachbessern' : befunde.length ? 'hinweise' : 'bestanden';

const PLATZHALTER = /^(task|aufgabe|schritt|step|activity|aktivit(ae|ä)t|neuer schritt|new step|todo)\s*\d*$/i;
const BEKANNT = new Set(['IT', 'PDF', 'ID', 'OK', 'EU', 'ERP', 'CRM', 'SAP', 'API', 'KPI', 'BPMN']);
const PERSONENDATEN: [string, RegExp][] = [
  ['E-Mail-Adresse', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/],
  ['IBAN', /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}\b/],
  ['Telefonnummer', /(?:\+\d{2}|\b0\d{2,4})[ /-]?\d{3,}[ /-]?\d{2,}/],
];

export function pruefeRegeln(p: Prozess): Befund[] {
  const befunde: Befund[] = [];
  const melde = (code: string, werte: Record<string, string> = {}) => { befunde.push({ art: 'hinweis', code, werte }); };
  const ein = new Map<string, number>();
  for (const s of p.schritte) for (const k of s.weiter) ein.set(k.zu, (ein.get(k.zu) ?? 0) + 1);
  const nachId = new Map(p.schritte.map((s) => [s.id, s]));

  const gesehen = new Map<string, string>();
  for (const s of p.schritte) {
    const name = s.name.trim();
    if (name && PLATZHALTER.test(name)) melde('regel_platzhalter', { schritt: s.id, name });
    if (s.typ === 'aufgabe' && name && !/\s/.test(name)) melde('regel_ein_wort', { schritt: s.id, name });
    if (s.typ === 'entscheidung' && s.weiter.length > 1 && name && !name.endsWith('?')) melde('regel_frage', { schritt: s.id, name });
    if (s.typ === 'entscheidung' && s.weiter.length > 5) melde('regel_zu_viele_wege', { schritt: s.id, anzahl: String(s.weiter.length) });
    if (s.typ === 'entscheidung' && s.weiter.length > 1)
      for (const k of s.weiter) { const z = nachId.get(k.zu); if (z?.typ === 'entscheidung' && z.weiter.length > 1) melde('regel_kette', { schritt: s.id, ziel: z.id }); }
    if (s.typ === 'aufgabe' && s.beschreibung && s.beschreibung.trim().toLowerCase() === name.toLowerCase()) melde('regel_beschreibung_gleich', { schritt: s.id });
    if (s.typ !== 'parallel' && s.typ !== 'entscheidung' && name) {
      const schluessel = `${s.pool}|${s.typ}|${name.toLowerCase()}`;
      const erster = gesehen.get(schluessel);
      if (erster) melde('regel_name_doppelt', { schritt: s.id, name, anderer: erster }); else gesehen.set(schluessel, s.id);
    }
    const kurz = (name.match(/\b[A-ZÄÖÜ]{2,6}\b/g) ?? []).filter((a) => !BEKANNT.has(a) && !s.beschreibung.includes(`${a} (`) && !new RegExp(`\\(${a}\\)`).test(s.beschreibung));
    if (kurz.length) melde('regel_abkuerzung', { schritt: s.id, kurz: [...new Set(kurz)].join(', ') });
    const texte = [name, s.beschreibung, ...Object.values(s.merkmale)].join('\n');
    // Jede Fundstelle zaehlt nur fuer eine Art: die Ziffernbloecke einer IBAN sind keine Telefonnummer.
    let rest = texte;
    for (const [art, muster] of PERSONENDATEN) if (muster.test(rest)) { melde('regel_personendaten', { schritt: s.id, art }); rest = rest.replace(new RegExp(muster, 'g'), ' '); }
  }
  for (const pool of p.pools) {
    const eigene = p.schritte.filter((s) => s.pool === pool.id && s.typ === 'parallel');
    const teilt = eigene.filter((s) => s.weiter.length > 1).length, fuehrt = eigene.filter((s) => (ein.get(s.id) ?? 0) > 1).length;
    if (teilt !== fuehrt) melde('regel_parallel_offen', { pool: pool.name, teilt: String(teilt), fuehrt: String(fuehrt) });
  }
  const aufgaben = p.schritte.filter((s) => s.typ === 'aufgabe').length;
  if (aufgaben > 30) melde('regel_gross', { anzahl: String(aufgaben) });
  if (!p.zusammenfassung) melde('regel_ohne_zweck');
  return befunde;
}
