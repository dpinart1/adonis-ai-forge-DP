// Verbindungen der Werkbank: Betriebsart, Sprachmodell, lokale Schnittstelle (HTTP und MCP), n8n.
// Der Browser spricht nur mit dem eigenen Server; Adressen und Schluessel stehen in werkbank.config.json neben dem Server.
import { h } from './dom';
import { t } from './i18n';

export interface Status {
  modus: 'enterprise' | 'home' | 'flow'; server: string; api: boolean; konfigFehler: string[];
  modell: { art: 'openai' | 'flow'; host: string; name: string; extern: boolean; schluessel: boolean } | null;
  n8n: { host: string; extern: boolean } | null;
}
export const OHNE: Status = { modus: 'enterprise', server: '', api: false, konfigFehler: [], modell: null, n8n: null };

export async function ladeStatus(): Promise<Status> {
  try {
    const r = await fetch('api/status');
    if (!r.ok) return OHNE;
    const s = await r.json() as Partial<Status>;
    const m = s.modell ? { ...s.modell, art: s.modell.art === 'flow' ? 'flow' as const : 'openai' as const } : null;
    return { ...OHNE, ...s, modell: m, modus: s.modus === 'home' || s.modus === 'flow' ? s.modus : 'enterprise', konfigFehler: Array.isArray(s.konfigFehler) ? s.konfigFehler.map(String) : [] };
  } catch { return OHNE; }
}

const MODELL = 'bpmn-werkbank:modell';
export const gewaehltesModell = (): string => { try { return localStorage.getItem(MODELL) ?? ''; } catch { return ''; } };
const merkeModell = (name: string): void => { try { if (name) localStorage.setItem(MODELL, name); else localStorage.removeItem(MODELL); } catch { /* gilt nur fuer diese Sitzung */ } };

const karte = (titel: string, ...kinder: (Node | string | null)[]): HTMLElement => h('div', { class: 'kachel' }, h('h2', {}, titel), ...kinder);
const absatz = (text: string, klasse = ''): HTMLElement => h('p', klasse ? { class: klasse } : {}, text);
const code = (text: string): HTMLElement => h('pre', { class: 'code' }, text);
const paar = (titel: string, wert: Node | string): HTMLElement => h('div', { class: 'paar' }, h('dt', {}, titel), h('dd', {}, wert));
/** Hinweis, sobald Inhalte den Rechner verlassen. Wird auch im Assistenten und in der Fusszeile verwendet. */
export const aussenHinweis = (host: string): HTMLElement => h('div', { class: 'kachel aussen', role: 'note' }, h('strong', {}, t('verbindung.aussen_titel')), ' ', t('verbindung.aussen_text', { host }));

const BEISPIELE: [string, string][] = [
  ['Ollama', '{\n  "modus": "home",\n  "modell": { "adresse": "http://127.0.0.1:11434/v1", "name": "" }\n}'],
  ['LM Studio', '{\n  "modus": "home",\n  "modell": { "adresse": "http://127.0.0.1:1234/v1", "name": "" }\n}'],
  ['Power Automate (Enterprise)', '{\n  "modus": "flow",\n  "flow": { "adresse": "https://…/workflows/…/triggers/manual/paths/invoke?…&sig=…" }\n}'],
  ['OpenRouter', '{\n  "modus": "home",\n  "modell": { "adresse": "https://openrouter.ai/api/v1", "name": "anbieter/modell", "schluessel": "sk-or-..." }\n}'],
];

