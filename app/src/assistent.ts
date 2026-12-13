// Assistent (nur Betriebsart home): fuehrt das Gespraech mit denselben Anweisungen, Skills und Formaten wie der
// Copilot-Agent "Prozessanalyst". Jede Ausgabe mit JSON-Block wird von der Werkbank geprueft; besteht sie nicht,
// geht die Fehlerliste zurueck an das Modell (hoechstens zwei Korrekturrunden). Ein gueltiges Ergebnis landet im Modell.
import anweisungen from '../../enterprise-agent/anweisungen.md?raw';
import skillAufnehmen from '../../enterprise-agent/skills/prozess-aufnehmen/SKILL.md?raw';
import skillUnterlagen from '../../enterprise-agent/skills/unterlagen-auswerten/SKILL.md?raw';
import skillAnalysieren from '../../enterprise-agent/skills/prozess-analysieren/SKILL.md?raw';
import skillAusgeben from '../../enterprise-agent/skills/ergebnis-ausgeben/SKILL.md?raw';
import formatProzess from '../prompts/ausgabeformat.md?raw';
import formatAnalyse from '../prompts/analyseformat.md?raw';
import vorspann from '../prompts/home-vorspann.md?raw';
import { h } from './dom';
import { t } from './i18n';
import { istAnalyse, pruefeAnalyse } from './analyse';
import { alsRoh } from './bearbeiten';
import { leseText, pruefe, type Befund, type Prozess } from './prozess';
import { aussenHinweis, gewaehltesModell, type Status } from './verbindung';
import { ENDUNGEN, leseUnterlage } from './unterlage';

export const WEGE = ['aufnehmen', 'unterlagen', 'analysieren', 'aendern'] as const;
export type Weg = (typeof WEGE)[number];
const MAX_UNTERLAGE = 200_000;
const MAX_KORREKTUREN = 2;
/** Der Server nimmt hoechstens 2 MB an; darunter bleibt Luft fuer die Antwortrunden. */
export const MAX_ANFRAGE = 1_800_000;

const ohneKopf = (skill: string): string => skill.replace(/^---[\s\S]*?---\s*/, '');
const WEG_TEXT: Record<Weg, string> = {
  aufnehmen: 'Weg A: Der Nutzer erzählt seinen Prozess. Nimm ihn im Gespräch auf.',
  unterlagen: 'Weg B: Der Nutzer liefert Unterlagen als Text. Werte sie aus und frage gezielt nach.',
  analysieren: 'Weg C: Analysiere den geladenen Prozess. Erst die Bewertung („Analyse abgeschlossen.“), danach die Lösungen mit dem Nutzer.',
  aendern: 'Weg D: Der Nutzer will den geladenen Prozess ändern. Gib danach die vollständige, korrigierte Prozessbeschreibung aus.',
};

/** Systemanweisung fuer das Modell: gleiche Texte wie beim Enterprise-Agenten, ergaenzt um Umgebung, Weg und geladenen Prozess. */
export function systemanweisung(weg: Weg, prozess: Prozess | null): string {
  const skills: Record<Weg, string[]> = {
    aufnehmen: [skillAufnehmen], unterlagen: [skillUnterlagen, skillAufnehmen], analysieren: [skillAnalysieren], aendern: [],
  };
  return [
    vorspann, anweisungen,
    ...skills[weg].map((s) => `# SKILL\n${ohneKopf(s)}`), `# SKILL\n${ohneKopf(skillAusgeben)}`,
    `# FORMAT PROZESSBESCHREIBUNG\n${formatProzess}`, ...(weg === 'analysieren' ? [`# FORMAT ANALYSE\n${formatAnalyse}`] : []),
    `# ARBEITSWEG\n${WEG_TEXT[weg]}`,
    ...(prozess ? [`# GELADENER PROZESS\n\`\`\`json\n${JSON.stringify(alsRoh(prozess))}\n\`\`\``] : []),
  ].join('\n\n---\n\n');
}

