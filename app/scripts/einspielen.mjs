#!/usr/bin/env node
// Installiert die BPMN-Werkbank aus dem geklonten Repo: bauen, Paket zusammenstellen, in den Benutzerordner
// installieren, Start pruefen. Gedacht fuer die Installation von GitHub, auch durch einen Agenten (Computer Use).
//   node scripts/einspielen.mjs            -> Betriebsart enterprise (keine Verbindung nach aussen)
//   node scripts/einspielen.mjs --home     -> zusaetzlich Betriebsart home fuer DIESEN Rechner einrichten
//   node scripts/einspielen.mjs --flow     -> zusaetzlich Betriebsart flow fuer DIESEN Rechner einrichten
//   --ohne-bau                             -> vorhandenes dist/ verwenden (kein npm ci, kein Bau)
// Jede Stufe meldet "OK n/5 ..." oder "FEHLER n/5 ...". Die letzte Zeile beginnt mit "ERGEBNIS " und enthaelt JSON.
// Das Skript traegt nie einen Schluessel ein und startet die Werkbank nicht dauerhaft.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stelleZusammen } from './paket-inhalt.mjs';

const app = fileURLToPath(new URL('..', import.meta.url));
const schalter = new Set(process.argv.slice(2));
const unbekannt = [...schalter].filter((s) => !['--home', '--flow', '--ohne-bau'].includes(s));
const art = schalter.has('--home') ? 'home' : schalter.has('--flow') ? 'flow' : null;
const windows = process.platform === 'win32';
const ziel = windows ? join(process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'BPMN-Werkbank')
  : process.env.WERKBANK_ZIEL ?? join(homedir(), 'Applications', 'BPMN-Werkbank');
const port = Number(process.env.WERKBANK_PRUEFPORT) || 4789;
const ergebnis = { ok: false, version: null, ort: ziel, modus: null, konfigFehler: [], stufe: 0 };

function ende(stufe, text) {
  if (text) console.log(`FEHLER ${stufe}/5 ${text}`);
  console.log(`ERGEBNIS ${JSON.stringify(ergebnis)}`);
  process.exit(ergebnis.ok ? 0 : 1);
}
function lauf(stufe, befehl, argumente, optionen = {}) {
  const r = spawnSync(befehl, argumente, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...optionen });
  if (r.error || r.status !== 0) ende(stufe, `${befehl} ${argumente.join(' ')} scheitert: ${String(r.error?.message ?? r.stderr ?? r.stdout).trim().split('\n').slice(-4).join(' | ')}`);
  return r.stdout;
}
const fertig = (stufe, text) => { ergebnis.stufe = stufe; console.log(`OK ${stufe}/5 ${text}`); };

// 1 Voraussetzungen
if (unbekannt.length) ende(1, `unbekannter Schalter: ${unbekannt.join(' ')} (erlaubt: --home, --flow, --ohne-bau)`);
if (schalter.has('--home') && schalter.has('--flow')) ende(1, '--home und --flow schliessen sich aus');
if (Number(process.versions.node.split('.')[0]) < 20) ende(1, `Node.js 20 oder neuer noetig, gefunden: ${process.versions.node}`);
fertig(1, `Node.js ${process.versions.node}, Ziel ${ziel}`);

// 2 Bauen
if (schalter.has('--ohne-bau')) {
  if (!existsSync(join(app, 'dist/index.html')) || !existsSync(join(app, 'server/kern.mjs'))) ende(2, 'dist/ oder server/kern.mjs fehlt; ohne --ohne-bau aufrufen');
  fertig(2, 'vorhandener Bau verwendet');
} else {
  lauf(2, 'npm', ['ci', '--no-fund', '--no-audit'], { cwd: app, shell: windows });
  lauf(2, 'npm', ['run', 'build'], { cwd: app, shell: windows });
  fertig(2, 'Abhaengigkeiten geladen und gebaut');
}

// 3 Paket zusammenstellen und installieren (derselbe Weg wie beim Zip: installieren.command oder installieren.bat)
const lager = mkdtempSync(join(tmpdir(), 'werkbank-einspielen-'));
const ordner = join(lager, 'bpmn-werkbank');
try { ergebnis.version = stelleZusammen(app, ordner); } catch (f) { ende(3, `Paket laesst sich nicht zusammenstellen: ${f.message}`); }
if (windows) lauf(3, 'cmd', ['/c', join(ordner, 'installieren.bat')]);
else lauf(3, 'bash', [join(ordner, 'installieren.command')]);
rmSync(lager, { recursive: true, force: true });
if (!existsSync(join(ziel, 'dist/index.html')) || !existsSync(join(ziel, 'server/server.mjs'))) ende(3, `Installation unvollstaendig in ${ziel}`);
fertig(3, `Version ${ergebnis.version} installiert`);

// 4 Betriebsart einrichten (nur auf Wunsch; legt die Konfiguration fuer diesen Rechner an, ueberschreibt nichts)
if (art) {
  const aus = lauf(4, process.execPath, [join(ziel, 'server/einrichten.mjs'), ...(art === 'flow' ? ['flow'] : [])]);
  fertig(4, `Einrichtung ${art}: ${aus.trim().split('\n')[0]}`);
} else fertig(4, 'keine Betriebsart eingerichtet (enterprise)');

// 5 Start pruefen: Server auf einem Pruefport starten, Status lesen, wieder beenden
const server = spawn(process.execPath, [join(ziel, 'server/server.mjs')], { cwd: ziel, env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
let status = null, grund = '';
try {
  await new Promise((ok, nein) => {
    const uhr = setTimeout(() => nein(new Error('Server meldet sich nicht innerhalb von 15 Sekunden')), 15000);
    server.stdout.on('data', (d) => { if (String(d).includes('laeuft')) { clearTimeout(uhr); ok(); } });
    server.stderr.on('data', (d) => { grund += d; });
    server.on('exit', (c) => { clearTimeout(uhr); nein(new Error(`Server endet mit ${c}: ${grund.trim().split('\n').slice(-2).join(' | ')}`)); });
  });
  status = await (await fetch(`http://127.0.0.1:${port}/api/status`)).json();
  const seite = await fetch(`http://127.0.0.1:${port}/`);
  if (!seite.ok || !(await seite.text()).includes('BPMN-Werkbank')) throw new Error('Startseite fehlt');
} catch (f) { server.kill(); ende(5, `${f.message} (Port ${port}; anderer Port ueber WERKBANK_PRUEFPORT)`); }
server.kill();
ergebnis.modus = status.modus; ergebnis.konfigFehler = status.konfigFehler ?? [];
if (status.version !== ergebnis.version) ende(5, `Server meldet Version ${status.version}, erwartet ${ergebnis.version}`);
if (art && status.modus !== art) {
  console.log(`HINWEIS Betriebsart ist ${status.modus}, nicht ${art}: ${ergebnis.konfigFehler.join(' | ') || 'Konfiguration unvollstaendig'}`);
}
ergebnis.ok = true;
fertig(5, `Server startet, Betriebsart ${status.modus}`);
console.log(`Start: ${windows ? join(ziel, 'start.bat') : join(ziel, 'start.command')} (oeffnet http://127.0.0.1:4780)`);
ende(5);
