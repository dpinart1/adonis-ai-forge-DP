// Abnahme der Betriebsart home im echten Browser: Assistent, Korrekturrunde, Analyse, Unterlagen, Modellwahl, n8n.
// Das Sprachmodell und n8n sind Stellvertreter auf 127.0.0.1 mit festen Antworten; nichts verlaesst den Rechner.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { hostname, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const hier = fileURLToPath(new URL('.', import.meta.url));
const ausgabe = join(hier, 'ausgabe');
mkdirSync(ausgabe, { recursive: true });
const gut = readFileSync(join(hier, 'faelle/wohngeld_beantragen.md'), 'utf8');
const analyse = readFileSync(join(hier, 'faelle/wohngeld_beantragen_analyse.md'), 'utf8');
const kaputt = gut.replace('"weiter": ["k_einreichen"]', '"weiter": ["gibt_es_nicht"]');
if (kaputt === gut) throw new Error('Testvorlage passt nicht mehr zum Beispielprozess');

let geprueft = 0;
const fehler = [];
const pruefe = (bedingung, text) => { geprueft++; if (!bedingung) fehler.push(text); };

// ---------- Stellvertreter: Sprachmodell (OpenAI-Format) und n8n-Webhook ----------
const anfragen = [];
const webhook = [];
const flowAnfragen = [];
const oben = createServer((a, r) => {
  let roh = '';
  a.on('data', (d) => { roh += d; });
  a.on('end', () => {
    if (a.url === '/v1/models') { r.writeHead(200, { 'Content-Type': 'application/json' }); return r.end(JSON.stringify({ data: [{ id: 'eins' }, { id: 'zwei' }] })); }
    if (a.url === '/hook') { webhook.push(JSON.parse(roh)); r.writeHead(200); return r.end('ok'); }
    if (a.url.startsWith('/flow')) {
      // Stellvertreter fuer den Power-Automate-Flow: eine Anfrage, eine Antwort als JSON
      const f = JSON.parse(roh);
      flowAnfragen.push({ url: a.url, ...f });
      if (f.frage.includes('Flowfehler')) { r.writeHead(500); return r.end('kaputt sig=GEHEIM-SIG'); }
      r.writeHead(200, { 'Content-Type': 'application/json' });
      return r.end(JSON.stringify({ antwort: f.frage.includes('fertig') ? gut : 'Wer löst den Prozess aus?' }));
    }
    const daten = JSON.parse(roh);
    anfragen.push({ auth: a.headers.authorization ?? '', ...daten });
    const letzte = daten.messages.at(-1).content;
    if (letzte.includes('Modellfehler')) { r.writeHead(500); return r.end('kaputt'); }
    if (letzte.includes('langsam')) {
      // Antwort in zwei Teilen mit Pause: der erste Teil muss schon waehrend des Schreibens zu sehen sein
      r.writeHead(200, { 'Content-Type': 'text/event-stream' });
      r.write(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Erster Teil. ' } }] })}\n\n`);
      setTimeout(() => { r.end(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Zweiter Teil.' } }] })}\n\ndata: [DONE]\n\n`); }, 1500);
      return;
    }
    const text = letzte.includes('Umbenennen') ? gut.replace('"name": "Wohngeld beantragen"', '"name": "Wohngeld neu"')
      : letzte.startsWith('PRÜFUNG:') ? `Korrigiert.\n\n${gut}`
      : letzte.includes('fertig') ? kaputt
      : letzte.includes('Analysiere') ? analyse
      : letzte.includes('UNTERLAGE') ? 'Ich habe die Unterlage gelesen. **Wer** gibt den Antrag frei?'
      : '## Rahmen\n- Wer löst den Prozess aus?\n- Was ist das Ergebnis?';
    r.writeHead(200, { 'Content-Type': 'text/event-stream' });
    // In ungleichen Stuecken senden, auch mitten in einer Zeile, wie es ein echtes Modell tut
    const strom = [...text.matchAll(/[\s\S]{1,700}/g)].map((m) => `data: ${JSON.stringify({ choices: [{ delta: { content: m[0] } }] })}\n\n`).join('') + 'data: [DONE]\n\n';
    for (let i = 0; i < strom.length; i += 333) r.write(strom.slice(i, i + 333));
    r.end();
  });
});
await new Promise((ok) => oben.listen(0, '127.0.0.1', ok));
const o = `http://127.0.0.1:${oben.address().port}`;

const ordner = mkdtempSync(join(tmpdir(), 'werkbank-home-'));
const starte = (port, konfig) => new Promise((ok, nein) => {
  const datei = join(ordner, `k${port}.json`);
  writeFileSync(datei, JSON.stringify({ rechner: hostname(), ...konfig }));
  const p = spawn('node', [join(hier, '../server/server.mjs')], { env: { ...process.env, PORT: String(port), WERKBANK_CONFIG: datei } });
  let aus = '', err = '';
  p.stdout.on('data', (d) => { aus += d; if (aus.includes('laeuft')) ok({ p, aus: () => aus, fehler: () => err }); });
  p.stderr.on('data', (d) => { err += d; nein(new Error(String(d))); });
  setTimeout(() => nein(new Error('Server startet nicht')), 10000);
});
const lokal = await starte(4793, { modus: 'home', modell: { adresse: `${o}/v1`, name: 'eins', schluessel: 'sk-nur-im-server' }, n8n: { webhook: `${o}/hook` } });
const aussen = await starte(4794, { modus: 'home', modell: { adresse: 'https://openrouter.ai/api/v1', name: 'anbieter/modell', schluessel: 'sk-nur-im-server' } });
const flow = await starte(4795, { modus: 'flow', flow: { adresse: `${o}/flow/invoke?api-version=1&sig=GEHEIM-SIG` } });
const basis = 'http://127.0.0.1:4793';

const browser = await chromium.launch();
try {
  const kontext = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  const seite = await kontext.newPage();
  const konsole = [];
  const fremd = [];
  seite.on('console', (m) => { if (m.type() === 'error') konsole.push(m.text()); });
  seite.on('pageerror', (f) => konsole.push(String(f)));
  seite.on('request', (r) => { if (!r.url().startsWith(basis) && !r.url().startsWith('http://127.0.0.1:4794') && !r.url().startsWith('http://127.0.0.1:4795') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) fremd.push(r.url()); });
  seite.on('dialog', (d) => d.accept());

  await seite.goto(basis);
  await seite.waitForFunction(() => document.getElementById('kopf-modus').textContent === 'Home');
  pruefe(await seite.isHidden('#marke-assistent'), 'Assistent ist im Home-Setup als gesperrt markiert');
  pruefe((await seite.innerText('.seitenleiste-fuss')).includes('Keine Daten verlassen'), 'Lokales Modell: Fusszeile nennt den lokalen Betrieb nicht');
  const status = await (await seite.request.get(`${basis}/api/status`)).text();
  pruefe(!status.includes('sk-nur-im-server') && !(await seite.content()).includes('sk-nur-im-server'), 'Schluessel gelangt in den Browser');

  // Sprachmodell: Verbindung testen, Modell fuer diesen Browser waehlen
  await seite.click('.menue-punkt[data-seite="sprachmodell"]');
  pruefe(await seite.locator('#sprachmodell-inhalt .aussen').count() === 0, 'Lokales Modell wird als Aussenverbindung gemeldet');
  await seite.click('#modell-testen');
  await seite.waitForSelector('#modell-wahl');
  pruefe((await seite.innerText('#modell-test')).includes('2 Modelle'), 'Verbindungstest nennt die Modelle nicht');
  await seite.selectOption('#modell-wahl', 'zwei');

  // Assistent, Weg A: Rueckfrage, dann fehlerhaftes Ergebnis, Korrekturrunde, gueltiges Ergebnis im Modell
  await seite.click('.menue-punkt[data-seite="assistent"]');
  pruefe((await seite.innerText('#assistent-inhalt')).includes('zwei'), 'Gewaehltes Modell steht nicht am Assistenten');
  await seite.fill('#chat-eingabe', 'Ich möchte den Wohngeldantrag beschreiben.');
  await seite.press('#chat-eingabe', 'Enter');
  await seite.waitForSelector('.nachricht.modell li');
  pruefe(await seite.locator('.nachricht.modell li').count() === 2 && await seite.locator('.nachricht.modell strong').count() === 1 && !(await seite.innerText('.nachricht.modell')).includes('##'), 'Antwort wird nicht als Liste mit Ueberschrift dargestellt');
  pruefe(anfragen.at(-1).model === 'zwei' && anfragen.at(-1).auth === 'Bearer sk-nur-im-server' && anfragen.at(-1).stream === true, 'Anfrage an das Modell ohne gewaehltes Modell oder Schluessel');
  const system = anfragen.at(-1).messages[0];
  pruefe(system.role === 'system' && ['UMGEBUNG: BPMN-WERKBANK', '# GRUNDREGELN', 'Prozess im Gespräch aufnehmen', 'prozess-json/1', '# ARBEITSWEG', 'Weg A'].every((x) => system.content.includes(x)), 'Systemanweisung ohne Anweisungen, Skill oder Format des Agenten');
  pruefe(!system.content.includes('# GELADENER PROZESS\n') && !system.content.includes('# FORMAT ANALYSE'), 'Systemanweisung enthaelt beim Aufnehmen Analyseformat oder einen Prozess');
  await seite.fill('#chat-eingabe', 'Das war alles, fertig.');
  await seite.click('#chat-senden');
  await seite.waitForSelector('.ergebnis');
  pruefe(await seite.locator('.nachricht.system').count() === 1, 'Korrekturrunde wird im Gespraech nicht gezeigt');
  const pruefung = anfragen.at(-1).messages.at(-1).content;
  pruefe(pruefung.startsWith('PRÜFUNG:') && pruefung.includes('gibt_es_nicht'), `Fehlerliste geht nicht an das Modell (${pruefung.slice(0, 80)})`);
  pruefe(anfragen.length === 3, `Erwartet drei Anfragen an das Modell, es waren ${anfragen.length}`);
  pruefe(!(await seite.innerText('#chat-verlauf')).includes('"schritte"'), 'JSON-Block steht im Gespraech');
  pruefe(await seite.isVisible('#seite-assistent'), 'Uebernahme reisst den Nutzer aus dem Gespraech');
  const [gespeichert] = await Promise.all([seite.waitForEvent('download'), seite.locator('.ergebnis button').nth(1).click()]);
  pruefe(gespeichert.suggestedFilename() === 'Wohngeld beantragen.md' && readFileSync(await gespeichert.path(), 'utf8').includes('"format": "prozess-json/1"'), 'Ergebnis laesst sich nicht als Datei im Enterprise-Format speichern');
  await seite.locator('.ergebnis button').first().click();
  pruefe(await seite.isVisible('#seite-modell') && await seite.textContent('#prozessname') === 'Wohngeld beantragen' && await seite.locator('#leinwand .djs-shape').count() > 20, 'Ergebnis des Assistenten steht nicht im Modell');

  // Weg D: das Ergebnis ersetzt den Arbeitsstand, der vorige Prozess bleibt ueber "Rueckgaengig" erreichbar (Befund F4)
  await seite.click('.menue-punkt[data-seite="assistent"]');
  await seite.click('#weg button[data-wert="aendern"]');
  await seite.fill('#chat-eingabe', 'Umbenennen in Wohngeld neu.');
  await seite.click('#chat-senden');
  await seite.waitForFunction(() => document.querySelectorAll('.ergebnis').length === 2);
  await seite.click('.menue-punkt[data-seite="modell"]');
  pruefe(await seite.textContent('#prozessname') === 'Wohngeld neu' && await seite.isEnabled('#rueckgaengig'), 'Aenderung durch den Assistenten ist nicht geladen oder nicht rueckgaengig zu machen');
  await seite.click('#rueckgaengig');
  await seite.waitForFunction(() => document.getElementById('prozessname').textContent === 'Wohngeld beantragen').catch(() => {});
  pruefe(await seite.textContent('#prozessname') === 'Wohngeld beantragen', 'Rueckgaengig stellt den Prozess vor der Aenderung des Assistenten nicht wieder her');

  // Weg C: Analyse des geladenen Prozesses
  await seite.click('.menue-punkt[data-seite="analyse"]');
  pruefe(await seite.isVisible('#analyse-assistent'), 'Analyse mit dem Assistenten wird nicht angeboten');
  await seite.click('#analyse-assistent');
  pruefe(await seite.getAttribute('#weg button[data-wert="analysieren"]', 'aria-pressed') === 'true', 'Weg Analysieren ist nicht gewaehlt');
  await seite.click('#chat-neu');
  await seite.click('#chat-start');
  await seite.waitForSelector('.ergebnis');
  const systemC = anfragen.at(-1).messages[0].content;
  pruefe(['# GELADENER PROZESS\n```json', '"k_einreichen"', '# FORMAT ANALYSE', 'Weg C'].every((x) => systemC.includes(x)), 'Analyse: geladener Prozess oder Analyseformat fehlt in der Systemanweisung');
  await seite.locator('.ergebnis button').first().click();
  pruefe(await seite.isVisible('#seite-analyse') && await seite.locator('#befundliste article').count() > 0, 'Analyse des Assistenten steht nicht auf der Analyseseite');
  await seite.click('.menue-punkt[data-seite="modell"]');
  pruefe(await seite.isVisible('#sicht') && await seite.locator('#leinwand .djs-element.befund').count() > 0, 'Analyse des Assistenten markiert keine Schritte');
  await seite.screenshot({ path: join(ausgabe, 'home-modell.png') });

  // Unterlage anhaengen, Fehler des Modells, Abbruch der Bedienung ohne Prozess
  await seite.click('.menue-punkt[data-seite="assistent"]');
  await seite.click('#chat-neu');
  await seite.click('#weg button[data-wert="unterlagen"]');
  const notiz = join(ordner, 'notiz.txt');
  writeFileSync(notiz, 'Antrag kommt per Post. Sachbearbeitung prüft.');
  await seite.setInputFiles('#assistent-inhalt input[type="file"]', notiz);
  await seite.waitForSelector('#chat-anhang');
  await seite.fill('#chat-eingabe', 'Bitte auswerten.');
  await seite.click('#chat-senden');
  await seite.waitForSelector('.nachricht.modell strong');
  pruefe(anfragen.at(-1).messages.at(-1).content.includes('UNTERLAGE notiz.txt:\nAntrag kommt per Post.'), 'Unterlage geht nicht an das Modell');
  pruefe((await seite.innerText('.nachricht.nutzer')).includes('notiz.txt') && !(await seite.innerText('.nachricht.nutzer')).includes('per Post'), 'Unterlage wird im Gespraech nicht als Anhang gezeigt');
  await seite.screenshot({ path: join(ausgabe, 'home-assistent.png') });
  // Word und PDF: der Text wird im Browser herausgelesen und geht als Unterlage an das Modell
  await seite.setInputFiles('#assistent-inhalt input[type="file"]', [join(hier, 'faelle/unterlage.docx'), join(hier, 'faelle/unterlage.pdf')]);
  await seite.waitForFunction(() => document.getElementById('chat-anhang')?.textContent.includes('unterlage.pdf'));
  pruefe((await seite.innerText('#chat-anhang')).includes('unterlage.docx'), 'Word-Datei wird nicht als Anhang angenommen');
  await seite.fill('#chat-eingabe', 'Bitte beide auswerten.');
  await seite.click('#chat-senden');
  await seite.waitForFunction(() => document.querySelectorAll('.nachricht.nutzer').length === 2 && !document.getElementById('chat-schreibt'));
  const mitDateien = anfragen.at(-1).messages.at(-1).content;
  pruefe(mitDateien.includes('UNTERLAGE unterlage.docx:\nAblauf Reisekosten\n') && mitDateien.includes('Antrag prüfen | Teamleitung'), 'Text der Word-Datei geht nicht an das Modell');
  pruefe(mitDateien.includes('UNTERLAGE unterlage.pdf:\nAblauf Urlaubsantrag') && mitDateien.includes('Die Teamleitung genehmigt oder lehnt ab.'), `Text des PDF geht nicht an das Modell (${mitDateien.slice(-160)})`);
  pruefe(!mitDateien.includes('%PDF') && !mitDateien.includes('<w:'), 'Rohdaten der Datei gehen an das Modell');
  // Gescanntes PDF ohne Text: verstaendliche Meldung, kein leerer Anhang
  const meldungen = [];
  seite.on('dialog', (d) => { meldungen.push(d.message()); }); // angenommen wird der Dialog von der Behandlung weiter oben
  await seite.setInputFiles('#assistent-inhalt input[type="file"]', join(hier, 'faelle/unterlage_ohne_text.pdf'));
  await seite.waitForTimeout(1500);
  pruefe(meldungen.some((m) => m.includes('unterlage_ohne_text.pdf') && m.includes('keinen lesbaren Text')) && await seite.locator('#chat-anhang').count() === 0, `PDF ohne Text wird nicht verstaendlich abgelehnt (${meldungen.join(' / ')})`);
  await seite.fill('#chat-eingabe', 'Modellfehler');
  await seite.click('#chat-senden');
  await seite.waitForSelector('.nachricht .fehlertext');
  pruefe((await seite.innerText('.nachricht .fehlertext')).includes('nicht geantwortet') && await seite.isEnabled('#chat-senden'), 'Fehler des Modells wird nicht gemeldet oder sperrt die Eingabe');
  pruefe(!(await seite.innerText('#chat-verlauf')).includes('kaputt'), 'Fehlertext des Anbieters steht im Gespraech');
  // Nach dem Fehler: die leere Antwort geht nicht erneut an das Modell, und die naechste Antwort erscheint schon waehrend des Schreibens
  await seite.fill('#chat-eingabe', 'Bitte langsam antworten.');
  await seite.click('#chat-senden');
  await seite.waitForFunction(() => [...document.querySelectorAll('.nachricht.modell .text')].at(-1)?.textContent.includes('Erster Teil'), null, { timeout: 1200 }).catch(() => {});
  pruefe(await seite.locator('#chat-schreibt').count() === 1 && (await seite.locator('.nachricht.modell .text').last().innerText()).includes('Erster Teil'), 'Antwort erscheint nicht waehrend des Schreibens');
  await seite.waitForFunction(() => !document.getElementById('chat-schreibt'));
  pruefe((await seite.locator('.nachricht.modell .text').last().innerText()).includes('Zweiter Teil'), 'Antwort ist nach dem Strom unvollstaendig');
  pruefe(anfragen.at(-1).messages.every((n) => n.content.trim() !== ''), 'Leere Antwort nach einem Fehler geht erneut an das Modell');

  // n8n: Prozess an den hinterlegten Webhook
  await seite.click('.menue-punkt[data-seite="n8n"]');
  await seite.click('#n8n-prozess');
  await seite.waitForFunction(() => document.getElementById('n8n-meldung').textContent.includes('Gesendet'));
  pruefe(webhook.length === 1 && webhook[0].quelle === 'bpmn-werkbank' && webhook[0].art === 'prozess' && webhook[0].inhalt.format === 'prozess-json/1' && webhook[0].name === 'Wohngeld beantragen', 'n8n erhaelt den Prozess nicht');
  await seite.click('#n8n-analyse');
  await seite.waitForFunction(() => document.getElementById('n8n-meldung').textContent.includes('Gesendet'));
  await seite.waitForTimeout(200);
  pruefe(webhook.length === 2 && webhook[1].art === 'analyse' && Array.isArray(webhook[1].inhalt.befunde) && webhook[1].inhalt.format === 'analyse-json/1', 'n8n erhaelt die Analyse nicht im Format analyse-json/1');

  pruefe(konsole.filter((k) => !k.includes('502')).length === 0, `Konsolenfehler: ${konsole.slice(0, 3).join(' | ')}`);
  pruefe(fremd.length === 0, `Anfragen des Browsers nach aussen: ${fremd.slice(0, 3).join(', ')}`);

  // Modell ausserhalb des Rechners: deutlicher Hinweis, ohne dass eine Verbindung aufgebaut wird
  pruefe(aussen.aus().includes('ACHTUNG') && aussen.aus().includes('openrouter.ai'), 'Server warnt beim Start nicht vor der Aussenverbindung');
  await seite.goto('http://127.0.0.1:4794/#assistent');
  await seite.waitForSelector('#assistent-inhalt .aussen');
  pruefe((await seite.innerText('#assistent-inhalt .aussen')).includes('openrouter.ai') && (await seite.innerText('.seitenleiste-fuss')).includes('openrouter.ai'), 'Hinweis auf die Aussenverbindung fehlt am Assistenten oder in der Fusszeile');
  await seite.click('.menue-punkt[data-seite="sprachmodell"]');
  pruefe(await seite.locator('#sprachmodell-inhalt .aussen').count() === 1, 'Hinweis auf die Aussenverbindung fehlt bei der Einrichtung');
  pruefe(fremd.length === 0, 'Browser spricht selbst mit dem Anbieter');

  // Betriebsart flow: Firmen-KI ueber einen Power-Automate-Flow, angezeigt und im Assistenten nutzbar
  const F = 'http://127.0.0.1:4795';
  await seite.goto(`${F}/#assistent`);
  await seite.waitForFunction(() => document.getElementById('kopf-modus').textContent === 'Enterprise + Flow');
  await seite.waitForSelector('#kanal');
  pruefe(await seite.isHidden('#marke-assistent') && await seite.getAttribute('#kanal button[data-wert="direkt"]', 'aria-pressed') === 'true' && (await seite.textContent('#kanal button[data-wert="direkt"]')) === 'Power Automate'
    && (await seite.textContent('#kanal-aktiv')).includes('Power-Automate-Flow'), 'Flow: aktiver Kanal wird nicht angezeigt');
  await seite.fill('#chat-eingabe', 'Bestellung von Büromaterial');
  await seite.click('#chat-senden');
  await seite.waitForFunction(() => document.getElementById('chat-verlauf').textContent.includes('Wer löst den Prozess aus?'));
  const fa = flowAnfragen[0];
  pruefe(flowAnfragen.length === 1 && fa.url.includes('sig=GEHEIM-SIG') && fa.quelle === 'bpmn-werkbank' && fa.frage === 'Bestellung von Büromaterial' && fa.gespraech === 'NUTZER:\nBestellung von Büromaterial'
    && fa.anweisung.length > 5000 && fa.anweisung.includes('# ARBEITSWEG') && fa.nachrichten.length === 1, 'Flow erhaelt Anweisung, Gespraech oder Frage nicht');
  await seite.fill('#chat-eingabe', 'fertig');
  await seite.click('#chat-senden');
  await seite.waitForFunction(() => document.getElementById('prozessname').textContent === 'Wohngeld beantragen');
  pruefe(flowAnfragen.at(-1).gespraech.includes('ASSISTENT:\nWer löst den Prozess aus?\n\nNUTZER:\nfertig'), 'Flow erhaelt den Gespraechsverlauf nicht');
  await seite.fill('#chat-eingabe', 'Flowfehler');
  await seite.click('#chat-senden');
  await seite.waitForFunction(() => document.querySelector('#chat-verlauf .fehlertext') !== null);
  pruefe((await seite.innerText('#chat-verlauf .fehlertext')).includes('flow 500'), 'Flow: Fehler wird nicht mit Status gemeldet');
  const flowStatus = await (await seite.request.get(`${F}/api/status`)).text();
  pruefe(![flowStatus, await seite.content(), flow.aus(), flow.fehler()].some((x) => x.includes('GEHEIM')), 'Flow: Schluessel der Adresse gelangt in Browser oder Protokoll');
  pruefe(flow.fehler().includes('Flow antwortet mit 500') && flow.fehler().includes('sig=***'), 'Flow: Fehler steht nicht geschwaerzt im Protokoll des Servers');
  await seite.click('.menue-punkt[data-seite="sprachmodell"]');
  pruefe((await seite.innerText('#sprachmodell-inhalt')).includes('Enterprise + Flow') && await seite.locator('#sprachmodell-inhalt .aussen').count() === 1, 'Flow: Einrichtungsseite zeigt Betriebsart oder Hinweis nicht');
  await seite.click('#modell-testen');
  await seite.waitForFunction(() => document.getElementById('modell-test').textContent.includes('Der Flow hat geantwortet'));
  // Der Nutzer entscheidet: Wechsel auf den Kopierweg, ohne dass etwas gesendet wird
  await seite.click('.menue-punkt[data-seite="assistent"]');
  const vorher = flowAnfragen.length;
  await seite.click('#kanal button[data-wert="kopie"]');
  pruefe(await seite.isVisible('#kopie-kopieren') && await seite.locator('#chat-eingabe').count() === 0 && (await seite.textContent('#kanal-aktiv')).includes('Kopierweg'), 'Flow: Wechsel auf den Kopierweg fehlt');
  await seite.click('#kanal button[data-wert="direkt"]');
  pruefe(await seite.isVisible('#chat-eingabe') && (await seite.innerText('#chat-verlauf')).includes('Wer löst den Prozess aus?') && flowAnfragen.length === vorher, 'Flow: Rueckwechsel verliert das Gespraech oder sendet');
  await seite.screenshot({ path: join(ausgabe, 'flow-assistent.png') });
  pruefe(konsole.filter((k) => !k.includes('502')).length === 0, `Konsolenfehler (flow): ${konsole.slice(0, 3).join(' | ')}`);
  pruefe(fremd.length === 0, 'Browser spricht in der Betriebsart flow nach aussen');
} finally {
  await browser.close();
  lokal.p.kill(); aussen.p.kill(); flow.p.kill(); oben.close();
}

console.log(`e2e (home): ${geprueft} Pruefungen, ${fehler.length} Fehler`);
if (fehler.length) { console.error(fehler.map((f) => `  - ${f}`).join('\n')); process.exit(1); }
