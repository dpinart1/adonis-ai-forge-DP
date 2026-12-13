#!/usr/bin/env node
// BPMN-Werkbank als MCP-Server (stdio). Stellt Pruefung, BPMN-Erzeugung und Steckbrief als Werkzeuge bereit,
// damit ein Agent (z. B. Claude Desktop, VS Code, n8n) sein Ergebnis selbst pruefen und in BPMN ueberfuehren kann.
// Rechnet nur lokal, oeffnet keine Netzwerkverbindung und liest oder schreibt keine Dateien.
import { createInterface } from 'node:readline';
import * as kern from './kern.mjs';

const VERSIONEN = ['2025-06-18', '2025-03-26', '2024-11-05'];
const eingabe = (zusatz = {}) => ({
  type: 'object', required: ['text', ...Object.keys(zusatz)],
  properties: { text: { type: 'string', description: 'Prozessbeschreibung: Markdown mit genau einem json-Block im Format prozess-json/1 oder reines JSON.' }, ...zusatz },
});
const WERKZEUGE = [
  { name: 'format_lesen', description: 'Liefert die verbindliche Formatbeschreibung fuer Prozessbeschreibung (prozess-json/1) oder Analyse (analyse-json/1). Vor dem ersten Erzeugen lesen.',
    inputSchema: { type: 'object', properties: { art: { type: 'string', enum: ['prozess', 'analyse'] } }, required: ['art'] },
    tu: (a) => ({ text: kern.FORMATE[a.art === 'analyse' ? 'analyse' : 'prozess'] }) },
  { name: 'prozess_pruefen', description: 'Prueft eine Prozessbeschreibung. Liefert Fehler (verhindern das Modell), Hinweise aus den Modellierungsregeln, Kennzahlen und das Qualitaetsurteil.',
    inputSchema: eingabe(), tu: (a) => ohneProzess(kern.pruefeProzess(a.text)) },
  { name: 'analyse_pruefen', description: 'Prueft eine Analyse (analyse-json/1) gegen ihren Ist-Prozess.',
    inputSchema: eingabe({ ist: { type: 'string', description: 'Der Ist-Prozess, auf den sich die Analyse bezieht (prozess-json/1).' } }), tu: (a) => kern.pruefeAnalyseText(a.text, a.ist) },
  { name: 'bpmn_erzeugen', description: 'Erzeugt aus einer Prozessbeschreibung eine BPMN-2.0-Datei mit Diagrammdaten (XML als Text).',
    inputSchema: eingabe(), tu: (a) => { const e = kern.bpmn(a.text); return e.ok ? { text: e.bpmn } : e; } },
  { name: 'steckbrief_erzeugen', description: 'Erzeugt aus einer Prozessbeschreibung einen Prozesssteckbrief als Markdown.',
    inputSchema: eingabe(), tu: (a) => { const e = kern.steckbriefText(a.text); return e.ok ? { text: e.steckbrief } : e; } },
];
const ohneProzess = ({ prozess: _weg, ...rest }) => rest;

const sende = (nachricht) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...nachricht })}\n`);
createInterface({ input: process.stdin }).on('line', (zeile) => {
  if (!zeile.trim()) return;
  let n;
  try { n = JSON.parse(zeile); } catch { return sende({ id: null, error: { code: -32700, message: 'Parse error' } }); }
  if (!n || typeof n !== 'object' || Array.isArray(n)) return sende({ id: null, error: { code: -32600, message: 'Invalid Request' } });
  if (n.id === undefined || n.id === null) return; // Benachrichtigung: keine Antwort
  const ok = (result) => sende({ id: n.id, result });
  switch (n.method) {
    case 'initialize':
      return ok({ protocolVersion: VERSIONEN.includes(n.params?.protocolVersion) ? n.params.protocolVersion : VERSIONEN[0],
        capabilities: { tools: {} }, serverInfo: { name: 'bpmn-werkbank', version: '1' },
        instructions: 'Erst format_lesen, dann das Ergebnis mit prozess_pruefen pruefen, bis es ohne Fehler ist; danach bpmn_erzeugen.' });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: WERKZEUGE.map(({ tu: _tu, ...w }) => w) });
    case 'tools/call': {
      const w = WERKZEUGE.find((x) => x.name === n.params?.name);
      if (!w) return sende({ id: n.id, error: { code: -32602, message: `Unbekanntes Werkzeug: ${n.params?.name}` } });
      try {
        const e = w.tu(n.params?.arguments ?? {});
        return ok({ content: [{ type: 'text', text: typeof e.text === 'string' ? e.text : JSON.stringify(e, null, 2) }], isError: e.ok === false });
      } catch (f) { return ok({ content: [{ type: 'text', text: String(f?.message ?? f) }], isError: true }); }
    }
    default: return sende({ id: n.id, error: { code: -32601, message: `Method not found: ${n.method}` } });
  }
});
