// Lokaler Server der BPMN-Werkbank: liefert das gebaute Paket aus dist/ aus. Keine Abhaengigkeiten.
// Bindet ausschliesslich an 127.0.0.1; die Sicherheitskopfzeilen verbieten dem Browser jede Verbindung nach aussen.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const TYPEN = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2',
};
export const KOPFZEILEN = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

export function starte(port = 4780) {
  const server = createServer(async (anfrage, antwort) => {
    const sende = (status, typ, inhalt) => { antwort.writeHead(status, { ...KOPFZEILEN, 'Content-Type': typ }); antwort.end(inhalt); };
    if (anfrage.method !== 'GET' && anfrage.method !== 'HEAD') return sende(405, 'text/plain; charset=utf-8', 'Nur GET');
    let pfad;
    try { pfad = decodeURIComponent(new URL(anfrage.url, 'http://lokal').pathname); } catch { return sende(400, 'text/plain; charset=utf-8', 'Ungueltige Adresse'); }
    const datei = resolve(join(WURZEL, pfad === '/' ? 'index.html' : pfad));
    if (datei !== WURZEL && !datei.startsWith(WURZEL + sep)) return sende(403, 'text/plain; charset=utf-8', 'Gesperrt');
    try {
      const inhalt = await readFile(datei);
      sende(200, TYPEN[extname(datei)] ?? 'application/octet-stream', anfrage.method === 'HEAD' ? undefined : inhalt);
    } catch { sende(404, 'text/plain; charset=utf-8', 'Nicht gefunden'); }
  });
  return new Promise((ok, fehler) => {
    server.once('error', fehler);
    server.listen(port, '127.0.0.1', () => ok(server));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4780);
  if (!existsSync(join(WURZEL, 'index.html'))) {
    console.error('dist/ fehlt. Bitte zuerst im Ordner app "npm install" und "npm run build" ausfuehren.');
    process.exit(1);
  }
  starte(port).then(
    () => console.log(`BPMN-Werkbank laeuft: http://127.0.0.1:${port}  (Beenden mit Strg+C)`),
    (f) => { console.error(f.code === 'EADDRINUSE' ? `Port ${port} ist belegt. Anderen Port waehlen: PORT=4781` : String(f)); process.exit(1); },
  );
}
