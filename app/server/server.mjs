// Lokaler Server von PAVO. Keine Abhaengigkeiten.
// - liefert das gebaute Paket aus dist/ aus, ausschliesslich an 127.0.0.1
// - lokale Schnittstelle /api/pruefen, /api/bpmn, /api/steckbrief (beide Betriebsarten, verlaesst den Rechner nie)
// - nur in der Betriebsart "home" (pavo.config.json): Sprachmodell (/api/chat, /api/modelle) und n8n (/api/n8n)
// Der Browser spricht immer nur mit diesem Server; Schluessel bleiben in der Konfigurationsdatei.
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { homedir, hostname } from 'node:os';

const APP = resolve(fileURLToPath(new URL('..', import.meta.url)));
const WURZEL = join(APP, 'dist');
const TYPEN = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2',
};
export const KOPFZEILEN = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};
const GRENZE = 2 * 1024 * 1024;
/** Laengste Wartezeit auf einen Flow. Power Automate beantwortet eine wartende Anfrage hoechstens 120 Sekunden lang. */
const FLOW_ZEIT = (() => { const z = Number(process.env.PAVO_FLOW_ZEIT || process.env.WERKBANK_FLOW_ZEIT || 130000); return Number.isFinite(z) && z > 0 ? z : 130000; })();
const VERSION = (() => { try { return JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8')).version; } catch { return ''; } })();

export const istLokal = (hostname) => hostname === 'localhost' || hostname === '[::1]' || /^127(\.\d{1,3}){3}$/.test(hostname);
function adresse(wert, was, fehler) {
  if (!wert) return null;
  let u;
  try { u = new URL(String(wert)); } catch { fehler.push(`${was}: keine gueltige Adresse`); return null; }
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && istLokal(u.hostname))) { fehler.push(`${was}: ausserhalb dieses Rechners ist nur https erlaubt`); return null; }
  if (u.username || u.password) { fehler.push(`${was}: Zugangsdaten gehoeren nicht in die Adresse`); return null; }
  return u;
}

/** Ablage der Konfiguration im Benutzerordner: ueberlebt ein Update und liegt nie im Paket. */
export const KONFIG_BENUTZER = join(homedir(), '.pavo', 'pavo.config.json');
/** Rechnername ohne Domaenenteil, klein geschrieben. */
export const rechnerName = (name = hostname()) => String(name).trim().toLowerCase().split('.')[0];
/** Fruehere Ablage neben den Startdateien. Sie wird noch gelesen, wenn es keine Datei im Benutzerordner gibt. */
export const KONFIG_PROGRAMM = join(APP, 'pavo.config.json');
/** Ablagen aus der Zeit vor der Umbenennung in PAVO (bis 0.9.4 "BPMN-Werkbank"). Sie werden weiter gelesen, damit ein
 *  Update nichts abschaltet; einrichten.mjs und die Installation ziehen sie nach KONFIG_BENUTZER um. */
export const KONFIG_ALT = [join(homedir(), '.bpmn-werkbank', 'werkbank.config.json'), KONFIG_PROGRAMM, join(APP, 'werkbank.config.json')];
export const konfigUmgebung = () => process.env.PAVO_CONFIG ?? process.env.WERKBANK_CONFIG;
const konfigPfad = () => konfigUmgebung()
  ?? [KONFIG_BENUTZER, ...KONFIG_ALT].find((p) => existsSync(p)) ?? KONFIG_BENUTZER;

/** Liest pavo.config.json. Die Betriebsart home gilt nur, wenn die Datei "modus": "home" traegt UND fuer genau
 *  diesen Rechner ausgestellt ist ("rechner"). In jedem anderen Fall: enterprise, ohne jede Aussenverbindung.
 *  Eine auf einen anderen Rechner kopierte Konfiguration schaltet dort also nichts frei. */
export function ladeKonfig(pfad = konfigPfad(), dieserRechner = rechnerName()) {
  const fehler = [];
  let roh = {};
  if (existsSync(pfad)) {
    try { roh = JSON.parse(readFileSync(pfad, 'utf8').replace(/^﻿/, '')); } catch (f) {
      // Die Meldung des Parsers kann Dateiinhalt zitieren (auch Teile des Schluessels) und geht deshalb nie an den Browser.
      const stelle = /position (\d+)/.exec(String(f?.message))?.[1];
      fehler.push(`pavo.config.json ist kein gueltiges JSON${stelle ? ` (Zeichen ${stelle})` : ''}`);
    }
  }
  // "home": eigenes Sprachmodell (lokal oder OpenRouter). "flow": Enterprise mit Firmen-KI ueber einen Power-Automate-Flow.
  const willHome = roh?.modus === 'home' || roh?.modus === 'flow';
  const passt = willHome && typeof roh.rechner === 'string' && rechnerName(roh.rechner) === dieserRechner && dieserRechner !== '';
  if (willHome && !passt) fehler.push(typeof roh.rechner === 'string' && roh.rechner.trim()
    ? 'Die Konfiguration ist fuer einen anderen Rechner ausgestellt: Betriebsart enterprise'
    : 'Der Konfiguration fehlt die Angabe "rechner": Betriebsart enterprise. Mit home-einrichten neu anlegen.');
  const modus = passt ? roh.modus : 'enterprise';
  const k = { modus, fehler, modell: null, n8n: null };
  if (modus === 'enterprise') return k;
  if (modus === 'flow') {
    // Die Adresse des Flows enthaelt seinen Zugangsschluessel (sig=...): sie bleibt wie ein Schluessel im Server.
    const f = adresse(roh.flow?.adresse, 'flow.adresse', fehler);
    if (!f && !fehler.length) fehler.push('flow.adresse fehlt: Adresse des Flows (HTTP-Ausloeser) eintragen');
    // Zugangswerte aus der Adresse (sig, code): sie werden in Protokoll und Antworten woertlich ersetzt, auch URL-kodiert.
    const geheim = f ? ['sig', 'code'].flatMap((n) => f.searchParams.getAll(n)).filter((w) => w.length >= 6).flatMap((w) => [...new Set([w, encodeURIComponent(w)])]) : [];
    if (f) k.modell = { art: 'flow', adresse: f.href, host: f.host, extern: !istLokal(f.hostname), name: 'Power Automate', schluessel: '', geheim };
    return k;
  }
  const m = roh.modell ?? {};
  const u = adresse(m.adresse, 'modell.adresse', fehler);
  if (u) k.modell = {
    art: 'openai', adresse: u.href.replace(/\/+$/, ''), host: u.host, extern: !istLokal(u.hostname), name: String(m.name ?? '').slice(0, 200),
    schluessel: String(m.schluessel || process.env.PAVO_SCHLUESSEL || process.env.WERKBANK_SCHLUESSEL || ''),
  };
  const w = adresse(roh.n8n?.webhook, 'n8n.webhook', fehler);
  if (w) k.n8n = { webhook: w.href, host: w.host, extern: !istLokal(w.hostname) };
  return k;
}

async function ladeKern() {
  try { return await import('./kern.mjs'); } catch { return null; }
}

export async function starte(port = 4780, konfig = ladeKonfig()) {
  const kern = await ladeKern();
  const server = createServer(async (anfrage, antwort) => {
    const sende = (status, typ, inhalt) => { antwort.writeHead(status, { ...KOPFZEILEN, 'Content-Type': typ }); antwort.end(inhalt); };
    const json = (status, wert) => sende(status, 'application/json; charset=utf-8', JSON.stringify(wert));
    const text = (status, inhalt) => sende(status, 'text/plain; charset=utf-8', inhalt);

    // Nur Anfragen an die eigene Adresse: schuetzt vor Webseiten, die ueber einen fremden Namen auf 127.0.0.1 zeigen.
    const eigen = server.address().port;
    const host = anfrage.headers.host ?? '';
    const namen = [`127.0.0.1:${eigen}`, `localhost:${eigen}`, ...(eigen === 80 ? ['127.0.0.1', 'localhost'] : [])];
    if (!namen.includes(host)) return text(403, 'Gesperrt');

    let pfad;
    try { pfad = decodeURIComponent(new URL(anfrage.url, 'http://lokal').pathname); } catch { return text(400, 'Ungueltige Adresse'); }

    if (pfad.startsWith('/api/')) {
      try { return await api(pfad, anfrage, antwort, { json, host }); }
      catch (f) { console.error(`Fehler in ${pfad}: ${String(f?.message ?? f).slice(0, 300)}`); if (!antwort.headersSent) return json(500, { fehler: 'intern' }); antwort.end(); return; }
    }

    if (anfrage.method !== 'GET' && anfrage.method !== 'HEAD') return text(405, 'Nur GET');
    const datei = resolve(join(WURZEL, pfad === '/' ? 'index.html' : pfad));
    if (datei !== WURZEL && !datei.startsWith(WURZEL + sep)) return text(403, 'Gesperrt');
    try {
      const inhalt = await readFile(datei);
      sende(200, TYPEN[extname(datei)] ?? 'application/octet-stream', anfrage.method === 'HEAD' ? undefined : inhalt);
    } catch { text(404, 'Nicht gefunden'); }
  });

  async function koerper(anfrage) {
    const teile = []; let groesse = 0;
    for await (const teil of anfrage) { groesse += teil.length; if (groesse > GRENZE) throw Object.assign(new Error('zu gross'), { status: 413 }); teile.push(teil); }
    try { return JSON.parse(Buffer.concat(teile).toString('utf8')); } catch { throw Object.assign(new Error('kein JSON'), { status: 400 }); }
  }

  async function api(pfad, anfrage, antwort, { json, host }) {
    if (pfad === '/api/status' && anfrage.method === 'GET') {
      return json(200, {
        modus: konfig.modus, version: VERSION, server: 'node', api: !!kern, konfigFehler: konfig.fehler,
        modell: konfig.modell ? { art: konfig.modell.art, host: konfig.modell.host, name: konfig.modell.name, extern: konfig.modell.extern, schluessel: !!konfig.modell.schluessel } : null,
        n8n: konfig.n8n ? { host: konfig.n8n.host, extern: konfig.n8n.extern } : null,
      });
    }
    // Alles ausser dem Status: nie von einer fremden Webseite aus, auch lesend nicht (der Aufruf kann das Sprachmodell ansprechen).
    // Ein Browser schickt von fremden Seiten "Origin" oder "Sec-Fetch-Site"; Werkzeuge wie curl oder n8n schicken beides nicht.
    const herkunft = anfrage.headers.origin;
    const fetchSite = anfrage.headers['sec-fetch-site'];
    if ((herkunft && herkunft !== `http://${host}`) || (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none')) return json(403, { fehler: 'herkunft' });
    if (pfad === '/api/modelle' && anfrage.method === 'GET') {
      if (!konfig.modell) return json(403, { fehler: 'kein_modell' });
      if (konfig.modell.art === 'flow') return json(404, { fehler: 'kein_verzeichnis' });
      try {
        const oben = await fetch(`${konfig.modell.adresse}/models`, { headers: kopfOben(), redirect: 'manual', signal: AbortSignal.timeout(8000) });
        if (!oben.ok) return json(502, { fehler: 'modell', status: oben.status });
        const daten = await oben.json();
        return json(200, { modelle: (Array.isArray(daten?.data) ? daten.data : []).map((m) => String(m?.id ?? '')).filter(Boolean).slice(0, 500) });
      } catch (f) { return json(502, { fehler: 'nicht_erreichbar', text: String(f?.cause?.code ?? f?.name ?? '') }); }
    }
    if (anfrage.method !== 'POST') return json(404, { fehler: 'unbekannt' });

    // Schreibende Aufrufe nur als JSON: ein Formular einer fremden Seite kann diesen Typ nicht senden.
    if (!/^application\/json\b/i.test(anfrage.headers['content-type'] ?? '')) return json(415, { fehler: 'nur_json' });
    let daten;
    try { daten = await koerper(anfrage); } catch (f) {
      // Zu gross: die Verbindung enthaelt noch ungelesene Daten und wird deshalb nicht weiterverwendet.
      if (f.status === 413) { antwort.setHeader('Connection', 'close'); json(413, { fehler: 'zu_gross' }); anfrage.destroy(); return; }
      return json(400, { fehler: 'kein_json' });
    }

    if (pfad === '/api/pruefen' || pfad === '/api/bpmn' || pfad === '/api/steckbrief') {
      if (!kern) return json(503, { fehler: 'kern_fehlt' });
      const eingabe = typeof daten?.text === 'string' ? daten.text : JSON.stringify(daten?.prozess ?? daten);
      const ergebnis = pfad === '/api/bpmn' ? kern.bpmn(eingabe) : pfad === '/api/steckbrief' ? kern.steckbriefText(eingabe)
        : typeof daten?.ist === 'string' ? kern.pruefeAnalyseText(eingabe, daten.ist) : kern.pruefeProzess(eingabe);
      const { prozess: _nichtAusgeben, ...ausgabe } = ergebnis;
      return json(ergebnis.ok ? 200 : 422, ausgabe);
    }

    if (pfad === '/api/chat') {
      if (!konfig.modell) return json(403, { fehler: 'kein_modell' });
      const nachrichten = Array.isArray(daten?.nachrichten) ? daten.nachrichten : [];
      const gueltig = nachrichten.length > 0 && nachrichten.length <= 400 && nachrichten.every((n) => ['system', 'user', 'assistant'].includes(n?.role) && typeof n?.content === 'string');
      const modell = String(daten?.modell || konfig.modell.name).slice(0, 200);
      if (!gueltig || !modell) return json(400, { fehler: !modell ? 'modell_fehlt' : 'nachrichten' });
      const abbruch = new AbortController();
      antwort.on('close', () => abbruch.abort());
      if (konfig.modell.art === 'flow') {
        // Power-Automate-Flow: eine Anfrage, eine Antwort. Der Flow bekommt Anweisung und Gespraech als Text (fuer einen
        // AI-Builder-Prompt) und zusaetzlich die Nachrichten einzeln. Die Antwort geht im gewohnten Stromformat an den Browser.
        const system = nachrichten.filter((n) => n.role === 'system').map((n) => n.content).join('\n\n');
        const rest = nachrichten.filter((n) => n.role !== 'system').map((n) => ({ role: n.role, content: n.content }));
        const gespraech = rest.map((n) => `${n.role === 'user' ? 'NUTZER' : 'ASSISTENT'}:\n${n.content}`).join('\n\n');
        let oben, text, abgelaufen = false;
        const uhr = setTimeout(() => { abgelaufen = true; abbruch.abort(); }, FLOW_ZEIT);
        try {
          // Umleitungen werden nicht verfolgt: Inhalte gehen nur an den eingetragenen Host.
          oben = await fetch(konfig.modell.adresse, {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'manual', signal: abbruch.signal,
            body: JSON.stringify({ quelle: 'pavo', version: VERSION, anweisung: system, gespraech, frage: rest.at(-1)?.content ?? '', nachrichten: rest }),
          });
          text = await oben.text();
        } catch (f) { return json(502, { fehler: abgelaufen ? 'flow_zeit' : 'nicht_erreichbar', text: String(f?.cause?.code ?? '') }); } finally { clearTimeout(uhr); }
        if (!oben.ok) {
          console.error(`Flow antwortet mit ${oben.status}: ${schwaerze(text.slice(0, 300))}`);
          return json(502, { fehler: 'flow', status: oben.status });
        }
        // Antwort als reiner Text oder als JSON mit dem Feld "antwort" (ersatzweise "text")
        let inhalt = text;
        if (/^\s*[{"]/.test(text)) { try { const j = JSON.parse(text); inhalt = typeof j === 'string' ? j : typeof j?.antwort === 'string' ? j.antwort : typeof j?.text === 'string' ? j.text : ''; } catch { /* kein JSON: als Text nehmen */ } }
        if (!inhalt.trim() || inhalt.length > GRENZE) return json(502, { fehler: 'flow_antwort' });
        antwort.writeHead(200, { ...KOPFZEILEN, 'Content-Type': 'text/event-stream; charset=utf-8' });
        return antwort.end(`data: ${JSON.stringify({ choices: [{ delta: { content: schwaerze(inhalt) }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`);
      }
      let oben;
      try {
        oben = await fetch(`${konfig.modell.adresse}/chat/completions`, {
          method: 'POST', headers: { ...kopfOben(), 'Content-Type': 'application/json' }, redirect: 'manual', signal: abbruch.signal,
          body: JSON.stringify({ model: modell, messages: nachrichten.map((n) => ({ role: n.role, content: n.content })), stream: true, temperature: 0.2 }),
        });
      } catch (f) { return json(502, { fehler: 'nicht_erreichbar', text: String(f?.cause?.code ?? f?.name ?? '') }); }
      if (!oben.ok || !oben.body) {
        // Der Fehlertext des Anbieters kann den Schluessel wiederholen: er bleibt auf der Konsole dieses Rechners, geschwaerzt.
        const grund = (await oben.text().catch(() => '')).slice(0, 300);
        console.error(`Sprachmodell antwortet mit ${oben.status}: ${schwaerze(grund)}`);
        return json(502, { fehler: 'modell', status: oben.status });
      }
      antwort.writeHead(200, { ...KOPFZEILEN, 'Content-Type': 'text/event-stream; charset=utf-8' });
      // Zeile fuer Zeile: ein Fehlerereignis des Anbieters kann den Schluessel wiederholen. Sein Text bleibt auf der
      // Konsole dieses Rechners; der Browser bekommt nur eine Kennung aus einem festen Zeichenvorrat.
      const dekoder = new TextDecoder();
      let rest = '';
      const gib = async (zeile) => {
        let aus = zeile;
        const daten = /^data:\s*(\{.*)$/.exec(zeile)?.[1];
        if (daten) {
          let ereignis = null;
          try { ereignis = JSON.parse(daten); } catch { /* keine vollstaendige JSON-Zeile */ }
          if (ereignis?.error) {
            console.error(`Sprachmodell meldet im Antwortstrom: ${schwaerze(JSON.stringify(ereignis.error).slice(0, 300))}`);
            const kennung = [ereignis.error.code, ereignis.error.type].map(String).find((k) => /^[A-Za-z0-9_]{1,40}$/.test(k)) ?? 'anbieterfehler';
            aus = `data: ${JSON.stringify({ error: { message: kennung } })}`;
          }
        }
        if (!antwort.write(`${schwaerze(aus)}\n`)) await once(antwort, 'drain', { signal: abbruch.signal });
      };
      try {
        for await (const teil of oben.body) {
          const zeilen = (rest + dekoder.decode(teil, { stream: true })).split('\n');
          rest = zeilen.pop();
          for (const zeile of zeilen) await gib(zeile);
        }
        if (rest) await gib(rest);
      } catch { /* Abbruch durch den Nutzer oder das Modell */ }
      return antwort.end();
    }

    if (pfad === '/api/n8n') {
      if (!konfig.n8n) return json(403, { fehler: 'kein_n8n' });
      try {
        const oben = await fetch(konfig.n8n.webhook, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(15000),
          body: JSON.stringify({ quelle: 'pavo', version: VERSION, art: String(daten?.art ?? ''), name: String(daten?.name ?? ''), inhalt: daten?.inhalt ?? null }),
        });
        return json(oben.ok ? 200 : 502, { ok: oben.ok, status: oben.status });
      } catch (f) { return json(502, { fehler: 'nicht_erreichbar', text: String(f?.cause?.code ?? f?.name ?? '') }); }
    }
    return json(404, { fehler: 'unbekannt' });
  }

  const schwaerze = (text) => [konfig.modell?.schluessel, ...(konfig.modell?.geheim ?? [])].filter(Boolean).reduce((aus, wert) => aus.split(wert).join('***'), text).replace(/(Bearer\s+)\S+/gi, '$1***').replace(/\b(sig|code)=[^&\s"']+/gi, '$1=***');
  const kopfOben = () => (konfig.modell.schluessel ? { Authorization: `Bearer ${konfig.modell.schluessel}` } : {});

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
  const konfig = ladeKonfig();
  for (const f of konfig.fehler) console.error(`Konfiguration: ${f}`);
  starte(port, konfig).then(
    () => {
      const aussen = [konfig.modell?.extern ? konfig.modell.host : '', konfig.n8n?.extern ? konfig.n8n.host : ''].filter(Boolean);
      console.log(`Betriebsart: ${konfig.modus}${konfig.modell ? `, Sprachmodell ${konfig.modell.name || '(Auswahl in der App)'} ueber ${konfig.modell.host}` : ''}`);
      if (konfig.modus !== 'enterprise' && !konfig.modell) console.log('Kein Sprachmodell eingerichtet: PAVO arbeitet ohne Verbindung nach aussen.');
      if (aussen.length) console.log(`ACHTUNG: Prozessinhalte verlassen diesen Rechner in Richtung ${aussen.join(', ')}.`);
      console.log(`PAVO laeuft: http://127.0.0.1:${port}  (Beenden mit Strg+C)`);
    },
    (f) => { console.error(f.code === 'EADDRINUSE' ? `Port ${port} ist belegt. Anderen Port waehlen: PORT=4781` : String(f)); process.exit(1); },
  );
}
