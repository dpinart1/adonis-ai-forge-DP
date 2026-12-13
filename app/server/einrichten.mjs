#!/usr/bin/env node
// Richtet die Betriebsart home fuer DIESEN Rechner ein: legt die Konfiguration im Benutzerordner an und traegt den
// Rechnernamen ein. Ueberschreibt nichts. Auf einem Rechner ohne diese Datei bleibt die Werkbank in der Betriebsart enterprise.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { KONFIG_BENUTZER, rechnerName } from './server.mjs';

const ziel = process.env.WERKBANK_CONFIG ?? KONFIG_BENUTZER;
if (existsSync(ziel)) {
  console.log(`Es gibt schon eine Konfiguration, sie bleibt unveraendert:\n  ${ziel}`);
} else {
  mkdirSync(dirname(ziel), { recursive: true });
  const inhalt = { modus: 'home', rechner: rechnerName(), modell: { adresse: 'http://127.0.0.1:11434/v1', name: '', schluessel: '' }, n8n: { webhook: '' } };
  writeFileSync(ziel, `${JSON.stringify(inhalt, null, 2)}\n`, { mode: 0o600 });
  console.log(`Betriebsart home eingerichtet fuer den Rechner "${inhalt.rechner}":\n  ${ziel}`);
  console.log('Vorgabe ist ein lokales Modell ueber Ollama. Fuer OpenRouter in der Datei eintragen:');
  console.log('  "adresse": "https://openrouter.ai/api/v1", "name": "<anbieter/modell>", "schluessel": "<dein Schluessel>"');
}
console.log('Danach die Werkbank neu starten.');
