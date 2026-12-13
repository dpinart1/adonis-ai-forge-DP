// Server: Betriebsart, Schutz der Schnittstelle, Weitergabe an Sprachmodell und n8n (gegen einen Stellvertreter), MCP.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, request, type Server } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
// @ts-expect-error reine JS-Module ohne Typen
import { baueKern } from '../scripts/kern-bau.mjs';
// @ts-expect-error reine JS-Module ohne Typen
import { istLokal, ladeKonfig, starte } from '../server/server.mjs';
// @ts-expect-error gebuendelter Rechenkern ohne Typen
const kern = () => import('../server/kern.mjs');

const wohngeld = readFileSync(new URL('./faelle/wohngeld_beantragen.md', import.meta.url), 'utf8');
const analyse = readFileSync(new URL('./faelle/wohngeld_beantragen_analyse.md', import.meta.url), 'utf8');
const ordner = mkdtempSync(join(tmpdir(), 'pavo-'));
// Eine home-Konfiguration gilt nur fuer den Rechner, fuer den sie ausgestellt ist: die Testdateien tragen deshalb diesen Rechner.
const konfigDatei = (inhalt: unknown, rechner: string | null = hostname()) => {
  const p = join(ordner, `k${Math.random()}.json`);
  const mit = typeof inhalt === 'object' && inhalt && rechner !== null ? { rechner, ...inhalt } : inhalt;
  writeFileSync(p, typeof mit === 'string' ? mit : JSON.stringify(mit)); return p;
};
const portVon = (s: Server) => (s.address() as AddressInfo).port;

interface Gesehen { url: string; auth: string; body: any }
const gesehen: Gesehen[] = [];
let oben: Server, home: Server, enterprise: Server;
let H = '', E = '';

beforeAll(async () => {
  await baueKern();
  oben = createServer((a, r) => {
    let roh = '';
    a.on('data', (d) => { roh += d; });
    a.on('end', () => {
      gesehen.push({ url: a.url ?? '', auth: a.headers.authorization ?? '', body: roh ? JSON.parse(roh) : null });
      if (a.url === '/v1/models') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ data: [{ id: 'qwen-test' }, { id: 'zwei' }] })); }
      if (a.url === '/v1/chat/completions') {
        if (JSON.parse(roh).model === 'kaputt') { r.writeHead(500); return r.end('Schluessel sk-geheim ungueltig'); }
        if (JSON.parse(roh).model === 'stromfehler') {
          // Fehler innerhalb einer Antwort mit Status 200, in zwei Netzstuecken mitten in der Zeile getrennt
          r.writeHead(200, { 'Content-Type': 'text/event-stream' });
          r.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Hal' } }] })}\n\ndata: {"error":{"message":"Invalid API key: sk-ge`);
          return setTimeout(() => r.end('heim (Bearer anderer-wert)","code":"invalid_api_key"}}\n\n'), 50);
        }
        r.writeHead(200, { 'Content-Type': 'text/event-stream' });
        for (const teil of ['Hal', 'lo']) r.write(`data: ${JSON.stringify({ choices: [{ delta: { content: teil } }] })}\n\n`);
        return r.end('data: [DONE]\n\n');
      }
      if (a.url === '/webhook/x') { r.writeHead(200); return r.end('ok'); }
      r.writeHead(404); r.end();
    });
  });
  await new Promise<void>((ok) => oben.listen(0, '127.0.0.1', ok));
  const o = `http://127.0.0.1:${portVon(oben)}`;
  home = await starte(0, ladeKonfig(konfigDatei({ modus: 'home', modell: { adresse: `${o}/v1/`, name: 'qwen-test', schluessel: 'sk-geheim' }, n8n: { webhook: `${o}/webhook/x` } })));
  enterprise = await starte(0, ladeKonfig(join(ordner, 'gibt-es-nicht.json')));
  H = `http://127.0.0.1:${portVon(home)}`; E = `http://127.0.0.1:${portVon(enterprise)}`;
});
afterAll(() => { for (const s of [oben, home, enterprise]) s?.close(); });

const post = (basis: string, pfad: string, body: unknown, kopf: Record<string, string> = {}) =>
  fetch(basis + pfad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...kopf }, body: JSON.stringify(body) });
/** Anfrage mit frei gesetztem Host-Kopf (fetch erlaubt das nicht). */
const mitHost = (basis: string, host: string) => new Promise<number>((ok) => {
  const u = new URL(basis);
  request({ host: u.hostname, port: u.port, path: '/api/status', headers: { Host: host } }, (r) => { r.resume(); ok(r.statusCode ?? 0); }).end();
});

describe('Konfiguration', () => {
  it('ist ohne Datei und bei unlesbarer Datei enterprise ohne Modell', () => {
    expect(ladeKonfig(join(ordner, 'fehlt.json'))).toMatchObject({ modus: 'enterprise', modell: null, n8n: null, fehler: [] });
    const k = ladeKonfig(konfigDatei('{ kaputt'));
    expect(k.modus).toBe('enterprise'); expect(k.fehler.length).toBe(1);
  });
  it('ignoriert Modell und n8n, solange der Modus nicht home ist', () => {
    expect(ladeKonfig(konfigDatei({ modell: { adresse: 'http://127.0.0.1:1/v1' }, n8n: { webhook: 'https://n8n.example/x' } }))).toMatchObject({ modus: 'enterprise', modell: null, n8n: null });
  });
  it('kennzeichnet Adressen ausserhalb des Rechners und lehnt dort http ab', () => {
    const k = ladeKonfig(konfigDatei({ modus: 'home', modell: { adresse: 'https://openrouter.ai/api/v1', name: 'm' }, n8n: { webhook: 'http://n8n.example/hook' } }));
    expect(k.modell).toMatchObject({ extern: true, host: 'openrouter.ai', adresse: 'https://openrouter.ai/api/v1' });
    expect(k.n8n).toBeNull(); expect(k.fehler.join()).toContain('n8n.webhook');
    expect(ladeKonfig(konfigDatei({ modus: 'home', modell: { adresse: 'http://192.168.1.5:11434/v1' } })).modell).toBeNull();
    expect(ladeKonfig(konfigDatei({ modus: 'home', modell: { adresse: 'https://nutzer:pw@host.example/v1' } })).modell).toBeNull();
  });
});

