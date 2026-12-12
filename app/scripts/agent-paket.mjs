// Baut das Paket des deklarativen Agenten "Prozessanalyst" (Microsoft 365 Copilot) nach enterprise-agent/build/
// und prueft es gegen die dokumentierten Grenzen. Aufruf im Ordner app: node scripts/agent-paket.mjs
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join, relative } from 'node:path';
import { build } from 'esbuild';

const app = fileURLToPath(new URL('..', import.meta.url));
const quelle = join(app, '../enterprise-agent');
const ziel = join(quelle, 'build');
const paket = join(ziel, 'paket');
const fehler = [];
const pruefe = (ok, text) => { if (!ok) fehler.push(text); };
const lies = (p) => readFileSync(p, 'utf8');

rmSync(ziel, { recursive: true, force: true });
mkdirSync(paket, { recursive: true });
cpSync(join(quelle, 'appPackage'), paket, { recursive: true });
cpSync(join(quelle, 'skills'), join(paket, 'skills'), { recursive: true });

// Formatvorgaben und Pruefskript kommen aus der App: eine Quelle, keine zweite Fassung.
const ausgabe = join(paket, 'skills/ergebnis-ausgeben');
for (const f of ['ausgabeformat.md', 'analyseformat.md']) cpSync(join(app, 'prompts', f), join(ausgabe, f));
await build({ entryPoints: [join(app, 'scripts/pruefe-cli.mjs')], bundle: true, platform: 'node', format: 'esm', outfile: join(ausgabe, 'scripts/pruefe.mjs'), logLevel: 'warning' });

