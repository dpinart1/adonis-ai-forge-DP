// Pruefung fuer die Kommandozeile; wird fuer den Agenten zu einer einzelnen Datei gebuendelt (scripts/agent-paket.mjs).
// Dieselbe Pruefung wie in der Werkbank, damit ein Ergebnis schon beim Agenten auffaellt und nicht erst beim Nutzer.
//   node pruefe.mjs <prozess.md|.json>
//   node pruefe.mjs <analyse.md|.json> <ist-prozess.md|.json>
import { readFileSync } from 'node:fs';
import { leseText, pruefe } from '../src/prozess.ts';
import { istAnalyse, pruefeAnalyse } from '../src/analyse.ts';
import de from '../src/i18n/de.json';

const satz = (b) => (de.pruef[b.code] ?? b.code).replace(/\{(\w+)\}/g, (_, k) => b.werte[k] ?? `{${k}}`);
const fehler = [];
const hinweise = [];
const nimm = (befunde, alsFehler = () => false) => { for (const b of befunde) (b.art === 'fehler' || alsFehler(b) ? fehler : hinweise).push(satz(b)); };
const lies = (pfad) => {
  const gelesen = leseText(readFileSync(pfad, 'utf8'));
  if (!('roh' in gelesen)) { fehler.push(`${pfad}: ${satz(gelesen)}`); return null; }
  return gelesen.roh;
};

const [datei, istDatei] = process.argv.slice(2);
if (!datei) { console.error('Aufruf: node pruefe.mjs <datei> [ist-prozess bei einer Analyse]'); process.exit(2); }
const roh = lies(datei);
let art = 'Prozessbeschreibung';
let umfang = '';
if (roh && istAnalyse(roh)) {
  art = 'Analyse';
  if (!istDatei) fehler.push('Eine Analyse wird gegen ihren Ist-Prozess geprueft. Aufruf: node pruefe.mjs <analyse> <ist-prozess>');
  else {
    const istRoh = lies(istDatei);
    const ist = istRoh ? pruefe(istRoh) : null;
    if (ist && !ist.prozess) fehler.push(`Der Ist-Prozess ${istDatei} ist selbst fehlerhaft: ${ist.befunde.filter((b) => b.art === 'fehler').map(satz).join(' ')}`);
    if (ist?.prozess) {
      // Fuer den Agenten sind auch die Abweichungen Fehler, ueber die die Werkbank nur hinweist: Er kann sie beheben.
      const e = pruefeAnalyse(roh, ist.prozess);
      nimm(e.befunde, (b) => b.code !== 'analyse_anderer_prozess');
      if (e.analyse) umfang = `${e.analyse.bewertung.length} Bewertungen, ${e.analyse.befunde.length} Befunde, ${e.analyse.massnahmen.length} Massnahmen, Soll-Prozess ${e.analyse.soll ? 'vorhanden' : 'fehlt'}`;
    }
  }
} else if (roh) {
  const e = pruefe(roh);
  nimm(e.befunde);
  if (e.prozess) umfang = `${e.prozess.pools.length} Pools, ${e.prozess.schritte.length} Schritte, ${e.prozess.nachrichten.length} Nachrichten`;
}
for (const f of fehler) console.log(`FEHLER: ${f}`);
for (const h of hinweise) console.log(`HINWEIS: ${h}`);
console.log(fehler.length ? `NICHT OK: ${art} mit ${fehler.length} Fehlern. Beheben und erneut pruefen.` : `OK: ${art} (${umfang})${hinweise.length ? `, ${hinweise.length} Hinweise` : ''}`);
process.exit(fehler.length ? 1 : 0);
