// Buendelt den Rechenkern (Pruefung, Generator, Kennzahlen, Steckbrief) zu server/kern.mjs fuer Server und MCP.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

export async function baueKern() {
  const pfad = (p) => fileURLToPath(new URL(p, import.meta.url));
  await build({
    entryPoints: [pfad('../server/kern-quelle.mjs')], outfile: pfad('../server/kern.mjs'), bundle: true, format: 'esm', platform: 'node',
    loader: { '.md': 'text' }, logLevel: 'warning', banner: { js: '// Erzeugt von scripts/kern-bau.mjs. Nicht von Hand aendern.' },
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await baueKern();