describe('Betriebsart enterprise', () => {
  it('meldet den Modus und sperrt Sprachmodell und n8n', async () => {
    const s = await (await fetch(`${E}/api/status`)).json();
    expect(s).toMatchObject({ modus: 'enterprise', modell: null, n8n: null, api: true });
    expect((await post(E, '/api/chat', { nachrichten: [{ role: 'user', content: 'x' }] })).status).toBe(403);
    expect((await post(E, '/api/n8n', { art: 'prozess' })).status).toBe(403);
    expect((await fetch(`${E}/api/modelle`)).status).toBe(403);
  });
  it('prueft und erzeugt BPMN ueber die lokale Schnittstelle', async () => {
    const p = await (await post(E, '/api/pruefen', { text: wohngeld })).json();
    expect(p.ok).toBe(true); expect(p.kennzahlen.aufgaben).toBe(11); expect(p.prozess).toBeUndefined();
    const b = await (await post(E, '/api/bpmn', { text: wohngeld })).json();
    expect(b.bpmn).toContain('<bpmn:definitions');
    const s = await (await post(E, '/api/steckbrief', { text: wohngeld })).json();
    expect(s.steckbrief).toContain('## E ');
    const a = await (await post(E, '/api/pruefen', { text: analyse, ist: wohngeld })).json();
    expect(a.ok).toBe(true); expect(a.sollKennzahlen.aufgaben).toBeGreaterThan(0);
    const f = await post(E, '/api/bpmn', { text: '{"format":"prozess-json/1","name":"x","schritte":[]}' });
    expect(f.status).toBe(422); expect((await f.json()).befunde.length).toBeGreaterThan(0);
  });
});