// Einstellungen des eigenen Mandanten (nicht im Repo): Ordner, Kennung, Organisation
const einstellungPfad = join(quelle, 'einstellungen.json');
const einstellung = existsSync(einstellungPfad) ? JSON.parse(lies(einstellungPfad)) : {};
const anweisungen = lies(join(quelle, 'anweisungen.md')).trim();
const agent = JSON.parse(lies(join(paket, 'declarativeAgent.json')));
agent.instructions = anweisungen;
const ordner = agent.capabilities.find((c) => c.name === 'OneDriveAndSharePoint');
if (einstellung.ordnerUrl) ordner.items_by_url = [{ url: einstellung.ordnerUrl }];
else {
  // Ohne Ordner bliebe die Faehigkeit auf alle Inhalte des Nutzers offen. Darum entfaellt sie dann ganz.
  agent.capabilities = agent.capabilities.filter((c) => c !== ordner);
  agent.conversation_starters = agent.conversation_starters.filter((s) => !s.depends_on);
}
writeFileSync(join(paket, 'declarativeAgent.json'), `${JSON.stringify(agent, null, 2)}\n`);
const manifest = JSON.parse(lies(join(paket, 'manifest.json')));
manifest.id = einstellung.appId ?? randomUUID();
manifest.developer.name = einstellung.organisation ?? 'Eigene Organisation';
for (const k of ['websiteUrl', 'privacyUrl', 'termsOfUseUrl']) if (einstellung[k]) manifest.developer[k] = einstellung[k];
writeFileSync(join(paket, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

// ---------- Grenzen laut Microsoft Learn (Manifest v1.9, Skills in deklarativen Agenten) ----------
pruefe(agent.version === 'v1.9', 'Manifestversion ist nicht v1.9');
pruefe(anweisungen.length <= 8000, `Anweisungen haben ${anweisungen.length} Zeichen, erlaubt sind 8000`);
pruefe(agent.name.length <= 30, 'Name ueber 30 Zeichen (Grenze im Agent Builder)');
pruefe(agent.description.length <= 1000, 'Beschreibung ueber 1000 Zeichen');
pruefe(agent.conversation_starters.length <= 12, 'mehr als 12 Gespraechseinstiege');
pruefe((agent.disclaimer?.text ?? '').length <= 500, 'Hinweistext ueber 500 Zeichen');
pruefe(agent.agent_skills.length <= 8, 'mehr als 8 Skills');
const ERLAUBT = /\.(json|xml|ya?ml|ini|config|utf8|docx?|docm|pdf|txt|rtf|md|pptx?|ppsm|xlsx?|xlsm|csv|tsv|html?|png|jpe?g|gif|bmp|log|py|js|mjs|cjs|ts|mts|sh|bash)$/;
let dateien = 0;
const gehe = (ordnerPfad, tiefe, wurzel) => {
  for (const name of readdirSync(ordnerPfad)) {
    const p = join(ordnerPfad, name);
    if (statSync(p).isDirectory()) { pruefe(tiefe < 3, `${relative(paket, p)}: Ordnertiefe ueber 3`); gehe(p, tiefe + 1, wurzel); }
    else { dateien++; pruefe(ERLAUBT.test(name), `${relative(paket, p)}: Dateityp in Skills nicht unterstuetzt`); }
  }
};
const skillNamen = [];
for (const { folder } of agent.agent_skills) {
  const pfad = join(paket, folder);
  const name = folder.split('/').pop();
  skillNamen.push(name);
  if (!existsSync(join(pfad, 'SKILL.md'))) { fehler.push(`${folder}: SKILL.md fehlt`); continue; }
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(lies(join(pfad, 'SKILL.md')));
  if (!m) { fehler.push(`${folder}: SKILL.md ohne Kopfbereich`); continue; }
  const kopf = Object.fromEntries(m[1].split('\n').map((z) => [z.slice(0, z.indexOf(':')).trim(), z.slice(z.indexOf(':') + 1).trim()]));
  pruefe(kopf.name === name, `${folder}: name im Kopfbereich (${kopf.name}) weicht vom Ordner ab`);
  pruefe(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) && name.length <= 64, `${folder}: Name nicht in Kleinbuchstaben mit Bindestrichen`);
  pruefe(kopf.description && kopf.description.length <= 1024, `${folder}: Beschreibung fehlt oder ist laenger als 1024 Zeichen`);
  pruefe(m[2].length < 20000, `${folder}: Anweisungen haben ${m[2].length} Zeichen, erlaubt sind unter 20000`);
  gehe(pfad, 1, pfad);
}
pruefe(dateien <= 350, `${dateien} Dateien in den Skills, erlaubt sind 350`);
// Jeder Skill, den die Anweisungen oder ein anderer Skill nennt, muss es geben
const texte = [anweisungen, ...skillNamen.map((n) => lies(join(paket, 'skills', n, 'SKILL.md')))].join('\n');
for (const [, n] of texte.matchAll(/Skill `([a-z-]+)`/g)) pruefe(skillNamen.includes(n), `Verweis auf unbekannten Skill ${n}`);
for (const n of skillNamen) pruefe(anweisungen.includes(`\`${n}\``), `Skill ${n} wird in den Anweisungen nicht genannt`);
for (const b of ['color.png', 'outline.png']) pruefe(existsSync(join(paket, b)), `${b} fehlt`);

// Das gebuendelte Pruefskript muss dasselbe sagen wie die Werkbank: Testfaelle gut, kaputte Datei schlecht.
const skript = join(ausgabe, 'scripts/pruefe.mjs');
const laeuft = (...args) => { try { return { code: 0, text: execFileSync('node', [skript, ...args], { encoding: 'utf8' }) }; } catch (e) { return { code: e.status, text: String(e.stdout) }; } };
const faelle = join(app, 'tests/faelle');
for (const f of readdirSync(faelle).filter((x) => x.endsWith('.md') && !x.includes('_analyse'))) {
  const e = laeuft(join(faelle, f));
  pruefe(e.code === 0 && e.text.includes('OK: Prozessbeschreibung'), `Pruefskript lehnt ${f} ab: ${e.text}`);
}
for (const f of readdirSync(faelle).filter((x) => x.endsWith('_analyse.md'))) {
  const e = laeuft(join(faelle, f), join(faelle, f.replace('_analyse', '')));
  pruefe(e.code === 0 && e.text.includes('OK: Analyse'), `Pruefskript lehnt ${f} ab: ${e.text}`);
}
const kaputt = join(ziel, 'kaputt.md');
writeFileSync(kaputt, '```json\n{"format":"prozess-json/1","name":"X","pools":[{"id":"a","name":"A"}],"schritte":[{"id":"s","typ":"start","lane":"a","weiter":["gibtsnicht"]}]}\n```\n');
const k = laeuft(kaputt);
pruefe(k.code === 1 && k.text.includes('FEHLER') && k.text.includes('NICHT OK'), `Pruefskript erkennt eine fehlerhafte Datei nicht: ${k.text}`);
rmSync(kaputt);

if (fehler.length) { console.error(fehler.map((f) => `  - ${f}`).join('\n')); process.exit(1); }

// ---------- Auslieferung: App-Paket (Agents Toolkit, Admin Center) und Einzelteile (Agent Builder) ----------
const zip = (ordnerPfad, datei) => execFileSync('zip', ['-r', '-q', '-X', datei, '.'], { cwd: ordnerPfad });
zip(paket, join(ziel, 'prozessanalyst-app.zip'));
const builder = join(ziel, 'agent-builder');
mkdirSync(builder);
for (const n of skillNamen) zip(join(paket, 'skills', n), join(builder, `${n}.zip`));
writeFileSync(join(builder, 'anweisungen.txt'), `${anweisungen}\n`);
writeFileSync(join(builder, 'beschreibung.txt'), `Name: ${agent.name}\n\nBeschreibung:\n${agent.description}\n\nGespraechseinstiege:\n${agent.conversation_starters.map((s) => `- ${s.title}: ${s.text}`).join('\n')}\n`);
const mb = statSync(join(ziel, 'prozessanalyst-app.zip')).size / 1048576;
if (mb > 10) { console.error(`App-Paket hat ${mb.toFixed(1)} MB, erlaubt sind 10`); process.exit(1); }
console.log(`Agentenpaket ok: ${anweisungen.length} von 8000 Zeichen Anweisungen, ${skillNamen.length} Skills, ${dateien} Dateien, ${(mb * 1024).toFixed(0)} KB`
  + `${einstellung.ordnerUrl ? '' : ' (ohne Ordnerzugriff: enterprise-agent/einstellungen.json fehlt)'}${einstellung.appId ? '' : ' (App-Kennung zufaellig: fuer eine Auslieferung appId festlegen)'}`);
