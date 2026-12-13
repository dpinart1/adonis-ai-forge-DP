// Baut das Auslieferungspaket nach paket/pavo-<version>.zip und probiert es an einem fremden Ort aus:
// ohne node_modules, einmal mit Python, einmal mit Node.js, dazu der MCP-Server. Aufruf im Ordner app: node scripts/paket.mjs
// Voraussetzung: dist/ und server/kern.mjs sind gebaut (npm run build).
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { stelleZusammen } from './paket-inhalt.mjs';

const app = fileURLToPath(new URL('..', import.meta.url));
const { version, dependencies } = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'));
const name = `pavo-${version}`;
const ziel = join(app, 'paket');
const ordner = join(ziel, name);
for (const noetig of ['dist/index.html', 'server/kern.mjs']) if (!existsSync(join(app, noetig))) { console.error(`${noetig} fehlt. Zuerst "npm run build" ausfuehren.`); process.exit(1); }

rmSync(ziel, { recursive: true, force: true });
stelleZusammen(app, ordner);

const zip = join(ziel, `${name}.zip`);
execFileSync('zip', ['-q', '-r', zip, name], { cwd: ziel });

// ---------- Probe an einem fremden Ort ----------
const probe = mkdtempSync(join(tmpdir(), 'pavo-paket-'));
execFileSync('unzip', ['-q', zip, '-d', probe]);
const wurzel = join(probe, name);
const fehler = [];
const pruefe = (ok, text) => { if (!ok) fehler.push(text); };
pruefe(!existsSync(join(wurzel, 'node_modules')) && !existsSync(join(wurzel, 'pavo.config.json')), 'Paket enthaelt node_modules oder eine Konfiguration');
pruefe((statSync(join(wurzel, 'start.command')).mode & 0o111) !== 0, 'start.command ist nicht ausfuehrbar');
// Installation in einen fremden Benutzerordner: Programm und Starter liegen dort, eine Konfiguration entsteht dabei nicht
{
  const heim = mkdtempSync(join(tmpdir(), 'pavo-heim-'));
  mkdirSync(join(heim, 'Desktop'));
  try {
    execFileSync('bash', [join(wurzel, 'installieren.command')], { env: { PATH: process.env.PATH, HOME: heim }, stdio: 'pipe' });
    const ort = join(heim, 'Applications/PAVO');
    pruefe(existsSync(join(ort, 'dist/index.html')) && existsSync(join(ort, 'server/server.mjs')) && existsSync(join(ort, 'home-einrichten.command')), 'Installation unvollstaendig');
    pruefe(existsSync(join(heim, 'Desktop/PAVO.command')) && readFileSync(join(heim, 'Desktop/PAVO.command'), 'utf8').includes(join(ort, 'start.command')), 'Starter auf dem Schreibtisch fehlt');
    pruefe(!existsSync(join(heim, '.pavo')), 'Installation legt ungefragt eine Konfiguration an');
  } catch (f) { fehler.push(`Installation scheitert: ${String(f.stderr ?? f.message).slice(0, 200)}`); }
}
const text = (p) => readFileSync(join(wurzel, p), 'utf8');
pruefe(!/sk-[A-Za-z0-9]{8,}/.test(text('pavo.config.beispiel.json')), 'Beispielkonfiguration enthaelt etwas, das wie ein Schluessel aussieht');

// Der Start wird mit leerem Benutzerordner geprueft: eine Konfiguration auf dem Baurechner darf das Ergebnis nicht faerben
const leer = mkdtempSync(join(tmpdir(), 'pavo-leer-'));
async function mitServer(befehl, argumente, port, tu) {
  const p = spawn(befehl, argumente, { cwd: wurzel, env: { PATH: process.env.PATH, PORT: String(port), HOME: leer, USERPROFILE: leer } });
  try {
    let uhr;
    try { await new Promise((ok, nein) => { p.stdout.on('data', (d) => String(d).includes('laeuft') && ok()); p.on('exit', (c) => nein(new Error(`${befehl} endet mit ${c}`))); uhr = setTimeout(() => nein(new Error(`${befehl} startet nicht`)), 10000); }); } finally { clearTimeout(uhr); }
    await tu(`http://127.0.0.1:${port}`);
  } catch (f) { fehler.push(String(f.message ?? f)); } finally { p.kill(); }
}
const beispiel = readFileSync(join(app, 'tests/faelle/wohngeld_beantragen.md'), 'utf8');
let python = 'ausgelassen (python3 fehlt)';
try { execFileSync('python3', ['--version']); python = 'ok'; } catch { /* bleibt ausgelassen */ }
if (python === 'ok') await mitServer('python3', ['server/server.py'], 4797, async (b) => {
  const seite = await fetch(b);
  pruefe(seite.ok && (await seite.text()).includes('PAVO') && (seite.headers.get('content-security-policy') ?? '').includes("connect-src 'self'"), 'Python: Startseite oder Sicherheitskopfzeile fehlt');
  pruefe((await (await fetch(`${b}/api/status`)).json()).modus === 'enterprise', 'Python: Status nicht enterprise');
});
await mitServer('node', ['server/server.mjs'], 4798, async (b) => {
  pruefe((await fetch(b)).ok, 'Node: Startseite fehlt');
  const s = await (await fetch(`${b}/api/status`)).json();
  pruefe(s.modus === 'enterprise' && s.api === true && s.version === version, `Node: Status unerwartet (${JSON.stringify(s)})`);
  const r = await fetch(`${b}/api/bpmn`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: beispiel }) });
  pruefe(r.ok && (await r.json()).bpmn.includes('<bpmn:definitions'), 'Node: lokale Schnittstelle erzeugt kein BPMN');
});
await new Promise((ok) => {
  const p = spawn('node', ['server/mcp.mjs'], { cwd: wurzel, env: { PATH: process.env.PATH, HOME: leer, USERPROFILE: leer } });
  let aus = '';
  const ende = setTimeout(() => { fehler.push('MCP antwortet nicht'); p.kill(); ok(); }, 8000);
  p.stdout.on('data', (d) => { aus += d; if (aus.includes('\n')) { clearTimeout(ende); pruefe(JSON.parse(aus.split('\n')[0]).result?.serverInfo?.name === 'pavo', 'MCP: initialize ohne Serverangabe'); p.kill(); ok(); } });
  p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'paket', version: '0' } } })}\n`);
});
rmSync(probe, { recursive: true, force: true });

if (fehler.length) { console.error(`Auslieferungspaket fehlerhaft:\n${fehler.map((f) => `  - ${f}`).join('\n')}`); process.exit(1); }
console.log(`Auslieferungspaket ok: paket/${name}.zip, ${Math.round(statSync(zip).size / 1024)} KB; Start ohne Installation geprueft mit Node.js und Python (${python}), MCP antwortet`);