const WEG_AGENT: Record<Weg, string> = {
  aufnehmen: 'Weg A (Prozess im Gespräch aufnehmen)', unterlagen: 'Weg B (Unterlagen auswerten)',
  analysieren: 'Weg C (Prozess analysieren)', aendern: 'Weg D (Ergebnis ändern)',
};
/** Kopierweg: fertiger Auftrag fuer den Copilot-Agenten "Prozessanalyst". Die Werkbank sendet nichts; der Nutzer uebertraegt den Text selbst. */
export function copilotAuftrag(weg: Weg, wunsch: string, prozess: Prozess | null): string {
  const mitProzess = (weg === 'analysieren' || weg === 'aendern') && prozess;
  return [
    `Arbeite nach ${WEG_AGENT[weg]}.`,
    ...(wunsch.trim() ? [`${weg === 'aendern' ? 'ÄNDERUNG' : 'ANLIEGEN'}:\n${wunsch.trim()}`] : []),
    ...(mitProzess ? [`GELADENER PROZESS (prozess-json/1):\n\`\`\`json\n${JSON.stringify(alsRoh(prozess))}\n\`\`\``] : []),
    ...(weg === 'aendern' ? ['Ändere nur die genannten Stellen. Behalte alle übrigen ids und Texte unverändert.'] : []),
    `Gib das Ergebnis am Ende mit dem Skill ergebnis-ausgeben als vollständige Datei aus: Markdown mit genau einem json-Block (${weg === 'analysieren' ? 'analyse-json/1' : 'prozess-json/1'}). Ich füge sie in die BPMN-Werkbank ein, die sie prüft.`,
  ].join('\n\n');
}
/** Rueckmeldung an Modell oder Agent, wenn eine Ausgabe die Pruefung nicht besteht. */
export const pruefAuftrag = (zeilen: string[]): string =>
  `PRÜFUNG: Die Ausgabe besteht die Prüfung der Werkbank nicht.\n${zeilen.map((z) => `- ${z}`).join('\n')}\nGib das vollständige Ergebnis korrigiert erneut aus.`;