export function zeichneSprachmodell(ziel: HTMLElement, s: Status, neu: () => void): void {
  const teile: HTMLElement[] = [];
  teile.push(karte(t('verbindung.betriebsart'),
    h('p', {}, h('span', { class: `modus ${s.modus}` }, t(`verbindung.modus_${s.modus}`)), ' ', t(`verbindung.modus_${s.modus}_text`)),
    s.server === 'python' ? absatz(t('verbindung.python'), 'gedaempft') : null));
  if (s.konfigFehler.length) teile.push(h('div', { class: 'kachel hinweise' }, h('strong', {}, t('verbindung.konfig_fehler')), h('ul', { class: 'befunde' }, ...s.konfigFehler.map((f) => h('li', {}, f)))));
  if (s.modell?.art === 'flow') {
    const m = s.modell;
    const ergebnis = h('div', { id: 'modell-test', 'aria-live': 'polite' });
    // Der Test ist eine echte, kleine Anfrage an den Flow (verbraucht dort einen Lauf).
    const teste = async () => {
      ergebnis.replaceChildren(absatz(t('verbindung.teste'), 'gedaempft'));
      try {
        const r = await fetch('api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nachrichten: [{ role: 'system', content: 'Verbindungstest der BPMN-Werkbank.' }, { role: 'user', content: 'Antworte nur mit dem Wort OK.' }] }) });
        if (!r.ok) { const d = await r.json().catch(() => ({})) as { fehler?: string; status?: number; text?: string }; ergebnis.replaceChildren(absatz(t('verbindung.test_fehler', { grund: [d.fehler, d.status, d.text].filter(Boolean).join(' ') }), 'fehlertext')); return; }
        const text = await r.text();
        ergebnis.replaceChildren(absatz(t('verbindung.flow_ok', { zeichen: text.length })));
      } catch { ergebnis.replaceChildren(absatz(t('verbindung.test_fehler', { grund: '' }), 'fehlertext')); }
    };
    teile.push(karte(t('verbindung.flow'), absatz(t('verbindung.flow_text')),
      h('dl', { class: 'eckdaten' }, paar(t('verbindung.adresse'), m.host), paar(t('verbindung.schluessel'), t('verbindung.flow_schluessel'))),
      h('div', { class: 'gruppe' }, h('button', { class: 'knopf knopf-haupt', type: 'button', id: 'modell-testen', onclick: () => void teste() }, t('verbindung.testen'))), ergebnis));
    teile.push(aussenHinweis(m.host));
  } else if (s.modell) {
    const m = s.modell;
    const ergebnis = h('div', { id: 'modell-test', 'aria-live': 'polite' });
    const teste = async () => {
      ergebnis.replaceChildren(absatz(t('verbindung.teste'), 'gedaempft'));
      try {
        const r = await fetch('api/modelle');
        const daten = await r.json() as { modelle?: string[]; fehler?: string; status?: number; text?: string };
        if (!r.ok) { ergebnis.replaceChildren(absatz(t('verbindung.test_fehler', { grund: [daten.fehler, daten.status, daten.text].filter(Boolean).join(' ') }), 'fehlertext')); return; }
        const liste = daten.modelle ?? [];
        const wahl = h('select', { class: 'eingabe', id: 'modell-wahl', 'aria-label': t('verbindung.modell_wahl'), onchange: (ev: Event) => { merkeModell((ev.target as HTMLSelectElement).value); neu(); } },
          h('option', { value: '' }, t('verbindung.modell_vorgabe', { name: m.name || '–' })), ...liste.map((x) => h('option', { value: x }, x)));
        wahl.value = liste.includes(gewaehltesModell()) ? gewaehltesModell() : '';
        ergebnis.replaceChildren(absatz(t('verbindung.test_ok', { anzahl: liste.length })), h('label', { class: 'feld' }, h('span', {}, t('verbindung.modell_wahl')), wahl));
      } catch { ergebnis.replaceChildren(absatz(t('verbindung.test_fehler', { grund: '' }), 'fehlertext')); }
    };
    teile.push(karte(t('verbindung.modell'),
      h('dl', { class: 'eckdaten' }, paar(t('verbindung.adresse'), m.host), paar(t('verbindung.modellname'), gewaehltesModell() || m.name || t('verbindung.kein_name')),
        paar(t('verbindung.schluessel'), m.schluessel ? t('verbindung.hinterlegt') : t('verbindung.nicht_hinterlegt'))),
      h('div', { class: 'gruppe' }, h('button', { class: 'knopf knopf-haupt', type: 'button', id: 'modell-testen', onclick: () => void teste() }, t('verbindung.testen'))), ergebnis));
    if (m.extern) teile.push(aussenHinweis(m.host));
  }
  teile.push(karte(t('verbindung.einrichten'), absatz(t('verbindung.einrichten_text')), absatz(t('verbindung.einrichten_flow')),
    ...BEISPIELE.flatMap(([name, text]) => [h('h3', {}, name), code(text)]),
    absatz(t('verbindung.einrichten_schluessel'), 'gedaempft'), absatz(t('verbindung.einrichten_kontext'), 'gedaempft')));
  ziel.replaceChildren(...teile);
}

export function zeichneSchnittstellen(ziel: HTMLElement, s: Status): void {
  const basis = location.origin;
  const zeile = (pfad: string, text: string) => h('tr', {}, h('td', {}, h('code', {}, `POST ${pfad}`)), h('td', {}, text));
  ziel.replaceChildren(
    karte(t('schnitt.api'), absatz(t('schnitt.api_text')),
      s.api ? null : absatz(t('schnitt.api_fehlt'), 'fehlertext'),
      h('table', { class: 'liste' }, h('tbody', {},
        zeile('/api/pruefen', t('schnitt.pruefen')), zeile('/api/bpmn', t('schnitt.bpmn')), zeile('/api/steckbrief', t('schnitt.steckbrief')))),
      h('h3', {}, t('schnitt.beispiel')),
      code(`curl -s ${basis}/api/bpmn \\\n  -H "Content-Type: application/json" \\\n  -d "{\\"text\\": $(jq -Rs . < prozess.md)}"`),
      absatz(t('schnitt.api_schutz'), 'gedaempft')),
    karte(t('schnitt.mcp'), absatz(t('schnitt.mcp_text')),
      code('{\n  "mcpServers": {\n    "bpmn-werkbank": {\n      "command": "node",\n      "args": ["<Ordner der Werkbank>/server/mcp.mjs"]\n    }\n  }\n}'),
      h('h3', {}, t('schnitt.werkzeuge')),
      h('ul', { class: 'befunde' }, ...['format_lesen', 'prozess_pruefen', 'analyse_pruefen', 'bpmn_erzeugen', 'steckbrief_erzeugen'].map((w) => h('li', {}, h('code', {}, w), ' – ', t(`schnitt.w_${w}`)))),
      absatz(t('schnitt.mcp_lokal'), 'gedaempft')));
}

export interface N8nAktionen { prozess: (() => unknown) | null; analyse: (() => unknown) | null; name: string }
export function zeichneN8n(ziel: HTMLElement, s: Status, a: N8nAktionen): void {
  const meldung = h('div', { id: 'n8n-meldung', 'aria-live': 'polite' });
  const sende = async (art: string, inhalt: unknown) => {
    meldung.replaceChildren(absatz(t('n8n.sendet'), 'gedaempft'));
    try {
      const r = await fetch('api/n8n', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ art, name: a.name, inhalt }) });
      const daten = await r.json() as { ok?: boolean; status?: number; fehler?: string };
      meldung.replaceChildren(absatz(r.ok ? t('n8n.gesendet', { status: daten.status ?? 200 }) : t('n8n.fehler', { grund: String(daten.status ?? daten.fehler ?? r.status) }), r.ok ? '' : 'fehlertext'));
    } catch { meldung.replaceChildren(absatz(t('n8n.fehler', { grund: '' }), 'fehlertext')); }
  };
  const knopf = (id: string, text: string, art: string, quelle: (() => unknown) | null) => {
    const k = h('button', { class: 'knopf', type: 'button', id, onclick: () => { if (quelle) void sende(art, quelle()); } }, text);
    k.disabled = !s.n8n || !quelle;
    return k;
  };
  ziel.replaceChildren(
    karte(t('n8n.hin'), absatz(t('n8n.hin_text')),
      h('p', {}, h('span', { class: `modus ${s.n8n ? 'home' : 'enterprise'}` }, s.n8n ? t('n8n.bereit', { host: s.n8n.host }) : t('n8n.nicht_bereit'))),
      h('div', { class: 'gruppe' }, knopf('n8n-prozess', t('n8n.sende_prozess'), 'prozess', a.prozess), knopf('n8n-analyse', t('n8n.sende_analyse'), 'analyse', a.analyse)),
      meldung,
      h('h3', {}, t('n8n.einrichten')), code('{\n  "modus": "home",\n  "n8n": { "webhook": "http://127.0.0.1:5678/webhook/werkbank" }\n}'),
      h('h3', {}, t('n8n.inhalt')), code('{ "quelle": "bpmn-werkbank", "version": "…", "art": "prozess | analyse",\n  "name": "<Prozessname>", "inhalt": { …prozess-json/1 oder analyse-json/1… } }')),
    ...(s.n8n?.extern ? [aussenHinweis(s.n8n.host)] : []),
    karte(t('n8n.her'), absatz(t('n8n.her_text')),
      code(`HTTP Request\n  Method: POST\n  URL: ${location.origin}/api/bpmn\n  Body (JSON): { "text": "{{ $json.prozessbeschreibung }}" }`),
      absatz(t('n8n.her_hinweis'), 'gedaempft')));
}
