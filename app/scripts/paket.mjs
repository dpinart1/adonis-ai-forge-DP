// Baut das Auslieferungspaket nach paket/bpmn-werkbank-<version>.zip und probiert es an einem fremden Ort aus:
// ohne node_modules, einmal mit Python, einmal mit Node.js, dazu der MCP-Server. Aufruf im Ordner app: node scripts/paket.mjs
// Voraussetzung: dist/ und server/kern.mjs sind gebaut (npm run build).
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const app = fileURLToPath(new URL('..', import.meta.url));
const { version, dependencies } = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'));
const name = `bpmn-werkbank-${version}`;
const ziel = join(app, 'paket');
const ordner = join(ziel, name);
for (const noetig of ['dist/index.html', 'server/kern.mjs']) if (!existsSync(join(app, noetig))) { console.error(`${noetig} fehlt. Zuerst "npm run build" ausfuehren.`); process.exit(1); }

rmSync(ziel, { recursive: true, force: true });
mkdirSync(join(ordner, 'server'), { recursive: true });
cpSync(join(app, 'dist'), join(ordner, 'dist'), { recursive: true });
for (const f of ['server.mjs', 'server.py', 'kern.mjs', 'mcp.mjs', 'einrichten.mjs']) cpSync(join(app, 'server', f), join(ordner, 'server', f));
for (const f of ['start.command', 'start.bat', 'installieren.command', 'installieren.bat', 'home-einrichten.command', 'home-einrichten.bat', 'flow-einrichten.command', 'flow-einrichten.bat', 'werkbank.config.beispiel.json']) cpSync(join(app, f), join(ordner, f));
cpSync(join(app, 'docs/LIESMICH.md'), join(ordner, 'LIESMICH.md'));
cpSync(join(app, 'docs/FLOW.md'), join(ordner, 'FLOW.md'));
mkdirSync(join(ordner, 'formate'));
for (const f of ['ausgabeformat.md', 'analyseformat.md']) cpSync(join(app, 'prompts', f), join(ordner, 'formate', f));
writeFileSync(join(ordner, 'package.json'), `${JSON.stringify({ name: 'bpmn-werkbank', version, private: true, type: 'module' }, null, 2)}\n`);
const lizenzen = Object.keys(dependencies).map((d) => { const p = JSON.parse(readFileSync(join(app, 'node_modules', d, 'package.json'), 'utf8')); return `- ${d} ${p.version}: ${typeof p.license === 'string' ? p.license : 'siehe Projektseite'}`; });
writeFileSync(join(ordner, 'LIZENZEN.md'), `# Enthaltene Bibliotheken\n\nDas Paket enthaelt in dist/ gebuendelt:\n\n${lizenzen.join('\n')}\n\nbpmn-js steht unter der bpmn.io-Lizenz: Das bpmn.io-Zeichen im Diagramm muss sichtbar bleiben.\n`);

const zip = join(ziel, `${name}.zip`);
execFileSync('zip', ['-q', '-r', zip, name], { cwd: ziel });

// ---------- Probe an einem fremden Ort ----------
const probe = mkdtempSync(join(tmpdir(), 'werkbank-paket-'));
execFileSync('unzip', ['-q', zip, '-d', probe]);
const wurzel = join(probe, name);
const fehler = [];
const pruefe = (ok, text) => { if (!ok) fehler.push(text); };
pruefe(!existsSync(join(wurzel, 'node_modules')) && !existsSync(join(wurzel, 'werkbank.config.json')), 'Paket enthaelt node_modules oder eine Konfiguration');
pruefe((statSync(join(wurzel, 'start.command')).mode & 0o111) !== 0, 'start.command ist nicht ausfuehrbar');
// Installation in einen fremden Benutzerordner: Programm und Starter liegen dort, eine Konfiguration entsteht dabei nicht
{
  const heim = mkdtempSync(join(tmpdir(), 'werkbank-heim-'));
  mkdirSync(join(heim, 'Desktop'));
  try {
    execFileSync('bash', [join(wurzel, 'installieren.command')], { env: { PATH: process.env.PATH, HOME: heim }, stdio: 'pipe' });
    const ort = join(heim, 'Applications/BPMN-Werkbank');
    pruefe(existsSync(join(ort, 'dist/index.html')) && existsSync(join(ort, 'server/server.mjs')) && existsSync(join(ort, 'home-einrichten.command')), 'Installation unvollstaendig');
    pruefe(existsSync(join(heim, 'Desktop/BPMN-Werkbank.command')) && readFileSync(join(heim, 'Desktop/BPMN-Werkbank.command'), 'utf8').includes(join(ort, 'start.command')), 'Starter auf dem Schreibtisch fehlt');
    pruefe(!existsSync(join(heim, '.bpmn-werkbank')), 'Installation legt ungefragt eine Konfiguration an');
  } catch (f) { fehler.push(`Installation scheitert: ${String(f.stderr ?? f.message).slice(0, 200)}`); }
}
const text = (p) => readFileSync(join(wurzel, p), 'utf8');
pruefe(!/sk-[A-Za-z0-9]{8,}/.test(text('werkbank.config.beispiel.json')), 'Beispielkonfiguration enthaelt etwas, das wie ein Schluessel aussieht');

async function mitServer(befehl, argumente, port, tu) {
  const p = spawn(befehl, argumente, { cwd: wurzel, env: { PATH: process.env.PATH, PORT: String(port) } });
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
  pruefe(seite.ok && (await seite.text()).includes('BPMN-Werkbank') && (seite.headers.get('content-security-policy') ?? '').includes("connect-src 'self'"), 'Python: Startseite oder Sicherheitskopfzeile fehlt');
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
  const p = spawn('node', ['server/mcp.mjs'], { cwd: wurzel, env: { PATH: process.env.PATH } });
  let aus = '';
  const ende = setTimeout(() => { fehler.push('MCP antwortet nicht'); p.kill(); ok(); }, 8000);
  p.stdout.on('data', (d) => { aus += d; if (aus.includes('\n')) { clearTimeout(ende); pruefe(JSON.parse(aus.split('\n')[0]).result?.serverInfo?.name === 'bpmn-werkbank', 'MCP: initialize ohne Serverangabe'); p.kill(); ok(); } });
  p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'paket', version: '0' } } })}\n`);
});
rmSync(probe, { recursive: true, force: true });

if (fehler.length) { console.error(`Auslieferungspaket fehlerhaft:\n${fehler.map((f) => `  - ${f}`).join('\n')}`); process.exit(1); }
console.log(`Auslieferungspaket ok: paket/${name}.zip, ${Math.round(statSync(zip).size / 1024)} KB; Start ohne Installation geprueft mit Node.js und Python (${python}), MCP antwortet`);