describe('Schutz der Schnittstelle', () => {
  it('weist fremde Host-Namen ab (DNS-Rebinding)', async () => {
    expect(await mitHost(H, 'boese.example')).toBe(403);
    expect(await mitHost(H, `boese.example:${portVon(home)}`)).toBe(403);
    expect(await mitHost(H, `localhost:${portVon(home)}`)).toBe(200);
  });
  it('weist schreibende Aufrufe von fremden Seiten und ohne JSON ab', async () => {
    const vorher = gesehen.length;
    const n = { nachrichten: [{ role: 'user', content: 'x' }] };
    expect((await post(H, '/api/chat', n, { Origin: 'https://boese.example' })).status).toBe(403);
    expect((await post(H, '/api/chat', n, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
    expect((await post(H, '/api/n8n', {}, { Origin: 'null' })).status).toBe(403);
    expect((await fetch(`${H}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(n) })).status).toBe(415);
    expect((await post(H, '/api/chat', n, { Origin: H })).status).toBe(200);
    expect(gesehen.length).toBe(vorher + 1);
  });
  it('begrenzt die Groesse und prueft die Nachrichten', async () => {
    expect((await post(H, '/api/pruefen', { text: 'x'.repeat(2 * 1024 * 1024 + 10) })).status).toBe(413);
    expect((await post(H, '/api/chat', { nachrichten: [{ role: 'tool', content: 'x' }] })).status).toBe(400);
    expect((await post(H, '/api/chat', { nachrichten: [] })).status).toBe(400);
  });
});

describe('Betriebsart home', () => {
  it('gibt den Schluessel nie an den Browser, aber an das Modell', async () => {
    const roh = await (await fetch(`${H}/api/status`)).text();
    expect(roh).not.toContain('sk-geheim');
    expect(JSON.parse(roh)).toMatchObject({ modus: 'home', modell: { name: 'qwen-test', extern: false, schluessel: true }, n8n: { extern: false } });
    expect(await (await fetch(`${H}/api/modelle`)).json()).toEqual({ modelle: ['qwen-test', 'zwei'] });
    expect(gesehen.at(-1)).toMatchObject({ url: '/v1/models', auth: 'Bearer sk-geheim' });
  });
  it('reicht das Gespraech als Strom durch und nimmt das gewaehlte Modell', async () => {
    const r = await post(H, '/api/chat', { nachrichten: [{ role: 'system', content: 's' }, { role: 'user', content: 'u', fremd: 1 }], modell: 'zwei' });
    expect(r.headers.get('content-type')).toContain('text/event-stream');
    const text = await r.text();
    expect(text).toContain('"content":"Hal"'); expect(text).toContain('[DONE]');
    expect(gesehen.at(-1)).toMatchObject({ url: '/v1/chat/completions', auth: 'Bearer sk-geheim', body: { model: 'zwei', stream: true, messages: [{ role: 'system', content: 's' }, { role: 'user', content: 'u' }] } });
  });
  it('meldet einen Fehler des Modells als 502', async () => {
    const r = await post(H, '/api/chat', { nachrichten: [{ role: 'user', content: 'u' }], modell: 'kaputt' });
    expect(r.status).toBe(502); expect((await r.json()).status).toBe(500);
  });
  it('reicht den Fehlertext des Modells nicht an den Browser weiter (er kann den Schluessel wiederholen)', async () => {
    const r = await post(H, '/api/chat', { nachrichten: [{ role: 'user', content: 'u' }], modell: 'kaputt' });
    const roh = await r.text();
    expect(roh).not.toContain('sk-geheim'); expect(roh).not.toContain('ungueltig');
    expect(JSON.parse(roh)).toEqual({ fehler: 'modell', status: 500 });
  });
  it('ersetzt ein Fehlerereignis im Antwortstrom durch eine Kennung ohne Anbietertext', async () => {
    const r = await post(H, '/api/chat', { nachrichten: [{ role: 'user', content: 'u' }], modell: 'stromfehler' });
    expect(r.status).toBe(200);
    const roh = await r.text();
    expect(roh).toContain('"content":"Hal"');
    expect(roh).not.toMatch(/sk-ge|geheim|Invalid API key|anderer-wert/);
    expect(roh).toContain('data: {"error":{"message":"invalid_api_key"}}');
  });
  it('spricht das Modell auch lesend nicht im Auftrag einer fremden Seite an', async () => {
    const vorher = gesehen.length;
    expect((await fetch(`${H}/api/modelle`, { headers: { Origin: 'https://boese.example' } })).status).toBe(403);
    expect((await fetch(`${H}/api/modelle`, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(403);
    expect(gesehen.length).toBe(vorher);
    expect((await fetch(`${H}/api/status`, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status).toBe(200);
  });
  it('schickt an n8n nur an den hinterlegten Webhook', async () => {
    const r = await post(H, '/api/n8n', { art: 'prozess', name: 'Wohngeld', inhalt: { a: 1 }, webhook: 'https://boese.example' });
    expect(await r.json()).toEqual({ ok: true, status: 200 });
    expect(gesehen.at(-1)).toMatchObject({ url: '/webhook/x', body: { quelle: 'pavo', art: 'prozess', name: 'Wohngeld', inhalt: { a: 1 } } });
    expect(gesehen.at(-1)!.body.webhook).toBeUndefined();
  });
});

describe('Erkennung des Rechners', () => {
  const home = { modus: 'home', modell: { adresse: 'http://127.0.0.1:11434/v1', name: 'm', schluessel: 'sk-x' }, n8n: { webhook: 'http://127.0.0.1:5678/w' } };
  it('bleibt enterprise, wenn die Konfiguration fuer einen anderen Rechner ausgestellt ist oder keinen nennt', async () => {
    for (const rechner of ['ein-anderer-rechner', '', null]) {
      const k = ladeKonfig(konfigDatei(home, rechner));
      expect(k).toMatchObject({ modus: 'enterprise', modell: null, n8n: null });
      expect(k.fehler).toHaveLength(1);
    }
    const s = await starte(0, ladeKonfig(konfigDatei(home, 'ein-anderer-rechner')));
    try {
      const b = `http://127.0.0.1:${portVon(s)}`;
      expect(await (await fetch(`${b}/api/status`)).json()).toMatchObject({ modus: 'enterprise', modell: null, n8n: null });
      expect((await post(b, '/api/chat', { nachrichten: [{ role: 'user', content: 'x' }] })).status).toBe(403);
      expect((await post(b, '/api/n8n', {})).status).toBe(403);
    } finally { s.close(); }
  });
  it('gilt als home nur auf dem eingetragenen Rechner, ohne Ruecksicht auf Schreibweise und Domaene', () => {
    expect(ladeKonfig(konfigDatei(home, 'DP-Home.local'), 'dp-home').modus).toBe('home');
    expect(ladeKonfig(konfigDatei(home, 'dp-home'), 'dp-home-2').modus).toBe('enterprise');
    expect(ladeKonfig(konfigDatei(home), '').modus).toBe('enterprise');
  });
  it('richtet home fuer diesen Rechner ein und ueberschreibt nichts', async () => {
    const ziel = join(ordner, 'neu', 'pavo.config.json');
    const lauf = () => new Promise<string>((ok) => { let aus = ''; const k = spawn('node', [fileURLToPath(new URL('../server/einrichten.mjs', import.meta.url))], { env: { ...process.env, PAVO_CONFIG: ziel } }); k.stdout.on('data', (d) => { aus += d; }); k.on('exit', () => ok(aus)); });
    expect(await lauf()).toContain('eingerichtet');
    expect(ladeKonfig(ziel)).toMatchObject({ modus: 'home', fehler: [], modell: { extern: false } });
    writeFileSync(ziel, JSON.stringify({ ...JSON.parse(readFileSync(ziel, 'utf8')), merk: 1 }));
    expect(await lauf()).toContain('unveraendert');
    expect(JSON.parse(readFileSync(ziel, 'utf8')).merk).toBe(1);
  });
});

describe('Haertung nach dem Review', () => {
  it('haelt nur echte Loopback-Adressen fuer lokal', () => {
    for (const lokal of ['localhost', '127.0.0.1', '127.8.9.10', '[::1]']) expect(istLokal(lokal)).toBe(true);
    for (const fremd of ['127.evil.com', '127.0.0.1.nip.io', 'localhost.evil.com', '0.0.0.0', '128.0.0.1']) expect(istLokal(fremd)).toBe(false);
    const k = ladeKonfig(konfigDatei({ modus: 'home', modell: { adresse: 'http://127.0.0.1.nip.io/v1', schluessel: 'sk-x' } }));
    expect(k.modell).toBeNull(); expect(k.fehler.join(' ')).toContain('nur https');
  });
  it('zitiert bei kaputter Konfiguration keinen Dateiinhalt', async () => {
    const k = ladeKonfig(konfigDatei('{"modus":"home","modell":{"schluessel":sk-GEHEIM-123456}}'));
    expect(k.modus).toBe('enterprise');
    expect(k.fehler).toHaveLength(1); expect(k.fehler[0]).not.toMatch(/GEHEIM|sk-|hluessel/);
    const s = await starte(0, k);
    try { expect(await (await fetch(`http://127.0.0.1:${portVon(s)}/api/status`)).text()).not.toMatch(/GEHEIM/); } finally { s.close(); }
  });
  it('bleibt nach einer zu grossen Anfrage erreichbar', async () => {
    const r = await post(E, '/api/pruefen', { text: 'x'.repeat(2 * 1024 * 1024 + 10) });
    expect(r.status).toBe(413); expect(r.headers.get('connection')).toBe('close');
    expect((await fetch(`${E}/api/status`)).status).toBe(200);
  });
  it('prueft auch praeparierte Riesentexte und sehr lange Ketten zuegig', async () => {
    const k = await kern();
    const roh = (schritte: unknown[]) => JSON.stringify({ format: 'prozess-json/1', name: 'P', zusammenfassung: 'z', pools: [{ id: 'o', name: 'O', lanes: [{ id: 'l', name: 'L' }] }], schritte });
    const lang = roh([{ id: 's', typ: 'start', name: 'Start da', lane: 'l', weiter: ['a'] },
      { id: 'a', typ: 'aufgabe', name: 'Antrag pruefen', lane: 'l', beschreibung: 'a'.repeat(300_000), weiter: ['e'] }, { id: 'e', typ: 'ende', name: 'Ende da', lane: 'l' }]);
    let t0 = Date.now();
    expect(k.pruefeProzess(lang).ok).toBe(true);
    expect(Date.now() - t0).toBeLessThan(2000);
    const n = 8000;
    const kette = roh([{ id: 's', typ: 'start', name: 'Start da', lane: 'l', weiter: ['a0'] },
      ...Array.from({ length: n }, (_, i) => ({ id: `a${i}`, typ: 'aufgabe', name: `Schritt Nummer ${i}`, lane: 'l', beschreibung: 'b', weiter: [i === n - 1 ? 'e' : `a${i + 1}`] })),
      { id: 'e', typ: 'ende', name: 'Ende da', lane: 'l' }]);
    t0 = Date.now();
    expect(k.steckbriefText(kette).ok).toBe(true);
    expect(k.pruefeProzess(kette).ok).toBe(true);
    expect(k.bpmn(kette).ok).toBe(true);
    expect(Date.now() - t0).toBeLessThan(20000);
  }, 40000);
});

describe('MCP-Server', () => {
  it('beantwortet initialize, tools/list und tools/call ueber stdio', async () => {
    const kind = spawn('node', [fileURLToPath(new URL('../server/mcp.mjs', import.meta.url))]);
    const antworten: any[] = [];
    let rest = '';
    kind.stdout.on('data', (d) => { rest += d; const z = rest.split('\n'); rest = z.pop()!; for (const x of z) if (x.trim()) antworten.push(JSON.parse(x)); });
    const frage = (n: unknown) => kind.stdin.write(`${JSON.stringify(n)}\n`);
    frage({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '0' } } });
    frage({ jsonrpc: '2.0', method: 'notifications/initialized' });
    frage({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    frage({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'prozess_pruefen', arguments: { text: wohngeld } } });
    frage({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'bpmn_erzeugen', arguments: { text: 'kein json' } } });
    frage({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'format_lesen', arguments: { art: 'prozess' } } });
    kind.stdin.write('null\n[]\n5\n'); // ungueltige Anfragen duerfen den Server nicht beenden
    frage({ jsonrpc: '2.0', id: 6, method: 'gibt/es/nicht' });
    await new Promise<void>((ok, nein) => { const t = setInterval(() => { if (antworten.length >= 9) { clearInterval(t); ok(); } }, 20); setTimeout(() => { clearInterval(t); nein(new Error(`nur ${antworten.length} Antworten`)); }, 8000); });
    kind.kill();
    const nach = (id: number) => antworten.find((a) => a.id === id);
    expect(nach(1).result).toMatchObject({ protocolVersion: '2025-03-26', capabilities: { tools: {} } });
    expect(nach(2).result.tools.map((w: any) => w.name)).toEqual(['format_lesen', 'prozess_pruefen', 'analyse_pruefen', 'bpmn_erzeugen', 'steckbrief_erzeugen']);
    expect(nach(2).result.tools.every((w: any) => w.inputSchema.type === 'object' && !('tu' in w))).toBe(true);
    const p = JSON.parse(nach(3).result.content[0].text);
    expect(nach(3).result.isError).toBe(false); expect(p.ok).toBe(true); expect(p.prozess).toBeUndefined();
    expect(nach(4).result.isError).toBe(true);
    expect(nach(5).result.content[0].text).toContain('prozess-json/1');
    expect(nach(6).error.code).toBe(-32601);
    expect(antworten.filter((a) => a.error?.code === -32600)).toHaveLength(3);
  });
});

describe('Betriebsart flow (Power Automate, gegen einen Stellvertreter)', () => {
  const anfragen: { url: string; body: any }[] = [];
  let stub: Server, flow: Server, F = '', adresse = '';
  beforeAll(async () => {
    stub = createServer((a, r) => {
      let roh = '';
      a.on('data', (d) => { roh += d; });
      a.on('end', () => {
        const body = JSON.parse(roh);
        anfragen.push({ url: a.url ?? '', body });
        if (body.frage === 'kaputt') { r.writeHead(500); return r.end(`Fehler bei ${adresse} und kodiert ${encodeURIComponent(adresse)} {"sig":"GEHEIM-SIG"}`); }
        if (body.frage === 'umleitung') { r.writeHead(307, { Location: `http://127.0.0.1:${portVon(stub)}/fremd` }); return r.end(); }
        if (body.frage === 'echo') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ antwort: `Aufgerufen ueber ${adresse}` })); }
        if (body.frage === 'leer') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end('{}'); }
        if (body.frage === 'text') { r.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); return r.end('Antwort als Text mit {Klammer}'); }
        if (body.frage === 'traege') return void setTimeout(() => { r.writeHead(200); r.end('zu spaet'); }, 1500);
        r.writeHead(200, { 'Content-Type': 'application/json' }); r.end(JSON.stringify({ antwort: 'Hallo vom Flow' }));
      });
    });
    await new Promise<void>((ok) => stub.listen(0, '127.0.0.1', ok));
    adresse = `http://127.0.0.1:${portVon(stub)}/workflows/abc/triggers/manual/paths/invoke?api-version=1&sig=GEHEIM-SIG`;
    flow = await starte(0, ladeKonfig(konfigDatei({ modus: 'flow', flow: { adresse } })));
    F = `http://127.0.0.1:${portVon(flow)}`;
  });
  afterAll(() => { stub?.close(); flow?.close(); });
  const frage = (text: string) => post(F, '/api/chat', { nachrichten: [{ role: 'system', content: 'ANWEISUNG' }, { role: 'user', content: 'Erste Frage' }, { role: 'assistant', content: 'Erste Antwort' }, { role: 'user', content: text }] });

  it('gilt nur mit Adresse und nur fuer den eingetragenen Rechner', () => {
    expect(ladeKonfig(konfigDatei({ modus: 'flow', flow: { adresse } }))).toMatchObject({ modus: 'flow', modell: { art: 'flow', name: 'Power Automate' }, n8n: null, fehler: [] });
    const fremd = ladeKonfig(konfigDatei({ modus: 'flow', flow: { adresse } }, 'ein-anderer-rechner'));
    expect(fremd).toMatchObject({ modus: 'enterprise', modell: null });
    const ohne = ladeKonfig(konfigDatei({ modus: 'flow', flow: { adresse: '' } }));
    expect(ohne.modell).toBeNull();
    expect(ohne.fehler.join(' ')).toContain('flow.adresse');
    expect(ladeKonfig(konfigDatei({ modus: 'flow', flow: { adresse: 'http://prod-1.westeurope.logic.azure.com/x?sig=1' } })).modell).toBeNull();
    // Ein Webhook fuer n8n gehoert zur Betriebsart home und wird hier nicht uebernommen
    expect(ladeKonfig(konfigDatei({ modus: 'flow', flow: { adresse }, n8n: { webhook: 'https://n8n.example/x' } })).n8n).toBeNull();
  });

  it('nennt im Status die Betriebsart und den Host, nie die Adresse mit ihrem Schluessel', async () => {
    const text = await (await fetch(`${F}/api/status`)).text();
    const status = JSON.parse(text);
    expect(status).toMatchObject({ modus: 'flow', modell: { art: 'flow', host: `127.0.0.1:${portVon(stub)}`, name: 'Power Automate' }, n8n: null });
    expect(text).not.toContain('GEHEIM');
    expect(text).not.toContain('workflows');
  });

  it('schickt Anweisung, Gespraech und Frage an den Flow und gibt die Antwort im Stromformat zurueck', async () => {
    anfragen.length = 0;
    const r = await frage('Zweite Frage');
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toContain('text/event-stream');
    const strom = await r.text();
    expect(strom).toContain('data: [DONE]');
    expect(JSON.parse(strom.split('\n')[0].slice(5)).choices[0]).toMatchObject({ delta: { content: 'Hallo vom Flow' }, finish_reason: 'stop' });
    expect(anfragen).toHaveLength(1);
    expect(anfragen[0].url).toContain('sig=GEHEIM-SIG');
    expect(anfragen[0].body).toMatchObject({
      quelle: 'pavo', anweisung: 'ANWEISUNG', frage: 'Zweite Frage',
      gespraech: 'NUTZER:\nErste Frage\n\nASSISTENT:\nErste Antwort\n\nNUTZER:\nZweite Frage',
      nachrichten: [{ role: 'user', content: 'Erste Frage' }, { role: 'assistant', content: 'Erste Antwort' }, { role: 'user', content: 'Zweite Frage' }],
    });
  });

  it('nimmt auch eine Antwort als reinen Text an', async () => {
    const strom = await (await frage('text')).text();
    expect(JSON.parse(strom.split('\n')[0].slice(5)).choices[0].delta.content).toBe('Antwort als Text mit {Klammer}');
  });

  it('meldet Fehler des Flows nur mit Status, ohne Adresse und Schluessel', async () => {
    const r = await frage('kaputt');
    expect(r.status).toBe(502);
    const text = await r.text();
    expect(JSON.parse(text)).toEqual({ fehler: 'flow', status: 500 });
    expect(text).not.toContain('GEHEIM');
    const leer = await frage('leer');
    expect(leer.status).toBe(502);
    expect(await leer.json()).toEqual({ fehler: 'flow_antwort' });
  });

  it('bietet weder Modellverzeichnis noch n8n an und schuetzt die Schnittstelle wie sonst', async () => {
    expect((await fetch(`${F}/api/modelle`)).status).toBe(404);
    expect((await post(F, '/api/n8n', { art: 'prozess', inhalt: {} })).status).toBe(403);
    anfragen.length = 0;
    expect((await post(F, '/api/chat', { nachrichten: [{ role: 'user', content: 'x' }] }, { Origin: 'https://boese.example' })).status).toBe(403);
    expect(anfragen).toHaveLength(0);
  });

  it('folgt keiner Umleitung: Inhalte gehen nur an den eingetragenen Host', async () => {
    anfragen.length = 0;
    const r = await frage('umleitung');
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ fehler: 'flow', status: 307 });
    expect(anfragen.map((a) => a.url.split('?')[0])).toEqual(['/workflows/abc/triggers/manual/paths/invoke']);
  });

  it('schwaerzt den Zugangswert der Adresse auch in einer Antwort des Flows und im Protokoll', async () => {
    const strom = await (await frage('echo')).text();
    expect(strom).toContain('Aufgerufen ueber');
    expect(strom).not.toContain('GEHEIM');
    const zeilen: string[] = [];
    const alt = console.error;
    console.error = (...a: unknown[]) => { zeilen.push(a.join(' ')); };
    try { await frage('kaputt'); } finally { console.error = alt; }
    expect(zeilen.join('\n')).toContain('Flow antwortet mit 500');
    expect(zeilen.join('\n')).not.toContain('GEHEIM');
  });

  it('faellt bei unbrauchbarer Wartezeit auf die Vorgabe zurueck', async () => {
    const pfad = konfigDatei({ modus: 'flow', flow: { adresse } });
    const port = 4797;
    const kind = spawn('node', [fileURLToPath(new URL('../server/server.mjs', import.meta.url))], { env: { ...process.env, PORT: String(port), PAVO_CONFIG: pfad, PAVO_FLOW_ZEIT: 'abc' } });
    try {
      await new Promise<void>((ok, nein) => {
        let aus = '';
        kind.stdout.on('data', (d) => { aus += d; if (aus.includes('laeuft')) ok(); });
        setTimeout(() => nein(new Error(`Server startet nicht: ${aus}`)), 8000);
      });
      const r = await post(`http://127.0.0.1:${port}`, '/api/chat', { nachrichten: [{ role: 'user', content: 'hallo' }] });
      expect(r.status).toBe(200);
    } finally { kind.kill(); }
  });

  it('gibt nach der eingestellten Wartezeit auf', async () => {
    const pfad = konfigDatei({ modus: 'flow', flow: { adresse } });
    // Eigener Prozess, weil die Wartezeit beim Start aus der Umgebung gelesen wird
    const port = 4796;
    const kind = spawn('node', [fileURLToPath(new URL('../server/server.mjs', import.meta.url))], { env: { ...process.env, PORT: String(port), PAVO_CONFIG: pfad, PAVO_FLOW_ZEIT: '300' } });
    try {
      await new Promise<void>((ok, nein) => {
        let aus = '';
        kind.stdout.on('data', (d) => { aus += d; if (aus.includes('laeuft')) ok(); });
        setTimeout(() => nein(new Error(`Server startet nicht: ${aus}`)), 8000);
      });
      const r = await post(`http://127.0.0.1:${port}`, '/api/chat', { nachrichten: [{ role: 'user', content: 'traege' }] });
      expect(r.status).toBe(502);
      expect(await r.json()).toMatchObject({ fehler: 'flow_zeit' });
    } finally { kind.kill(); }
  });
});

