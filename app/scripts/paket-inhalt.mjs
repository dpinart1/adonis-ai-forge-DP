// Stellt den Inhalt des Auslieferungspakets in einem Ordner zusammen. Genutzt von paket.mjs (Zip mit Probe) und
// einspielen.mjs (Installation aus dem geklonten Repo). Voraussetzung: dist/ und server/kern.mjs sind gebaut.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function stelleZusammen(app, ordner) {
  const { version, dependencies } = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'));
  mkdirSync(join(ordner, 'server'), { recursive: true });
  cpSync(join(app, 'dist'), join(ordner, 'dist'), { recursive: true });
  for (const f of ['server.mjs', 'server.py', 'kern.mjs', 'mcp.mjs', 'einrichten.mjs']) cpSync(join(app, 'server', f), join(ordner, 'server', f));
  for (const f of ['start.command', 'start.bat', 'installieren.command', 'installieren.bat', 'home-einrichten.command', 'home-einrichten.bat', 'flow-einrichten.command', 'flow-einrichten.bat', 'werkbank.config.beispiel.json']) cpSync(join(app, f), join(ordner, f));
  cpSync(join(app, 'docs/LIESMICH.md'), join(ordner, 'LIESMICH.md'));
  for (const f of ['FLOW.md', 'INSTALLATION.md', 'ARCHITEKTUR.md']) cpSync(join(app, 'docs', f), join(ordner, f));
  mkdirSync(join(ordner, 'formate'));
  for (const f of ['ausgabeformat.md', 'analyseformat.md']) cpSync(join(app, 'prompts', f), join(ordner, 'formate', f));
  writeFileSync(join(ordner, 'package.json'), `${JSON.stringify({ name: 'bpmn-werkbank', version, private: true, type: 'module' }, null, 2)}\n`);
  const lizenzen = Object.keys(dependencies).map((d) => { const p = JSON.parse(readFileSync(join(app, 'node_modules', d, 'package.json'), 'utf8')); return `- ${d} ${p.version}: ${typeof p.license === 'string' ? p.license : 'siehe Projektseite'}`; });
  writeFileSync(join(ordner, 'LIZENZEN.md'), `# Enthaltene Bibliotheken\n\nDas Paket enthaelt in dist/ gebuendelt:\n\n${lizenzen.join('\n')}\n\nbpmn-js steht unter der bpmn.io-Lizenz: Das bpmn.io-Zeichen im Diagramm muss sichtbar bleiben.\n`);
  return version;
}
