#!/usr/bin/env node
// Richtet fuer DIESEN Rechner eine Betriebsart mit Sprachmodell ein: legt die Konfiguration im Benutzerordner an und
// traegt den Rechnernamen ein. Ueberschreibt nichts. Ohne diese Datei bleibt die Werkbank in der Betriebsart enterprise.
//   node server/einrichten.mjs         -> home: eigenes Modell (lokal oder OpenRouter)
//   node server/einrichten.mjs flow    -> flow: Firmen-KI ueber einen Power-Automate-Flow
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { KONFIG_BENUTZER, KONFIG_PROGRAMM, rechnerName } from './server.mjs';

const art = process.argv[2] === 'flow' ? 'flow' : 'home';
const ziel = process.env.WERKBANK_CONFIG ?? KONFIG_BENUTZER;
// Fruehere Versionen legten die Konfiguration in den Programmordner. Sie zieht in den Benutzerordner um und wird
// fuer diesen Rechner ausgestellt; die alte Datei bleibt als .alt liegen.
const alt = !process.env.WERKBANK_CONFIG && !existsSync(ziel) && existsSync(KONFIG_PROGRAMM) ? KONFIG_PROGRAMM : null;
let uebernommen = null;
if (alt) {
  try { const roh = JSON.parse(readFileSync(alt, 'utf8').replace(/^\uFEFF/, '')); if (roh && typeof roh === 'object' && !Array.isArray(roh)) uebernommen = roh; } catch { /* unlesbar: neu anlegen */ }
  renameSync(alt, `${alt}.alt`);
  console.log(`Aeltere Konfiguration im Programmordner gefunden und stillgelegt:\n  ${alt}.alt`);
}
if (uebernommen) {
  mkdirSync(dirname(ziel), { recursive: true });
  const inhalt = { ...uebernommen, modus: art, rechner: rechnerName() };
  writeFileSync(ziel, `${JSON.stringify(inhalt, null, 2)}\n`, { mode: 0o600 });
  console.log(`Ihre Einstellungen wurden uebernommen und fuer den Rechner "${inhalt.rechner}" ausgestellt (Betriebsart ${art}):\n  ${ziel}`);
} else if (existsSync(ziel)) {
  // Eine Konfiguration aus der Zeit vor der Rechnerbindung (etwa vom Installer uebernommen) bekommt sie hier, die
  // Einstellungen bleiben. Eine Bindung an einen anderen Rechner wird nicht umgeschrieben.
  let da = null;
  try { const roh = JSON.parse(readFileSync(ziel, 'utf8').replace(/^\uFEFF/, '')); if (roh && typeof roh === 'object' && !Array.isArray(roh)) da = roh; } catch { /* unlesbar: nicht anfassen */ }
  if (da && !String(da.rechner ?? '').trim()) {
    const inhalt = { ...da, modus: String(da.modus ?? '').trim() || art, rechner: rechnerName() };
    writeFileSync(ziel, `${JSON.stringify(inhalt, null, 2)}\n`, { mode: 0o600 });
    console.log(`Die vorhandene Konfiguration wurde fuer den Rechner "${inhalt.rechner}" ausgestellt, Ihre Einstellungen bleiben (Betriebsart ${inhalt.modus}):\n  ${ziel}`);
    if (inhalt.modus !== art) console.log(`Fuer die Betriebsart ${art} dort "modus": "${art}" eintragen.`);
  } else {
    console.log(`Es gibt schon eine Konfiguration, sie bleibt unveraendert:\n  ${ziel}`);
    if (da && String(da.rechner).trim()) console.log(`Sie ist fuer den Rechner "${da.rechner}" ausgestellt; dieser Rechner heisst "${rechnerName()}".`);
    console.log(`Fuer die Betriebsart ${art} dort "modus": "${art}" eintragen (Vorlage: werkbank.config.beispiel.json).`);
  }
} else {
  mkdirSync(dirname(ziel), { recursive: true });
  const inhalt = art === 'flow'
    ? { modus: 'flow', rechner: rechnerName(), flow: { adresse: '' } }
    : { modus: 'home', rechner: rechnerName(), modell: { adresse: 'http://127.0.0.1:11434/v1', name: '', schluessel: '' }, n8n: { webhook: '' } };
  writeFileSync(ziel, `${JSON.stringify(inhalt, null, 2)}\n`, { mode: 0o600 });
  console.log(`Betriebsart ${art} eingerichtet fuer den Rechner "${inhalt.rechner}":\n  ${ziel}`);
  if (art === 'flow') {
    console.log('Trage bei "adresse" die Adresse des Flows ein (Ausloeser "Beim Empfang einer HTTP-Anforderung", beginnt mit https).');
    console.log('Die Adresse enthaelt den Zugangsschluessel des Flows: nicht weitergeben. Aufbau des Flows: FLOW.md');
  } else {
    console.log('Vorgabe ist ein lokales Modell ueber Ollama. Fuer OpenRouter in der Datei eintragen:');
    console.log('  "adresse": "https://openrouter.ai/api/v1", "name": "<anbieter/modell>", "schluessel": "<dein Schluessel>"');
  }
}
console.log('Danach die Werkbank neu starten.');