describe('Einrichtung und Installation (Haertung nach der getrennten Pruefung)', () => {
  const app = fileURLToPath(new URL('..', import.meta.url));
  /** Kopie der Server- und Startdateien an einem eigenen Ort, damit nichts im Repository beruehrt wird. */
  const paket = (ort: string) => {
    mkdirSync(join(ort, 'server'), { recursive: true });
    for (const f of ['server.mjs', 'einrichten.mjs']) cpSync(join(app, 'server', f), join(ort, 'server', f));
    for (const f of ['installieren.command', 'start.command', 'home-einrichten.command', 'flow-einrichten.command', 'package.json']) cpSync(join(app, f), join(ort, f));
    return ort;
  };
  const umgebung = (heim: string, mehr: Record<string, string> = {}) => ({ PATH: process.env.PATH ?? '', HOME: heim, USERPROFILE: heim, ...mehr });

  it('installiert aus dem Repo (einspielen.mjs), richtet home ein und meldet ein lesbares Ergebnis', () => {
    const heim = mkdtempSync(join(tmpdir(), 'pavo-einspielen-heim-'));
    mkdirSync(join(heim, 'Desktop'));
    const skript = join(app, 'scripts/einspielen.mjs');
    const lauf = (...schalter: string[]) => spawnSync('node', [skript, '--ohne-bau', ...schalter], { env: umgebung(heim, { PAVO_PRUEFPORT: '4793' }), encoding: 'utf8' });
    const erg = (aus: string) => JSON.parse(aus.trim().split('\n').at(-1)!.replace(/^ERGEBNIS /, ''));
    const erster = lauf();
    expect(erster.status).toBe(0);
    expect(erg(erster.stdout)).toMatchObject({ ok: true, modus: 'enterprise', stufe: 5, ort: join(heim, 'Applications/PAVO') });
    expect(existsSync(join(heim, '.pavo'))).toBe(false);
    expect(existsSync(join(heim, 'Applications/PAVO/node_modules'))).toBe(false);
    const zweiter = lauf('--home');
    expect(erg(zweiter.stdout)).toMatchObject({ ok: true, modus: 'home', konfigFehler: [] });
    // Der Schluessel wird nie eingetragen; ein unbekannter Schalter aendert nichts und endet mit Fehler
    expect(JSON.parse(readFileSync(join(heim, '.pavo/pavo.config.json'), 'utf8')).modell.schluessel).toBe('');
    const falsch = lauf('--alles');
    expect(falsch.status).toBe(1);
    expect(erg(falsch.stdout)).toMatchObject({ ok: false, stufe: 0 });
  }, 60000);

  it('ergaenzt beim Einrichten die fehlende Rechnerbindung einer vom Installer uebernommenen Konfiguration (Codex-Befund)', () => {
    const wurzel = mkdtempSync(join(tmpdir(), 'pavo-bind-'));
    const ort = paket(join(wurzel, 'app')), heim = join(wurzel, 'heim');
    const ziel = join(heim, '.pavo/pavo.config.json');
    mkdirSync(dirname(ziel), { recursive: true });
    // So legt der Installer eine Konfiguration aus der Zeit vor der Rechnerbindung in den Benutzerordner
    writeFileSync(ziel, JSON.stringify({ modus: 'home', modell: { adresse: 'http://127.0.0.1:11434/v1', name: 'mein-modell' } }));
    const lauf = spawnSync('node', [join(ort, 'server/einrichten.mjs')], { env: umgebung(heim), encoding: 'utf8' });
    expect(lauf.status).toBe(0);
    const neu = JSON.parse(readFileSync(ziel, 'utf8'));
    expect(neu).toMatchObject({ modus: 'home', modell: { name: 'mein-modell' } });
    expect(neu.rechner).toBeTruthy();
    const status = spawnSync('node', ['-e', `import(${JSON.stringify(join(ort, 'server/server.mjs'))}).then((m) => console.log(JSON.stringify(m.ladeKonfig())))`], { env: umgebung(heim), encoding: 'utf8' });
    expect(JSON.parse(status.stdout)).toMatchObject({ modus: 'home', fehler: [] });
    // Eine Bindung an einen anderen Rechner wird nicht umgeschrieben: kopierte Dateien bleiben wirkungslos
    writeFileSync(ziel, JSON.stringify({ ...neu, rechner: 'ganz-anderer-rechner' }));
    const zweiter = spawnSync('node', [join(ort, 'server/einrichten.mjs')], { env: umgebung(heim), encoding: 'utf8' });
    expect(zweiter.stdout).toContain('unveraendert');
    expect(JSON.parse(readFileSync(ziel, 'utf8')).rechner).toBe('ganz-anderer-rechner');
  });

  it('uebernimmt eine aeltere Konfiguration aus dem Programmordner und stellt sie fuer diesen Rechner aus', () => {
    const wurzel = mkdtempSync(join(tmpdir(), 'pavo-alt-'));
    const ort = paket(join(wurzel, 'app')), heim = join(wurzel, 'heim');
    mkdirSync(heim);
    writeFileSync(join(ort, 'pavo.config.json'), JSON.stringify({ modus: 'home', modell: { adresse: 'http://127.0.0.1:11434/v1', name: 'mein-modell' } }));
    const lauf = spawnSync('node', [join(ort, 'server/einrichten.mjs')], { env: umgebung(heim), encoding: 'utf8' });
    expect(lauf.status).toBe(0);
    const neu = JSON.parse(readFileSync(join(heim, '.pavo/pavo.config.json'), 'utf8'));
    expect(neu).toMatchObject({ modus: 'home', modell: { name: 'mein-modell' } });
    expect(neu.rechner).toBeTruthy();
    expect(existsSync(join(ort, 'pavo.config.json'))).toBe(false);
    expect(existsSync(join(ort, 'pavo.config.json.alt'))).toBe(true);
    // Der Server desselben Pakets liest danach die Datei im Benutzerordner und ist in der Betriebsart home
    const status = spawnSync('node', ['-e', `import(${JSON.stringify(join(ort, 'server/server.mjs'))}).then((m) => console.log(JSON.stringify(m.ladeKonfig())))`], { env: umgebung(heim), encoding: 'utf8' });
    expect(JSON.parse(status.stdout)).toMatchObject({ modus: 'home', fehler: [], modell: { name: 'mein-modell' } });
  });

  it('weigert sich zu installieren, wenn das Paket im Installationsordner liegt, und laesst es unberuehrt', () => {
    const wurzel = mkdtempSync(join(tmpdir(), 'pavo-inst-'));
    const ziel = join(wurzel, 'ziel'), ort = paket(join(ziel, 'pavo-x'));
    const lauf = spawnSync('bash', [join(ort, 'installieren.command')], { env: umgebung(wurzel, { PAVO_ZIEL: ziel, PAVO_SCHREIBTISCH: join(wurzel, 'kein-schreibtisch') }), encoding: 'utf8' });
    expect(lauf.status).not.toBe(0);
    expect(lauf.stdout).toContain('Installationsordner');
    expect(existsSync(join(ort, 'server/server.mjs'))).toBe(true);
  });

  it('ersetzt eine vorhandene Installation und sichert deren Konfiguration in den Benutzerordner', () => {
    const wurzel = mkdtempSync(join(tmpdir(), 'pavo-upd-'));
    const ort = paket(join(wurzel, 'quelle')), ziel = join(wurzel, 'ziel'), heim = join(wurzel, 'heim');
    mkdirSync(ziel); mkdirSync(heim);
    writeFileSync(join(ziel, 'pavo.config.json'), '{"modus":"home","rechner":"alt"}');
    writeFileSync(join(ziel, 'ueberbleibsel.txt'), 'alt');
    const lauf = spawnSync('bash', [join(ort, 'installieren.command')], { env: umgebung(heim, { PAVO_ZIEL: ziel, PAVO_SCHREIBTISCH: join(wurzel, 'kein-schreibtisch') }), encoding: 'utf8' });
    expect(lauf.status).toBe(0);
    expect(readFileSync(join(heim, '.pavo/pavo.config.json'), 'utf8')).toBe('{"modus":"home","rechner":"alt"}');
    expect(existsSync(join(ziel, 'server/server.mjs'))).toBe(true);
    expect(existsSync(join(ziel, 'ueberbleibsel.txt'))).toBe(false);
    expect(existsSync(`${ziel}.neu`)).toBe(false);
  });
  // Umbenennung in PAVO (0.10.0): eine Installation als "BPMN-Werkbank" laeuft nach dem Update unveraendert weiter
  const altKonfig = { modus: 'home', modell: { adresse: 'http://127.0.0.1:11434/v1', name: 'altes-modell' } };
  const liesKonfig = (ort: string, heim: string, mehr: Record<string, string> = {}) =>
    JSON.parse(spawnSync('node', ['-e', `import(${JSON.stringify(join(ort, 'server/server.mjs'))}).then((m) => console.log(JSON.stringify(m.ladeKonfig())))`], { env: umgebung(heim, mehr), encoding: 'utf8' }).stdout);

  it('liest die Konfiguration aus ~/.bpmn-werkbank weiter, solange sie nicht umgezogen ist', () => {
    const wurzel = mkdtempSync(join(tmpdir(), 'pavo-umb-lesen-'));
    const ort = paket(join(wurzel, 'app')), heim = join(wurzel, 'heim');
    mkdirSync(join(heim, '.bpmn-werkbank'), { recursive: true });
    const rechner = spawnSync('node', ['-e', `import(${JSON.stringify(join(ort, 'server/server.mjs'))}).then((m) => console.log(m.rechnerName()))`], { encoding: 'utf8' }).stdout.trim();
    writeFileSync(join(heim, '.bpmn-werkbank/werkbank.config.json'), JSON.stringify({ ...altKonfig, rechner }));
    expect(liesKonfig(ort, heim)).toMatchObject({ modus: 'home', fehler: [], modell: { name: 'altes-modell' } });
    // Die alte Umgebungsvariable gilt weiter
    const anderswo = join(wurzel, 'eigene.json');
    writeFileSync(anderswo, JSON.stringify({ ...altKonfig, rechner, modell: { ...altKonfig.modell, name: 'ueber-variable' } }));
    expect(liesKonfig(ort, heim, { WERKBANK_CONFIG: anderswo })).toMatchObject({ modus: 'home', modell: { name: 'ueber-variable' } });
  });

  it('zieht beim Einrichten die Konfiguration aus ~/.bpmn-werkbank nach ~/.pavo um', () => {
    const wurzel = mkdtempSync(join(tmpdir(), 'pavo-umb-einr-'));
    const ort = paket(join(wurzel, 'app')), heim = join(wurzel, 'heim');
    mkdirSync(join(heim, '.bpmn-werkbank'), { recursive: true });
    writeFileSync(join(heim, '.bpmn-werkbank/werkbank.config.json'), JSON.stringify(altKonfig));
    const lauf = spawnSync('node', [join(ort, 'server/einrichten.mjs')], { env: umgebung(heim), encoding: 'utf8' });
    expect(lauf.status).toBe(0);
    const neu = JSON.parse(readFileSync(join(heim, '.pavo/pavo.config.json'), 'utf8'));
    expect(neu).toMatchObject({ modus: 'home', modell: { name: 'altes-modell' } });
    expect(neu.rechner).toBeTruthy();
    expect(existsSync(join(heim, '.bpmn-werkbank/werkbank.config.json'))).toBe(false);
    expect(existsSync(join(heim, '.bpmn-werkbank/werkbank.config.json.alt'))).toBe(true);
    expect(liesKonfig(ort, heim)).toMatchObject({ modus: 'home', fehler: [] });
  });

  it('uebernimmt bei der Installation Konfiguration, entfernt alte Installation und alten Starter', () => {
    const wurzel = mkdtempSync(join(tmpdir(), 'pavo-umb-inst-'));
    const ort = paket(join(wurzel, 'quelle')), heim = join(wurzel, 'heim'), schreibtisch = join(heim, 'Desktop');
    const ziel = join(heim, 'Applications/PAVO'), altziel = join(heim, 'Applications/BPMN-Werkbank');
    mkdirSync(join(altziel, 'server'), { recursive: true }); mkdirSync(schreibtisch, { recursive: true }); mkdirSync(join(heim, '.bpmn-werkbank'));
    writeFileSync(join(altziel, 'server/server.mjs'), '// alt');
    writeFileSync(join(schreibtisch, 'BPMN-Werkbank.command'), `exec "${altziel}/start.command"`);
    writeFileSync(join(heim, '.bpmn-werkbank/werkbank.config.json'), JSON.stringify(altKonfig));
    const lauf = spawnSync('bash', [join(ort, 'installieren.command')], { env: umgebung(heim), encoding: 'utf8' });
    expect(lauf.status).toBe(0);
    expect(JSON.parse(readFileSync(join(heim, '.pavo/pavo.config.json'), 'utf8'))).toMatchObject({ modell: { name: 'altes-modell' } });
    expect(existsSync(join(heim, '.bpmn-werkbank'))).toBe(false);
    expect(existsSync(altziel)).toBe(false);
    expect(existsSync(join(schreibtisch, 'BPMN-Werkbank.command'))).toBe(false);
    expect(existsSync(join(schreibtisch, 'PAVO.command'))).toBe(true);
    expect(existsSync(join(ziel, 'server/server.mjs'))).toBe(true);
  });

  it('nimmt die Konfiguration aus dem alten Programmordner und laesst ein Paket darin unberuehrt', () => {
    const wurzel = mkdtempSync(join(tmpdir(), 'pavo-umb-paket-'));
    const heim = join(wurzel, 'heim'), altziel = join(heim, 'Applications/BPMN-Werkbank');
    const ort = paket(join(altziel, 'neues-paket'));
    writeFileSync(join(altziel, 'werkbank.config.json'), JSON.stringify(altKonfig));
    const lauf = spawnSync('bash', [join(ort, 'installieren.command')], { env: umgebung(heim, { PAVO_SCHREIBTISCH: join(wurzel, 'kein-schreibtisch') }), encoding: 'utf8' });
    expect(lauf.status).toBe(0);
    expect(JSON.parse(readFileSync(join(heim, '.pavo/pavo.config.json'), 'utf8'))).toMatchObject({ modell: { name: 'altes-modell' } });
    expect(existsSync(join(ort, 'server/server.mjs'))).toBe(true);
    expect(existsSync(join(heim, 'Applications/PAVO/server/server.mjs'))).toBe(true);
  });
});