export type Urteil = { art: 'nichts' } | { art: 'ok'; was: 'prozess' | 'analyse'; name: string } | { art: 'fehler'; befunde: Befund[] };
/** Prueft eine Antwort des Modells. Text ohne JSON-Block ist Gespraech und kein Ergebnis. */
export function beurteile(antwort: string, ist: Prozess | null): Urteil {
  const g = leseText(antwort);
  // Ein begonnener, nicht geschlossener json-Block ist kein Gespraech, sondern ein abgebrochenes Ergebnis.
  const offen = (antwort.match(/```/g) ?? []).length % 2 === 1 && /```json[^`]*$/.test(antwort);
  if (!('roh' in g)) return g.code === 'kein_json' && !offen ? { art: 'nichts' } : { art: 'fehler', befunde: [offen ? { art: 'fehler', code: 'json_offen', werte: {} } : g] };
  if (istAnalyse(g.roh)) {
    if (!ist) return { art: 'fehler', befunde: [{ art: 'fehler', code: 'analyse_ohne_prozess', werte: {} }] };
    const e = pruefeAnalyse(g.roh, ist);
    // Wie beim Agenten zaehlt jede Abweichung der Analyse; sonst fiele ein falscher Schrittbezug stillschweigend weg.
    const strittig = e.befunde.filter((b) => b.art === 'fehler' || b.code !== 'analyse_anderer_prozess');
    return strittig.length || !e.analyse ? { art: 'fehler', befunde: strittig.length ? strittig : e.befunde } : { art: 'ok', was: 'analyse', name: ist.name };
  }
  const e = pruefe(g.roh);
  return e.prozess ? { art: 'ok', was: 'prozess', name: e.prozess.name } : { art: 'fehler', befunde: e.befunde.filter((b) => b.art === 'fehler') };
}

/** Liest den Antwortstrom (Server-Sent Events im OpenAI-Format) und meldet jedes Textstueck.
 *  Liefert den Grund des Endes ("stop", "length", ...); ein Fehlerereignis im Strom wird als Fehler geworfen. */
export async function liesStrom(antwort: Response, stueck: (text: string) => void): Promise<string> {
  const leser = antwort.body!.getReader();
  const dekoder = new TextDecoder();
  let rest = '', ende = '';
  for (;;) {
    const { done, value } = await leser.read();
    rest += dekoder.decode(value ?? new Uint8Array(), { stream: !done });
    const zeilen = rest.split('\n');
    rest = done ? '' : zeilen.pop()!;
    for (const zeile of zeilen) {
      const daten = zeile.startsWith('data:') ? zeile.slice(5).trim() : '';
      if (!daten || daten === '[DONE]') continue;
      let ereignis: { error?: { message?: unknown } | string; choices?: { delta?: { content?: unknown }; finish_reason?: unknown }[] };
      try { ereignis = JSON.parse(daten); } catch { continue; /* unvollstaendige oder fremde Zeile */ }
      if (ereignis?.error) throw new Error(String(typeof ereignis.error === 'string' ? ereignis.error : ereignis.error.message ?? 'error').slice(0, 300));
      const wahl = ereignis?.choices?.[0];
      if (typeof wahl?.delta?.content === 'string') stueck(wahl.delta.content);
      if (typeof wahl?.finish_reason === 'string') ende = wahl.finish_reason;
    }
    if (done) return ende;
  }
}

interface Nachricht {
  rolle: 'user' | 'assistant'; text: string; art?: 'pruefung'; unterlagen?: string[];
  /** Geht nicht (mehr) an das Modell: zu grosse Nachricht. */
  verworfen?: boolean;
  ergebnis?: { was: 'prozess' | 'analyse'; name: string }; fehler?: string; befunde?: Befund[];
}
export interface AssistentUmfeld {
  status(): Status; prozess(): Prozess | null; befundText(b: Befund): string;
  /** Uebernimmt ein geprueftes Ergebnis (Markdown mit JSON-Block) in die Werkbank. */
  uebernimm(name: string, markdown: string): Promise<boolean>;
  speichere(name: string, markdown: string): void; zurSeite(seite: string): void;
}

/** Einfache, sichere Darstellung von Markdown: Ueberschriften, Listen, Fettdruck. Kein HTML aus dem Modell. */
function alsElemente(text: string): HTMLElement[] {
  const fett = (zeile: string): (Node | string)[] => zeile.split(/\*\*(.+?)\*\*/g).map((teil, i) => (i % 2 ? h('strong', {}, teil) : teil));
  const teile: HTMLElement[] = [];
  let liste: HTMLElement | null = null;
  for (const zeile of text.replace(/```json[\s\S]*?(```|$)/g, '').split('\n')) {
    const punkt = /^\s*(?:[-*]|\d+[.)])\s+(.*)$/.exec(zeile);
    if (punkt) { if (!liste) { liste = h('ul', {}); teile.push(liste); } liste.append(h('li', {}, ...fett(punkt[1]))); continue; }
    liste = null;
    const kopf = /^#{1,6}\s+(.*)$/.exec(zeile);
    if (kopf) teile.push(h('p', { class: 'kopfzeile' }, h('strong', {}, kopf[1])));
    else if (zeile.trim()) teile.push(h('p', {}, ...fett(zeile)));
  }
  return teile;
}

export function erstelleAssistent(ziel: HTMLElement, u: AssistentUmfeld): { zeichne(): void; setzeWeg(w: Weg): void } {
  let weg: Weg = 'aufnehmen';
  let verlauf: Nachricht[] = [];
  let laeuft = false;
  let abbruch: AbortController | null = null;
  let korrekturen = 0;
  let anhang: { name: string; text: string }[] = [];
  let entwurf = '';
  // Kanal: "direkt" = eingerichtetes Sprachmodell oder Flow, "kopie" = Auftrag und Antwort von Hand ueber den Copilot-Agenten.
  // Gilt die Wahl des Nutzers; ohne Wahl der direkte Kanal, sobald einer eingerichtet ist (der Status kommt erst nach dem Start).
  let kanalWahlNutzer: 'direkt' | 'kopie' | null = null;
  let wunsch = '', kopieAntwort = '', kopieMeldung = '';
  let kopieUrteil: Urteil | { art: 'falsch'; erwartet: 'prozess' | 'analyse' } | { art: 'zeichnen' } | null = null;
  /** Der Prozess, zu dem das angezeigte Urteil gehoert; nach einem Modellwechsel gilt es nicht mehr. */
  let kopieStand: Prozess | null = null;
  /** Unterlagen, die gerade gelesen werden. */
  let liest = 0;

  const rolle = (n: Nachricht) => ({ role: n.rolle, content: n.text });
  // Leere Antworten (Fehler, Abbruch) und verworfene Nachrichten gehen nicht erneut an das Modell.
  const sendbar = (n: Nachricht) => !n.verworfen && !(n.rolle === 'assistant' && !n.text.trim());
  const letzteBlase = () => { const alle = ziel.querySelectorAll<HTMLElement>('.nachricht.modell .text'); return alle.length ? alle[alle.length - 1] : null; };

  async function frage(text: string, art?: 'pruefung', unterlagen?: string[]): Promise<void> {
    const eigene: Nachricht = { rolle: 'user', text, art, unterlagen };
    verlauf.push(eigene);
    const antwort: Nachricht = { rolle: 'assistant', text: '' };
    const nachrichten = [{ role: 'system', content: systemanweisung(weg, u.prozess()) }, ...verlauf.filter(sendbar).map(rolle)];
    const rumpf = JSON.stringify({ nachrichten, modell: gewaehltesModell() || undefined });
    verlauf.push(antwort);
    if (new Blob([rumpf]).size > MAX_ANFRAGE) { eigene.verworfen = true; antwort.fehler = t('assistent.zu_gross'); zeichne(); return; }
    laeuft = true; abbruch = new AbortController(); zeichne();
    let ende = '';
    try {
      const r = await fetch('api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abbruch.signal, body: rumpf });
      if (!r.ok) {
        const f = await r.json().catch(() => ({})) as { fehler?: string; status?: number };
        if (r.status === 413) eigene.verworfen = true;
        throw new Error(r.status === 413 ? t('assistent.zu_gross') : [f.fehler, f.status].filter(Boolean).join(' ') || String(r.status));
      }
      ende = await liesStrom(r, (stueck) => {
        antwort.text += stueck;
        // Die Blase wird je Stueck gesucht: ein Neuzeichnen (Sprache, Darstellung) haengt die alte ab.
        const blase = letzteBlase(), protokoll = ziel.querySelector<HTMLElement>('#chat-verlauf');
        if (blase) { blase.replaceChildren(...alsElemente(antwort.text)); if (protokoll) protokoll.scrollTop = protokoll.scrollHeight; }
      });
      if (!antwort.text.trim()) throw new Error(t('assistent.leer'));
    } catch (f) {
      antwort.fehler = abbruch.signal.aborted ? t('assistent.abgebrochen') : t('assistent.fehler', { grund: f instanceof Error ? f.message : String(f) });
    }
    laeuft = false; abbruch = null;
    if (antwort.fehler) { zeichne(); return; }
    // Vom Modell wegen seiner Laengengrenze abgeschnitten: eine Korrekturrunde wuerde genauso enden.
    if (ende === 'length') { antwort.fehler = t('assistent.abgeschnitten'); zeichne(); return; }
    const urteil = beurteile(antwort.text, u.prozess());
    if (urteil.art === 'ok') {
      korrekturen = 0;
      if (await u.uebernimm(`${urteil.name}${urteil.was === 'analyse' ? '_analyse' : ''}.md`, antwort.text)) antwort.ergebnis = { was: urteil.was, name: urteil.name };
      else antwort.fehler = t('assistent.nicht_uebernommen');
      zeichne();
    } else if (urteil.art === 'fehler') {
      antwort.befunde = urteil.befunde;
      if (korrekturen < MAX_KORREKTUREN) {
        korrekturen++;
        await frage(pruefAuftrag(urteil.befunde.map((b) => u.befundText(b))), 'pruefung');
      } else { antwort.fehler = t('assistent.pruefung_gescheitert', { anzahl: MAX_KORREKTUREN }); korrekturen = 0; zeichne(); }
    } else zeichne();
  }

  function sende(): void {
    const text = entwurf.trim();
    if (laeuft || liest > 0 || (!text && !anhang.length)) return;
    const voll = [text, ...anhang.map((a) => `UNTERLAGE ${a.name}:\n${a.text}`)].filter(Boolean).join('\n\n');
    const namen = anhang.map((a) => a.name);
    entwurf = ''; anhang = []; korrekturen = 0;
    void frage(voll, undefined, namen);
  }

  async function haengeAn(dateien: FileList | null): Promise<void> {
    const liste = [...(dateien ?? [])];
    if (!liste.length) return;
    // Solange gelesen wird, ist Senden gesperrt: sonst ginge die Nachricht ohne ihre Unterlage ab.
    liest += liste.length; zeichne();
    for (const datei of liste) {
      try {
        // Word und PDF werden hier im Browser in Text umgewandelt; an das Modell geht nur dieser Text.
        const u = await leseUnterlage(datei);
        if ('fehler' in u) alert(t(`assistent.anhang_${u.fehler}`, { name: datei.name }));
        else if (u.text.length > MAX_UNTERLAGE) alert(t('assistent.anhang_gross', { name: datei.name }));
        else anhang.push({ name: datei.name, text: u.text });
      } finally { liest--; }
    }
    zeichne();
  }

  function blase(n: Nachricht): HTMLElement | null {
    if (n.art === 'pruefung') return h('div', { class: 'nachricht system' }, t('assistent.korrektur'));
    const teile: (HTMLElement | null)[] = [h('div', { class: 'text' }, ...(n.rolle === 'assistant' ? alsElemente(n.text) : [h('p', {}, n.text.replace(/\n\nUNTERLAGE [\s\S]*$/, '').replace(/^UNTERLAGE [\s\S]*$/, ''))]))];
    if (n.unterlagen?.length) teile.push(h('p', { class: 'gedaempft klein' }, t('assistent.unterlagen', { namen: n.unterlagen.join(', ') })));
    if (n.ergebnis) {
      const e = n.ergebnis;
      teile.push(h('div', { class: 'ergebnis' }, h('strong', {}, t(`assistent.ergebnis_${e.was}`, { name: e.name })),
        h('button', { class: 'knopf klein-knopf', type: 'button', onclick: () => u.zurSeite(e.was === 'analyse' ? 'analyse' : 'modell') }, t(`assistent.ansehen_${e.was}`)),
        h('button', { class: 'knopf klein-knopf', type: 'button', onclick: () => u.speichere(`${e.name}${e.was === 'analyse' ? '_analyse' : ''}.md`, n.text) }, t('assistent.speichern'))));
    }
    if (n.fehler) teile.push(h('p', { class: 'fehlertext' }, n.fehler), n.befunde?.length ? h('ul', { class: 'befunde fehlerliste' }, ...n.befunde.map((b) => h('li', {}, u.befundText(b)))) : null);
    return h('div', { class: `nachricht ${n.rolle === 'user' ? 'nutzer' : 'modell'}` }, ...teile);
  }

  async function kopiere(text: string): Promise<boolean> {
    try { await navigator.clipboard.writeText(text); return true; } catch {
      // Ohne Zugriff auf die Zwischenablage: Text markieren, damit Strg+C genuegt.
      const feld = ziel.querySelector<HTMLTextAreaElement>('#kopie-text');
      if (feld) { feld.value = text; feld.focus(); feld.select(); }
      try { return document.execCommand('copy'); } catch { return false; }
    }
  }
  async function uebernimmKopie(): Promise<void> {
    const text = kopieAntwort;
    const urteil = beurteile(text, u.prozess());
    kopieMeldung = '';
    // Der Arbeitsweg bestimmt, was erwartet wird: eine Analyse ersetzt kein Modell und umgekehrt.
    const erwartet = weg === 'analysieren' ? 'analyse' : 'prozess';
    if (urteil.art === 'ok' && urteil.was !== erwartet) kopieUrteil = { art: 'falsch', erwartet };
    else if (urteil.art === 'ok') {
      if (await u.uebernimm(`${urteil.name}${urteil.was === 'analyse' ? '_analyse' : ''}.md`, text)) { kopieAntwort = ''; kopieUrteil = urteil; }
      else kopieUrteil = { art: 'zeichnen' };
    } else kopieUrteil = urteil;
    kopieStand = u.prozess();
    zeichne();
  }

  /** Kopierweg: Schritt 1 Auftrag kopieren, Schritt 2 Antwort einfuegen und pruefen lassen. */
  function zeichneKopie(kopf: HTMLElement, p: Prozess | null, brauchtProzess: boolean): void {
    const auftrag = copilotAuftrag(weg, wunsch, p);
    const feld = (id: string, wert: string, rest: Record<string, unknown>) => { const f = h('textarea', { class: 'eingabe', id, ...rest }); f.value = wert; return f; };
    const text = feld('kopie-text', auftrag, { rows: '6', readonly: true, 'aria-label': t('assistent.kopie_text') });
    const zeichen = h('span', { class: 'gedaempft klein', id: 'kopie-zeichen' }, t('assistent.kopie_zeichen', { anzahl: auftrag.length }));
    const kopieren = h('button', { class: 'knopf knopf-haupt', type: 'button', id: 'kopie-kopieren', onclick: async () => {
      const ok = await kopiere(copilotAuftrag(weg, wunsch, u.prozess()));
      kopieMeldung = t(ok ? 'assistent.kopie_kopiert' : 'assistent.kopie_von_hand');
      const m = ziel.querySelector('#kopie-meldung'); if (m) m.textContent = kopieMeldung;
    } }, t('assistent.kopie_kopieren'));
    kopieren.disabled = brauchtProzess;
    const uebernehmen = h('button', { class: 'knopf knopf-haupt', type: 'button', id: 'kopie-uebernehmen', onclick: () => void uebernimmKopie() }, t('assistent.kopie_uebernehmen'));
    uebernehmen.disabled = !kopieAntwort.trim();
    const k = kopieUrteil;
    const ergebnis = h('div', { id: 'kopie-ergebnis', 'aria-live': 'polite' });
    if (k?.art === 'ok') ergebnis.append(h('div', { class: 'ergebnis' }, h('strong', {}, t(`assistent.ergebnis_${k.was}`, { name: k.name })),
      h('button', { class: 'knopf klein-knopf', type: 'button', onclick: () => u.zurSeite(k.was === 'analyse' ? 'analyse' : 'modell') }, t(`assistent.ansehen_${k.was}`))));
    else if (k?.art === 'nichts') ergebnis.append(h('p', { class: 'fehlertext' }, t('assistent.kopie_kein_json')));
    else if (k?.art === 'falsch') ergebnis.append(h('p', { class: 'fehlertext' }, t(`assistent.kopie_erwartet_${k.erwartet}`)));
    else if (k?.art === 'zeichnen') ergebnis.append(h('p', { class: 'fehlertext' }, t('assistent.nicht_uebernommen')));
    else if (k?.art === 'fehler') {
      const zeilen = k.befunde.map((b) => u.befundText(b));
      ergebnis.append(h('p', { class: 'fehlertext' }, t('assistent.kopie_fehler')), h('ul', { class: 'befunde fehlerliste' }, ...zeilen.map((z) => h('li', {}, z))),
        h('div', { class: 'gruppe' }, h('button', { class: 'knopf', type: 'button', id: 'kopie-korrektur', onclick: async () => {
          const ok = await kopiere(pruefAuftrag(zeilen));
          kopieMeldung = t(ok ? 'assistent.kopie_korrektur_kopiert' : 'assistent.kopie_von_hand');
          const m = ziel.querySelector('#kopie-meldung'); if (m) m.textContent = kopieMeldung;
        } }, t('assistent.kopie_korrektur'))));
    }
    ziel.replaceChildren(kopf,
      h('div', { class: 'kachel' }, h('h2', {}, t('assistent.kopie_schritt1')), h('p', { class: 'gedaempft' }, t(`assistent.kopie_hilfe_${weg}`)),
        brauchtProzess ? h('p', { class: 'fehlertext' }, t('assistent.braucht_prozess')) : null,
        p && (weg === 'analysieren' || weg === 'aendern') ? h('p', {}, t('assistent.geladen', { name: p.name })) : null,
        h('label', { class: 'feld' }, h('span', {}, t(weg === 'aendern' ? 'assistent.kopie_wunsch_aendern' : 'assistent.kopie_wunsch')),
          feld('kopie-wunsch', wunsch, { rows: '3', placeholder: t(`assistent.platz_${weg}`), oninput: (ev: Event) => {
            wunsch = (ev.target as HTMLTextAreaElement).value;
            const neu = copilotAuftrag(weg, wunsch, u.prozess());
            text.value = neu; zeichen.textContent = t('assistent.kopie_zeichen', { anzahl: neu.length });
          } })),
        text, h('div', { class: 'gruppe' }, kopieren, zeichen),
        h('p', { id: 'kopie-meldung', 'aria-live': 'polite' }, kopieMeldung), h('p', { class: 'gedaempft klein' }, t('assistent.kopie_gross'))),
      h('div', { class: 'kachel' }, h('h2', {}, t('assistent.kopie_schritt2')), h('p', { class: 'gedaempft' }, t('assistent.kopie_schritt2_text')),
        feld('kopie-antwort', kopieAntwort, { rows: '6', 'aria-label': t('assistent.kopie_schritt2'), placeholder: t('assistent.kopie_antwort_platz'),
          oninput: (ev: Event) => { kopieAntwort = (ev.target as HTMLTextAreaElement).value; uebernehmen.disabled = !kopieAntwort.trim(); } }),
        h('div', { class: 'gruppe' }, uebernehmen), ergebnis));
  }

  function zeichne(): void {
    const s = u.status();
    const kanal: 'direkt' | 'kopie' = s.modell ? kanalWahlNutzer ?? 'direkt' : 'kopie';
    if (kopieUrteil && u.prozess() !== kopieStand) kopieUrteil = null;
    const p = u.prozess();
    const brauchtProzess = (weg === 'analysieren' || weg === 'aendern') && !p;
    const direktName = !s.modell ? t('assistent.kanal_aus') : s.modell.art === 'flow' ? t('assistent.kanal_flow') : t('assistent.kanal_modell');
    const kanalWahl = h('div', { class: 'schalter', role: 'group', id: 'kanal', 'aria-label': t('assistent.kanal') },
      ...(['direkt', 'kopie'] as const).map((k) => {
        const b = h('button', { type: 'button', 'data-wert': k, 'aria-pressed': String(k === kanal), onclick: () => { if (!laeuft) { kanalWahlNutzer = k; kopieMeldung = ''; zeichne(); } } }, k === 'direkt' ? direktName : t('assistent.kanal_kopie'));
        b.disabled = k === 'direkt' && !s.modell;
        return b;
      }));
    const aktiv = kanal === 'kopie' || !s.modell ? t('assistent.aktiv_kopie')
      : s.modell.art === 'flow' ? t('assistent.aktiv_flow', { host: s.modell.host })
      : t(s.modell.extern ? 'assistent.aktiv_modell_aussen' : 'assistent.aktiv_modell_lokal', { name: gewaehltesModell() || s.modell.name || '–', host: s.modell.host });
    const wahl = h('div', { class: 'schalter', role: 'group', id: 'weg', 'aria-label': t('assistent.weg') },
      ...WEGE.map((w) => h('button', { type: 'button', 'data-wert': w, 'aria-pressed': String(w === weg), onclick: () => { if (!laeuft) { weg = w; kopieUrteil = null; kopieMeldung = ''; zeichne(); } } }, t(`assistent.weg_${w}`))));
    const eingabe = h('textarea', { class: 'eingabe', id: 'chat-eingabe', rows: '3', placeholder: t(`assistent.platz_${weg}`), 'aria-label': t('assistent.eingabe'),
      oninput: (ev: Event) => { entwurf = (ev.target as HTMLTextAreaElement).value; },
      onkeydown: (ev: Event) => { const k = ev as KeyboardEvent; if (k.key === 'Enter' && !k.shiftKey) { k.preventDefault(); sende(); } } });
    eingabe.value = entwurf; eingabe.disabled = laeuft || brauchtProzess;
    const datei = h('input', { type: 'file', multiple: true, hidden: true, accept: ENDUNGEN.map((e) => `.${e}`).join(','), onchange: (ev: Event) => { const f = ev.target as HTMLInputElement; void haengeAn(f.files); f.value = ''; } });
    const knopf = (id: string, text: string, tu: () => void, klasse = 'knopf', aus = false) => { const k = h('button', { class: klasse, id, type: 'button', onclick: tu }, text); k.disabled = aus; return k; };
    const kanalZeile = h('div', { class: 'werkzeug' }, kanalWahl, h('span', { class: `modus ${kanal === 'kopie' ? 'enterprise' : s.modus}`, id: 'kanal-aktiv' }, aktiv));
    if (kanal === 'kopie' || !s.modell) { zeichneKopie(h('div', {}, kanalZeile, h('div', { class: 'werkzeug' }, wahl)), p, brauchtProzess); return; }
    ziel.replaceChildren(
      kanalZeile,
      h('div', { class: 'werkzeug' }, wahl, h('span', { class: 'fuell' }),
        knopf('chat-neu', t('assistent.neu'), () => { if (!laeuft) { verlauf = []; korrekturen = 0; zeichne(); } }, 'knopf', laeuft || !verlauf.length)),
      ...(s.modell.extern ? [aussenHinweis(s.modell.host)] : []),
      h('div', { class: 'kachel chat', id: 'chat-verlauf', 'aria-live': 'polite' },
        ...(verlauf.length ? verlauf.map(blase).filter((x): x is HTMLElement => x !== null)
          : [h('div', { class: 'chat-leer' }, h('h2', {}, t(`assistent.weg_${weg}`)), h('p', { class: 'gedaempft' }, t(`assistent.hilfe_${weg}`)),
              brauchtProzess ? h('p', { class: 'fehlertext' }, t('assistent.braucht_prozess')) : null,
              p && (weg === 'analysieren' || weg === 'aendern') ? h('p', {}, t('assistent.geladen', { name: p.name })) : null,
              weg === 'analysieren' && p ? knopf('chat-start', t('assistent.start_analyse'), () => { entwurf = t('assistent.start_analyse_text'); sende(); }, 'knopf knopf-haupt') : null)]),
        laeuft ? h('div', { class: 'nachricht system', id: 'chat-schreibt' }, t('assistent.schreibt')) : null),
      ...(anhang.length ? [h('p', { class: 'gedaempft klein', id: 'chat-anhang' }, t('assistent.unterlagen', { namen: anhang.map((a) => a.name).join(', ') }), ' ',
        h('button', { class: 'verweis', type: 'button', onclick: () => { anhang = []; zeichne(); } }, t('assistent.anhang_weg')))] : []),
      h('div', { class: 'chat-eingabe' }, eingabe, datei, h('div', { class: 'gruppe' },
        laeuft ? knopf('chat-stopp', t('assistent.stopp'), () => abbruch?.abort(), 'knopf knopf-gefahr') : knopf('chat-senden', t('assistent.senden'), sende, 'knopf knopf-haupt', brauchtProzess || liest > 0),
        knopf('chat-anhang-knopf', t('assistent.anhaengen'), () => datei.click(), 'knopf', laeuft || liest > 0),
        liest > 0 ? h('span', { class: 'gedaempft klein', id: 'chat-liest', 'aria-live': 'polite' }, t('assistent.liest', { anzahl: liest })) : null)),
    );
    const protokoll = ziel.querySelector<HTMLElement>('#chat-verlauf');
    if (protokoll) protokoll.scrollTop = protokoll.scrollHeight;
  }
  return { zeichne, setzeWeg: (w) => { if (!laeuft) { weg = w; kopieUrteil = null; zeichne(); } } };
}
