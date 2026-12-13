// Abnahme Slice S1 im echten Browser. Aufruf: node tests/e2e.mjs [node|python]
// Braucht das gebaute Paket (dist/) und Playwright. Schreibt Bildschirmfotos nach tests/ausgabe/.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const art = process.argv[2] ?? 'node';
const hier = fileURLToPath(new URL('.', import.meta.url));
const beispiele = join(hier, '../../Create_BPMN');
const ausgabe = join(hier, 'ausgabe');
mkdirSync(ausgabe, { recursive: true });
const port = art === 'python' ? 4792 : 4791;
const basis = `http://127.0.0.1:${port}`;

let geprueft = 0;
const fehler = [];
const pruefe = (bedingung, text) => { geprueft++; if (!bedingung) fehler.push(text); };

const prozess = art === 'python'
  ? spawn('python3', [join(hier, '../server/server.py')], { env: { ...process.env, PORT: String(port) } })
  : spawn('node', [join(hier, '../server/server.mjs')], { env: { ...process.env, PORT: String(port) } });
await new Promise((ok, nein) => {
  prozess.stdout.on('data', (d) => { if (String(d).includes('laeuft')) ok(); });
  prozess.stderr.on('data', (d) => nein(new Error(String(d))));
  setTimeout(() => nein(new Error('Server startet nicht')), 10000);
});

const browser = await chromium.launch();
try {
  const kontext = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  const seite = await kontext.newPage();
  const konsole = [];
  const fremd = [];
  seite.on('console', (m) => { if (m.type() === 'error') konsole.push(m.text()); });
  seite.on('pageerror', (f) => konsole.push(String(f)));
  seite.on('request', (r) => { if (!r.url().startsWith(basis) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) fremd.push(r.url()); });

  const antwort = await seite.goto(basis);
  const csp = antwort.headers()['content-security-policy'] ?? '';
  pruefe(csp.includes("connect-src 'self'"), `Sicherheitskopfzeile fehlt (${art})`);
  pruefe((await seite.request.get(`${basis}/assets/`)).status() >= 400, 'Verzeichnisliste wird ausgeliefert');
  pruefe((await seite.request.get(`${basis}/..%2f..%2fpackage.json`)).status() >= 400, 'Pfad ausserhalb von dist erreichbar');

  // Ausgangszustand: System-Theme dunkel, Deutsch, leere Flaeche
  pruefe(await seite.getAttribute('html', 'data-theme') === 'dunkel', 'System-Theme dunkel wird nicht uebernommen');
  pruefe(await seite.isVisible('#leer'), 'Leerer Zustand fehlt');
  pruefe((await seite.textContent('#oeffnen')) === 'Datei öffnen', 'Deutsche Beschriftung fehlt');

  // Alle Beispielmodelle laden
  const dateien = readdirSync(beispiele).filter((f) => f.endsWith('.bpmn')).sort();
  pruefe(dateien.length >= 11, `Nur ${dateien.length} Beispielmodelle gefunden`);
  for (const datei of dateien) {
    await seite.setInputFiles('#datei', join(beispiele, datei));
    await seite.waitForFunction((n) => document.getElementById('dateiname').textContent.startsWith(n) || !document.getElementById('fehler').hidden, datei);
    const formen = await seite.locator('#leinwand .djs-shape').count();
    pruefe(await seite.isHidden('#fehler') && formen > 5, `${datei}: nicht dargestellt (${formen} Formen)`);
    const box = await seite.evaluate(() => { const b = document.querySelector('#leinwand .viewport').getBoundingClientRect(); const l = document.getElementById('leinwand').getBoundingClientRect(); return b.left >= l.left - 1 && b.right <= l.right + 1 && b.width > l.width * 0.4; });
    pruefe(box, `${datei}: nach dem Laden nicht in die Flaeche eingepasst`);
  }

  // Ein Modell genauer: Aufgabe anklicken, Beschreibung und Verbindungen in der Sidebar
  await seite.setInputFiles('#datei', join(beispiele, 'ADONIS_KO_Geschaeftsprozess_auditieren.bpmn'));
  await seite.waitForFunction(() => document.getElementById('dateiname').textContent.startsWith('ADONIS_KO_Geschaeftsprozess'));
  const aufgabe = seite.locator('#leinwand .djs-shape[data-element-id]').filter({ has: seite.locator('rect[rx="10"]') }).first();
  await aufgabe.click();
  const detail = () => seite.locator('#detail').innerText();
  let text = await detail();
  pruefe(/AUFGABE/i.test(text), 'Sidebar zeigt den Elementtyp nicht');
  pruefe(/POOL/i.test(text) && /BESCHREIBUNG/i.test(text), 'Sidebar zeigt Pool oder Beschreibung nicht');
  pruefe(!text.includes('keine Beschreibung hinterlegt'), 'Vorhandene Beschreibung der Aufgabe wird nicht angezeigt');
  pruefe(/VORGÄNGER|NACHFOLGER/i.test(text), 'Sidebar zeigt keine Verbindungen');
  pruefe(await seite.locator('#leinwand .gewaehlt').count() === 1, 'Gewaehltes Element ist nicht markiert');
  await seite.screenshot({ path: join(ausgabe, `${art}-dunkel-de.png`) });

  // Sprung ueber eine Verbindung waehlt das Nachbarelement
  const vorher = await seite.locator('#detail h2').innerText();
  await seite.locator('#detail li button').first().click();
  pruefe((await seite.locator('#detail h2').innerText()) !== vorher, 'Sprung zum Nachbarelement wechselt die Auswahl nicht');

  // Zoom
  const zoom = () => seite.locator('#zoom-wert').innerText().then((s) => parseInt(s, 10));
  const z0 = await zoom();
  await seite.click('#zoom-rein');
  const z1 = await zoom();
  pruefe(z1 > z0, `Vergroessern wirkt nicht (${z0} -> ${z1})`);
  await seite.click('#zoom-raus'); await seite.click('#zoom-raus');
  pruefe(await zoom() < z1, 'Verkleinern wirkt nicht');
  await seite.mouse.move(600, 450); await seite.mouse.wheel(0, -400);
  await seite.click('#zoom-passend');
  pruefe(await zoom() === z0, 'Einpassen stellt den Ausgangszoom nicht wieder her');

  // Theme hell: Diagramm wird neu eingefaerbt, Auswahl bleibt
  const strich = () => seite.locator('#leinwand .djs-shape rect[rx="10"]').first().evaluate((r) => getComputedStyle(r).stroke);
  const dunkelStrich = await strich();
  await seite.click('#kopf-theme button[data-wert="hell"]');
  await seite.waitForFunction(() => document.documentElement.dataset.theme === 'hell');
  await seite.waitForTimeout(300);
  pruefe(await strich() !== dunkelStrich, 'Diagrammfarben folgen dem Theme nicht');
  pruefe(await seite.locator('#leinwand .gewaehlt').count() === 1, 'Auswahl geht beim Theme-Wechsel verloren');

  // Sprache Englisch
  await seite.click('#kopf-sprache button[data-wert="en"]');
  pruefe((await seite.textContent('#oeffnen')) === 'Open file', 'Englische Beschriftung fehlt');
  text = await detail();
  pruefe(/DESCRIPTION/i.test(text), 'Sidebar wird nicht uebersetzt');
  pruefe(await seite.getAttribute('html', 'lang') === 'en', 'lang-Attribut folgt der Sprache nicht');
  await seite.screenshot({ path: join(ausgabe, `${art}-hell-en.png`) });

  // Glossar mit Suche
  await seite.click('.menue-punkt[data-seite="glossar"]');
  const alle = await seite.locator('#glossar-liste article').count();
  pruefe(alle >= 20, `Glossar hat nur ${alle} Eintraege`);
  await seite.fill('#glossar-suche', 'Nachrichtenfluss');
  pruefe(await seite.locator('#glossar-liste article').count() === 1, 'Glossarsuche findet den deutschen Begriff nicht in der englischen Ansicht');
  await seite.fill('#glossar-suche', 'zzzz');
  pruefe(await seite.locator('#glossar-liste article').count() === 0, 'Glossarsuche filtert nicht');
  await seite.fill('#glossar-suche', '');

  // Einstellungen bleiben nach dem Neuladen erhalten
  await seite.click('.menue-punkt[data-seite="einstellungen"]');
  await seite.click('#einstellungen button[data-wert="petrol"]');
  await seite.click('#einstellungen button[data-wert="gross"]');
  await seite.reload();
  pruefe(await seite.getAttribute('html', 'data-theme') === 'hell' && await seite.getAttribute('html', 'lang') === 'en', 'Theme oder Sprache ueberleben das Neuladen nicht');
  pruefe(await seite.isVisible('#seite-einstellungen'), 'Seite ueberlebt das Neuladen nicht');
  pruefe(await seite.getAttribute('#einstellungen button[data-wert="petrol"]', 'aria-pressed') === 'true', 'Akzentfarbe ueberlebt das Neuladen nicht');
  await seite.screenshot({ path: join(ausgabe, `${art}-einstellungen.png`) });

  // Zuruecksetzen mit Rueckfrage: Abbrechen aendert nichts, Bestaetigen setzt zurueck
  seite.once('dialog', (d) => d.dismiss());
  await seite.click('#einst-reset');
  pruefe(await seite.getAttribute('html', 'lang') === 'en', 'Abgebrochenes Zuruecksetzen hat trotzdem zurueckgesetzt');
  seite.once('dialog', (d) => d.accept());
  await seite.click('#einst-reset');
  pruefe(await seite.getAttribute('html', 'lang') === 'de' && await seite.getAttribute('html', 'data-theme') === 'dunkel', 'Zuruecksetzen stellt Deutsch und System-Theme nicht wieder her');

  // Fehlerpfade ohne geladenes Modell: falsche Endung, kaputter Inhalt, BPMN ohne Diagrammdaten
  await seite.reload();
  await seite.click('.menue-punkt[data-seite="modell"]');
  const faelle = [
    ['notiz.txt', 'Schritt 1: Antrag pruefen'],
    ['kaputt.bpmn', '<definitions><process'],
    ['ohne-diagramm.bpmn', '<?xml version="1.0"?><definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" id="d"><process id="p"><task id="t" name="A"/></process></definitions>'],
  ];
  for (const [name, inhalt] of faelle) {
    const pfad = join(ausgabe, name);
    writeFileSync(pfad, inhalt);
    await seite.setInputFiles('#datei', pfad);
    await seite.waitForSelector('#fehler:not([hidden])', { timeout: 5000 }).catch(() => {});
    pruefe(await seite.isVisible('#fehler') && (await seite.textContent('#fehler-text')).includes(name), `${name}: keine verstaendliche Fehlermeldung`);
    pruefe((await seite.textContent('#dateiname')) === '', `${name}: Kopfzeile zeigt weiter ein geladenes Modell`);
  }
  await seite.screenshot({ path: join(ausgabe, `${art}-fehler.png`) });
  // Nach einem Fehler laesst sich wieder ein gutes Modell laden
  await seite.setInputFiles('#datei', join(beispiele, dateien[0]));
  await seite.waitForFunction((n) => document.getElementById('dateiname').textContent.startsWith(n), dateien[0]);
  pruefe(await seite.isHidden('#fehler'), 'Fehlermeldung bleibt nach erfolgreichem Laden stehen');
  // Dieselben Fehler, waehrend ein Modell geladen ist (Entscheidung zu Befund F8): das Modell bleibt, der Fehler steht darueber
  const formenVorher = await seite.locator('#leinwand .djs-shape').count();
  for (const [name] of faelle) {
    await seite.setInputFiles('#datei', join(ausgabe, name));
    await seite.waitForFunction((n) => document.getElementById('ladefehler').textContent.includes(n), name, { timeout: 5000 }).catch(() => {});
    pruefe(await seite.isVisible('#ladefehler') && (await seite.innerText('#ladefehler')).includes(name) && (await seite.innerText('#ladefehler-bleibt')).includes('unverändert geladen'), `${name}: Ladefehler bei geladenem Modell wird nicht gemeldet`);
    pruefe(await seite.isHidden('#fehler') && (await seite.textContent('#dateiname')).startsWith(dateien[0]) && await seite.isEnabled('#export')
      && await seite.locator('#leinwand .djs-shape').count() === formenVorher, `${name}: Ladefehler verwirft oder leert das geladene Modell`);
  }
  await seite.click('#ladefehler-zu');
  pruefe(await seite.isHidden('#ladefehler'), 'Ladefehler laesst sich nicht ausblenden');

  // ---------- Prozessbeschreibung (Markdown mit Prozess-JSON) einlesen ----------
  pruefe(await seite.isDisabled('#export') === false, 'Export ist bei geladenem Modell gesperrt');
  const faelle2 = join(hier, 'faelle');
  for (const f of readdirSync(faelle2).filter((x) => x.endsWith('.md') && !x.endsWith('_analyse.md')).sort()) {
    await seite.setInputFiles('#datei', join(faelle2, f));
    await seite.waitForFunction((n) => document.getElementById('dateiname').textContent.startsWith(n) || !document.getElementById('fehler').hidden, f);
    pruefe(await seite.isHidden('#fehler') && await seite.locator('#leinwand .djs-shape').count() > 10, `${f}: aus der Prozessbeschreibung entsteht kein Diagramm`);
    const ueberblick = await seite.locator('#detail').innerText();
    pruefe(/PROZESS/i.test(ueberblick) && /Pools/.test(ueberblick), `${f}: Ueberblick ueber den Prozess fehlt in der Sidebar`);
    await seite.screenshot({ path: join(ausgabe, `${art}-${f.replace('.md', '')}.png`) });
  }
  // Aufgabe im erzeugten Modell: Beschreibung aus dem JSON steht in der Sidebar
  await seite.locator('#leinwand .djs-shape[data-element-id^="S_"]').filter({ has: seite.locator('rect[rx="10"]') }).first().click();
  const erzeugt = await seite.locator('#detail').innerText();
  pruefe(/AUFGABE/i.test(erzeugt) && /LANE/i.test(erzeugt) && !erzeugt.includes('keine Beschreibung hinterlegt'), 'Beschreibung aus dem Prozess-JSON fehlt in der Sidebar');

  // Export: Datei wird geladen, ist BPMN und laesst sich wieder oeffnen
  const [herunter] = await Promise.all([seite.waitForEvent('download'), seite.click('#export')]);
  const exportPfad = join(ausgabe, 'export.bpmn');
  await herunter.saveAs(exportPfad);
  pruefe(herunter.suggestedFilename().endsWith('.bpmn'), `Exportdatei heisst ${herunter.suggestedFilename()}`);
  pruefe(readFileSync(exportPfad, 'utf8').includes('<bpmn:definitions') && readFileSync(exportPfad, 'utf8').includes('bpmndi:BPMNShape'), 'Export ist kein BPMN mit Diagrammdaten');
  await seite.setInputFiles('#datei', exportPfad);
  await seite.waitForFunction(() => document.getElementById('dateiname').textContent.startsWith('export.bpmn'));
  pruefe(await seite.locator('#leinwand .djs-shape').count() > 10, 'Exportierte Datei laesst sich nicht wieder oeffnen');

  // Hinweise: Modell entsteht, Hinweisleiste erscheint und laesst sich ausblenden
  const roh = JSON.parse(/```json\n([\s\S]*?)```\s*$/.exec(readFileSync(join(hier, '../prompts/ausgabeformat.md'), 'utf8').split('### Regeln')[0])[1]);
  const schreibe = (name, objekt) => { const pfad = join(ausgabe, name); writeFileSync(pfad, typeof objekt === 'string' ? objekt : JSON.stringify(objekt)); return pfad; };
  const mitHinweis = structuredClone(roh); mitHinweis.schritte[1].beschreibung = '';
  await seite.setInputFiles('#datei', schreibe('hinweis.json', mitHinweis));
  await seite.waitForSelector('#hinweise:not([hidden])');
  pruefe((await seite.innerText('#hinweise')).includes('1 Hinweise'), 'Hinweisleiste zeigt die Anzahl nicht');
  await seite.click('#hinweise summary');
  pruefe((await seite.innerText('#hinweise')).includes('k_antrag'), 'Hinweis nennt den betroffenen Schritt nicht');
  await seite.click('#hinweise button');
  pruefe(await seite.isHidden('#hinweise'), 'Hinweisleiste laesst sich nicht ausblenden');

  // Fehler in der Prozessbeschreibung bei geladenem Modell (Entscheidung zu Befund F8): Liste der Fehler, das Modell bleibt unveraendert
  const kaputt = structuredClone(roh); kaputt.schritte[0].weiter = ['nirgends']; kaputt.nachrichten[0].nach = 'k_ende';
  const nameVorher = await seite.textContent('#prozessname');
  await seite.setInputFiles('#datei', schreibe('fehler.json', kaputt));
  await seite.waitForSelector('#ladefehler:not([hidden])');
  const bleibt = await seite.innerText('#ladefehler');
  pruefe(bleibt.includes('fehler.json') && bleibt.includes('nirgends') && await seite.locator('#ladefehler li').count() >= 2, 'Fehlerliste fehlt, wenn ein Modell geladen ist');
  pruefe(await seite.isHidden('#fehler') && await seite.isEnabled('#export') && nameVorher.length > 3 && await seite.textContent('#prozessname') === nameVorher
    && (await seite.textContent('#dateiname')).startsWith('hinweis.json') && await seite.locator('#leinwand .djs-shape').count() > 5, 'Fehlerhafte Datei verwirft das geladene Modell');
  await seite.screenshot({ path: join(ausgabe, `${art}-ladefehler.png`) });
  // Ohne geladenes Modell wie bisher: kein Modell, Liste der Fehler, Export gesperrt
  await seite.reload();
  await seite.setInputFiles('#datei', schreibe('fehler.json', kaputt));
  await seite.waitForSelector('#fehler:not([hidden])');
  const fehlerText = await seite.innerText('#fehler');
  pruefe(fehlerText.includes('fehler.json') && await seite.locator('#fehler-liste li').count() >= 2, 'Fehlerliste der Prozessbeschreibung fehlt');
  pruefe(fehlerText.includes('nirgends'), 'Fehler nennt den unbekannten Folgeschritt nicht');
  pruefe(await seite.isDisabled('#export'), 'Export ist nach einem Fehler nicht gesperrt');
  pruefe(await seite.isHidden('#hinweise'), 'Hinweisleiste eines frueheren Modells bleibt stehen');
  await seite.setInputFiles('#datei', schreibe('ohne-json.md', '# Notiz\n\nSchritt 1: Antrag pruefen'));
  await seite.waitForFunction(() => document.getElementById('fehler').innerText.includes('ohne-json.md'));
  pruefe((await seite.innerText('#fehler')).includes('JSON-Block'), 'Markdown ohne JSON-Block wird nicht verstaendlich abgelehnt');
  await seite.screenshot({ path: join(ausgabe, `${art}-prozessfehler.png`) });
  await seite.setInputFiles('#datei', join(faelle2, 'wohngeld_beantragen.md'));
  await seite.waitForFunction(() => document.getElementById('dateiname').textContent.startsWith('wohngeld'));

  // ---------- Bestehendes BPMN bearbeiten (ohne Sprachmodell) ----------
  await seite.setInputFiles('#datei', join(beispiele, 'ADONIS_KO_Wohnsitz_anmelden.bpmn'));
  await seite.waitForFunction(() => document.getElementById('dateiname').textContent.startsWith('ADONIS_KO_Wohnsitz'));
  pruefe(await seite.isDisabled('#export-json') === false, 'Bestandsmodell wird nicht in das Prozess-JSON uebernommen');
  pruefe(await seite.isDisabled('#rueckgaengig'), 'Rueckgaengig ist ohne Aenderung aktiv');
  const aufgaben = () => seite.locator('#leinwand .djs-shape').filter({ has: seite.locator('rect[rx="10"]') });
  const anzahlVorher = await aufgaben().count();
  await aufgaben().first().click();
  pruefe(await seite.isVisible('#b-name') && (await seite.innerText('#detail')).includes('neu berechnet'), 'Bearbeitungsformular oder Layout-Hinweis fehlt beim Bestandsmodell');
  const alterName = await seite.inputValue('#b-name');
  pruefe(alterName.length > 3, 'Formular zeigt den Namen des Schritts nicht');
  await seite.fill('#b-name', 'Abnahmeschritt gegenlesen');
  await seite.fill('#b-beschreibung', 'Korrigierte Beschreibung aus der Abnahme.');
  await seite.fill('#b-merkmale', 'System: Meldeportal');
  await seite.click('#b-uebernehmen');
  await seite.waitForFunction(() => document.querySelector('#leinwand')?.textContent.includes('Abnahmeschritt'));
  let nachher = await seite.innerText('#detail');
  pruefe(nachher.includes('Korrigierte Beschreibung aus der Abnahme.') && nachher.includes('System: Meldeportal'), 'Geaenderte Beschreibung oder Merkmale fehlen nach dem Uebernehmen');
  pruefe(await seite.inputValue('#b-name') === 'Abnahmeschritt gegenlesen' && await seite.locator('#leinwand .gewaehlt').count() === 1, 'Geaenderter Schritt bleibt nicht ausgewaehlt');
  pruefe(await aufgaben().count() === anzahlVorher, 'Aendern veraendert die Zahl der Aufgaben');
  pruefe(!(await seite.innerText('#detail')).includes('neu berechnet'), 'Layout-Hinweis bleibt nach der Neuberechnung stehen');

  // Schritt einfuegen: neuer Schritt ist ausgewaehlt und laesst sich gleich benennen
  await seite.click('#b-einfuegen');
  await seite.waitForFunction((n) => document.querySelectorAll('#leinwand .djs-shape rect[rx="10"]').length === n + 1, anzahlVorher);
  pruefe(await seite.inputValue('#b-name') === 'Neuer Schritt', 'Eingefuegter Schritt ist nicht ausgewaehlt');
  pruefe((await seite.innerText('#detail')).includes('Abnahmeschritt gegenlesen'), 'Eingefuegter Schritt haengt nicht hinter dem bearbeiteten Schritt');

  // Ungueltige Aenderung: Fehler am Formular, Modell bleibt
  await seite.selectOption('#b-typ', 'ende');
  await seite.click('#b-uebernehmen');
  await seite.waitForSelector('#b-fehler');
  pruefe((await seite.innerText('#b-fehler')).includes('Endereignis'), 'Ungueltige Aenderung wird nicht begruendet abgelehnt');
  pruefe(await aufgaben().count() === anzahlVorher + 1, 'Ungueltige Aenderung hat das Modell veraendert');

  // Loeschen mit Rueckfrage, dann zweimal rueckgaengig bis zum Stand nach der ersten Aenderung
  await seite.selectOption('#b-typ', 'aufgabe');
  seite.once('dialog', (d) => d.accept());
  await seite.click('#b-loeschen');
  await seite.waitForFunction((n) => document.querySelectorAll('#leinwand .djs-shape rect[rx="10"]').length === n, anzahlVorher);
  await seite.click('#rueckgaengig');
  await seite.waitForFunction((n) => document.querySelectorAll('#leinwand .djs-shape rect[rx="10"]').length === n + 1, anzahlVorher);
  await seite.click('#rueckgaengig'); await seite.waitForTimeout(300);
  await seite.click('#rueckgaengig');
  await seite.waitForFunction((alt) => { const text = document.querySelector('#leinwand')?.textContent.replace(/\s+/g, '') ?? ''; return text.includes(alt.replace(/\s+/g, '')) && !text.includes('Abnahmeschritt'); }, alterName);
  pruefe(await seite.isDisabled('#rueckgaengig'), 'Rueckgaengig bleibt nach dem letzten Schritt aktiv');

  // Pool umbenennen und Prozess-JSON exportieren
  // Ein Pool ist nur an seiner Beschriftungsleiste am linken Rand anklickbar
  const poolRand = await seite.locator('#leinwand .djs-shape[data-element-id^="P_"] .djs-visual > rect').first().boundingBox();
  await seite.mouse.click(poolRand.x + 4, poolRand.y + poolRand.height / 2);
  await seite.waitForSelector('#b-name');
  pruefe(/POOL/i.test(await seite.locator('#detail .typ').innerText()), 'Klick auf die Pool-Leiste waehlt den Pool nicht');
  await seite.fill('#b-name', 'Bürgerin oder Bürger');
  await seite.click('#b-uebernehmen');
  await seite.waitForFunction(() => document.querySelector('#leinwand')?.textContent.includes('Bürgerin oder Bürger'));
  const [jsonDatei] = await Promise.all([seite.waitForEvent('download'), seite.click('#export-json')]);
  const jsonPfad = join(ausgabe, 'export.json');
  await jsonDatei.saveAs(jsonPfad);
  const exportiert = JSON.parse(readFileSync(jsonPfad, 'utf8'));
  pruefe(exportiert.format === 'prozess-json/1' && exportiert.pools.some((x) => x.name === 'Bürgerin oder Bürger'), 'Exportiertes Prozess-JSON enthaelt die Aenderung nicht');
  await seite.setInputFiles('#datei', jsonPfad);
  await seite.waitForFunction(() => document.getElementById('dateiname').textContent.startsWith('export.json'));
  pruefe(await seite.isHidden('#fehler') && await aufgaben().count() === anzahlVorher, 'Exportiertes Prozess-JSON laesst sich nicht wieder einlesen');
  await aufgaben().first().click();
  await seite.screenshot({ path: join(ausgabe, `${art}-bearbeiten.png`) });

  // Modell, das nicht in das Prozess-JSON passt: Ansicht ja, Bearbeiten nein, mit Begruendung
  await seite.setInputFiles('#datei', schreibe('nur-ansicht.bpmn', '<?xml version="1.0"?><definitions xmlns="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" id="d" targetNamespace="x"><process id="p"><task id="t1" name="Allein"/></process><bpmndi:BPMNDiagram id="dg"><bpmndi:BPMNPlane id="pl" bpmnElement="p"><bpmndi:BPMNShape id="t1_di" bpmnElement="t1"><dc:Bounds x="100" y="100" width="100" height="80"/></bpmndi:BPMNShape></bpmndi:BPMNPlane></bpmndi:BPMNDiagram></definitions>'));
  await seite.waitForFunction(() => document.getElementById('dateiname').textContent.startsWith('nur-ansicht'));
  pruefe(await seite.locator('#leinwand .djs-shape').count() === 1 && await seite.isDisabled('#export-json'), 'Nicht uebernehmbares Modell: Ansicht fehlt oder Bearbeiten ist frei');
  await seite.click('#hinweise summary');
  pruefe((await seite.innerText('#hinweise')).includes('nur anzeigen'), 'Grund fuer die reine Ansicht fehlt');
  await seite.locator('#leinwand .djs-shape').first().click();
  pruefe(await seite.locator('#b-name').count() === 0, 'Bearbeitungsformular erscheint bei reiner Ansicht');
  await seite.setInputFiles('#datei', join(faelle2, 'wohngeld_beantragen.md'));
  await seite.waitForFunction(() => document.getElementById('dateiname').textContent.startsWith('wohngeld'));

  // ---------- Analyse: Kennzahlen, Analyse dazuladen, Ist und Soll, Report ----------
  const analyseDatei = join(faelle2, 'wohngeld_beantragen_analyse.md');
  await seite.click('.menue-punkt[data-seite="analyse"]');
  pruefe(await seite.locator('#kennzahlen .kennzahl').count() === 9, 'Kennzahlen aus dem Modell fehlen');
  pruefe((await seite.innerText('#kennzahlen [data-kennzahl="aufgaben"] .wert')).trim() === '11', 'Kennzahl Aufgaben stimmt nicht');
  pruefe(await seite.isDisabled('#report') && await seite.isHidden('#sicht'), 'Report oder Ist/Soll sind ohne Analyse frei');
  await seite.setInputFiles('#datei', analyseDatei);
  await seite.waitForSelector('#befundliste article');
  pruefe(await seite.locator('#bewertung .bewertung-zeile').count() === 6, 'Bewertung nach sechs Dimensionen fehlt');
  pruefe(await seite.locator('#befundliste article').count() === 7 && await seite.locator('#massnahmen article').count() === 3, 'Befunde oder Massnahmen unvollstaendig');
  pruefe((await seite.innerText('#kennzahlen [data-kennzahl="aufgaben"] .wert')).includes('→'), 'Kennzahlen zeigen den Soll-Wert nicht');
  pruefe(await seite.locator('#analyse-inhalt .hinweise').count() === 0, 'Durchgespielte Analyse erzeugt Hinweise');
  pruefe((await seite.textContent('#dateiname')) === '' && await seite.isEnabled('#report'), 'Analyse ersetzt den geladenen Prozess oder Report bleibt gesperrt');
  // Vom Befund zum Schritt im Ist-Diagramm
  await seite.locator('#befundliste .verweis').first().click();
  await seite.waitForSelector('#leinwand .djs-element.befund');
  pruefe(await seite.isVisible('#seite-modell') && (await seite.innerText('#detail h2')) === 'Antrag einreichen', 'Sprung vom Befund zum Schritt fehlt');
  pruefe(await seite.locator('#leinwand .djs-element.befund').count() >= 10, 'Schritte mit Befund sind nicht markiert');
  pruefe(await seite.isVisible('#sicht') && await seite.isVisible('#legende'), 'Umschalter Ist/Soll oder Legende fehlt');
  await seite.screenshot({ path: join(ausgabe, `${art}-analyse-ist.png`) });
  // Soll: neue und geaenderte Schritte markiert, nur Ansicht, Export des Soll-Prozesses
  await seite.click('#sicht button[data-wert="soll"]');
  await seite.waitForSelector('#leinwand .djs-element.neu');
  pruefe(await seite.locator('#leinwand .djs-element.befund').count() === 0 && await seite.locator('#leinwand .djs-element.geaendert').count() > 0, 'Soll-Diagramm traegt falsche Marken');
  pruefe((await seite.innerText('#leinwand')).replace(/\s/g, '').includes('Vollständigkeit'), 'Neuer Schritt fehlt im Soll-Diagramm');
  // Ein geaenderter Schritt existiert auch im Ist-Prozess: gerade dort darf kein Formular erscheinen.
  await seite.locator('#leinwand .djs-element.geaendert').first().click();
  await seite.waitForFunction(() => document.querySelector('#detail h2')?.textContent === 'Antrag und Unterlagen prüfen');
  pruefe(await seite.locator('#b-name').count() === 0 && await seite.isDisabled('#rueckgaengig'), 'Soll-Prozess laesst sich bearbeiten');
  const [sollDatei] = await Promise.all([seite.waitForEvent('download'), seite.click('#export')]);
  const sollPfad = join(ausgabe, 'soll.bpmn');
  await sollDatei.saveAs(sollPfad);
  pruefe(sollDatei.suggestedFilename() === 'wohngeld_beantragen_soll.bpmn' && readFileSync(sollPfad, 'utf8').includes('Vollständigkeit'), 'Export in der Soll-Ansicht liefert nicht den Soll-Prozess');
  await seite.screenshot({ path: join(ausgabe, `${art}-analyse-soll.png`) });
  // Report: eigenstaendige Datei mit beiden Diagrammen
  await seite.click('.menue-punkt[data-seite="analyse"]');
  await seite.screenshot({ path: join(ausgabe, `${art}-analyse.png`), fullPage: true });
  const [reportDatei] = await Promise.all([seite.waitForEvent('download'), seite.click('#report')]);
  const reportPfad = join(ausgabe, 'report.html');
  await reportDatei.saveAs(reportPfad);
  const reportText = readFileSync(reportPfad, 'utf8');
  pruefe((reportText.match(/<svg/g) ?? []).length === 2 && reportText.includes('Prozessanalyse: Wohngeld beantragen'), 'Report ohne Titel oder ohne beide Diagramme');
  pruefe(/class="[^"]*\bbefund\b/.test(reportText) && /class="[^"]*\bneu\b/.test(reportText), 'Diagramme im Report tragen keine Marken');
  pruefe(!/<script|\bsrc=|href="http/.test(reportText), 'Report laedt etwas nach oder enthaelt Skript');
  const reportSeite = await kontext.newPage();
  await reportSeite.goto(`file://${reportPfad}`);
  pruefe(await reportSeite.locator('svg').count() === 2 && await reportSeite.evaluate(() => [...document.querySelectorAll('svg')].every((x) => x.getBoundingClientRect().width > 300)), 'Diagramme im Report werden nicht dargestellt');
  await reportSeite.screenshot({ path: join(ausgabe, `${art}-report.png`), fullPage: true });
  await reportSeite.close();
  // Bearbeiten des Ist-Prozesses behaelt die Analyse; ein neuer Prozess verwirft sie
  await seite.click('.menue-punkt[data-seite="modell"]');
  await seite.click('#sicht button[data-wert="ist"]');
  await seite.waitForSelector('#leinwand .djs-element.befund');
  await seite.locator('#leinwand .djs-element.befund').first().click();
  pruefe(await seite.locator('#b-name').count() === 1, 'Ist-Prozess laesst sich nach der Analyse nicht mehr bearbeiten');
  // Analyse ohne Prozess: verstaendliche Meldung statt Fehlerseite
  await seite.reload();
  await seite.setInputFiles('#datei', analyseDatei);
  await seite.waitForSelector('#analyse-fehler');
  pruefe((await seite.innerText('#analyse-fehler')).includes('zuerst den Prozess') && await seite.isHidden('#fehler'), 'Analyse ohne Prozess wird nicht erklaert');
  await seite.setInputFiles('#datei', join(faelle2, 'wohngeld_beantragen.md'));
  await seite.waitForFunction(() => document.getElementById('dateiname').textContent.startsWith('wohngeld'));
  pruefe(await seite.isHidden('#sicht'), 'Neuer Prozess behaelt die alte Analyse');


  // ---------- Orientierung, Lesehilfen, Tafel, Import und Export ----------
  const rohSchluessel = /\b(menue|modell|tafel|assistent|daten|start|verbindung|schnitt|n8n|analyse|steckbrief|pruef|bearbeiten|detail)\.[a-z][a-z_0-9]+\b/;
  pruefe(await seite.locator('.menue-punkt').count() === 10 && await seite.locator('.menue-gruppe').count() === 4, 'Seitenleiste hat nicht zehn Punkte in vier Gruppen');
  pruefe(await seite.locator('.menue-punkt svg').count() === 10, 'Menuepunkte ohne Symbol');
  for (const [punkt, titel] of [['start', 'Start'], ['assistent', 'Assistent'], ['daten', 'Import & Export'], ['sprachmodell', 'Sprachmodell'], ['schnittstellen', 'API & MCP'], ['n8n', 'n8n'], ['analyse', 'Analyse'], ['modell', 'Modell']]) {
    await seite.click(`.menue-punkt[data-seite="${punkt}"]`);
    pruefe(await seite.textContent('#seitentitel') === titel && await seite.isVisible(`#seite-${punkt}`), `Seite ${punkt} oeffnet nicht`);
    const text = await seite.innerText('main');
    pruefe(text.trim().length > 40 && !rohSchluessel.test(text), `Seite ${punkt}: leer oder unuebersetzter Schluessel (${rohSchluessel.exec(text)?.[0] ?? ''})`);
  }
  // Betriebsart: ohne Konfiguration enterprise, auf beiden Servern; der Assistent ist erklaert statt bedienbar
  pruefe(await seite.textContent('#kopf-modus') === 'Enterprise' && await seite.isVisible('#marke-assistent'), 'Betriebsart Enterprise wird nicht angezeigt');
  await seite.click('.menue-punkt[data-seite="assistent"]');
  pruefe(await seite.locator('#chat-eingabe').count() === 0 && (await seite.innerText('#assistent-inhalt')).includes('Prozessanalyst'), 'Assistent ist ohne Sprachmodell bedienbar oder unerklaert');
  const status = await (await seite.request.get(`${basis}/api/status`)).json();
  pruefe(status.modus === 'enterprise' && status.modell === null && status.n8n === null, `Status meldet nicht enterprise (${art})`);
  pruefe((await seite.request.post(`${basis}/api/chat`, { data: { nachrichten: [{ role: 'user', content: 'x' }] } })).status() >= 400, 'Sprachmodell ist ohne Home-Konfiguration erreichbar');
  await seite.click('.menue-punkt[data-seite="schnittstellen"]');
  pruefe((await seite.locator('#schnittstellen-inhalt .fehlertext').count() === 1) === (art === 'python'), 'Verfuegbarkeit der lokalen Schnittstelle wird falsch angezeigt');
  if (art === 'node') {
    const bpmnApi = await seite.request.post(`${basis}/api/bpmn`, { data: { text: readFileSync(join(faelle2, 'wohngeld_beantragen.md'), 'utf8') } });
    pruefe(bpmnApi.status() === 200 && (await bpmnApi.json()).bpmn.includes('<bpmn:definitions'), 'Lokale Schnittstelle erzeugt kein BPMN');
  }

  // Titelzeile und Tafel
  await seite.click('.menue-punkt[data-seite="modell"]');
  pruefe(await seite.textContent('#prozessname') === 'Wohngeld beantragen', 'Prozessname steht nicht ueber dem Diagramm');
  pruefe(await seite.isVisible('#tafel') && (await seite.innerText('.reiter[data-reiter="schritte"]')).includes('21'), 'Tafel fehlt oder zaehlt die Schritte nicht');
  pruefe((await seite.innerText('#tafel')).includes('Online-Portal'), 'Ueberblick nennt die IT-Systeme nicht');
  await seite.click('.reiter[data-reiter="schritte"]');
  pruefe(await seite.locator('#tafel tbody tr').count() === 21 && await seite.locator('#tafel tbody svg').count() === 21, 'Schrittliste unvollstaendig oder ohne BPMN-Symbole');
  await seite.fill('#tafel-filter', 'bescheid');
  const gefiltert = await seite.locator('#tafel tbody tr').count();
  pruefe(gefiltert > 0 && gefiltert < 21, `Filter der Schrittliste wirkt nicht (${gefiltert})`);
  const zeilenName = await seite.locator('#tafel tbody tr .verweis').first().innerText();
  await seite.locator('#tafel tbody tr .verweis').first().click();
  pruefe(await seite.locator('#leinwand .gewaehlt').count() === 1 && (await seite.innerText('#detail h2')) === zeilenName, 'Klick in der Schrittliste waehlt den Schritt nicht im Diagramm');
  await seite.click('.reiter[data-reiter="beteiligte"]');
  await seite.locator('#tafel tbody tr button').first().click();
  pruefe(await seite.locator('#leinwand.fokus-aktiv').count() === 1 && await seite.locator('#leinwand .djs-shape.fokus[data-element-id^="S_"]').count() > 0, 'Rolle hervorheben wirkt nicht');
  await seite.locator('#tafel tbody tr button[aria-pressed="true"]').click();
  pruefe(await seite.locator('#leinwand.fokus-aktiv').count() === 0, 'Hervorhebung der Rolle laesst sich nicht aufheben');
  await seite.click('.reiter[data-reiter="nachrichten"]');
  pruefe(await seite.locator('#tafel tbody tr').count() === 3, 'Nachrichtenliste unvollstaendig');
  await seite.click('#tafel-zu');
  pruefe(await seite.locator('#tafel .tafel-inhalt').count() === 0, 'Tafel laesst sich nicht zuklappen');

  // Modellierungsregeln: Platzhaltername fuehrt zu "Nachbesserung empfohlen" und laesst sich anspringen
  pruefe((await seite.textContent('#qualitaet-chip')) === 'Bestanden', 'Beispielprozess gilt nicht als bestanden');
  await seite.locator('#leinwand .djs-shape[data-element-id="S_k_antrag"]').click({ force: true });
  await seite.fill('#b-name', 'Task 1');
  await seite.click('#b-uebernehmen');
  await seite.waitForFunction(() => document.getElementById('qualitaet-chip')?.textContent === 'Nachbesserung empfohlen');
  await seite.click('#qualitaet-chip');
  pruefe(await seite.getAttribute('.reiter[data-reiter="pruefung"]', 'aria-selected') === 'true' && (await seite.innerText('#pruefliste')).includes('Platzhalternamen'), 'Regelverstoss erscheint nicht in der Pruefung');
  await seite.locator('#detail').evaluate((d) => { d.scrollTop = 0; });
  await seite.click('#pruefliste .verweis');
  pruefe((await seite.innerText('#detail h2')) === 'Task 1', 'Sprung vom Pruefergebnis zum Schritt fehlt');
  await seite.click('#rueckgaengig');
  await seite.waitForFunction(() => document.getElementById('qualitaet-chip')?.textContent === 'Bestanden');

  // Suche, Pfad, Karte, Zoom, Tasten
  await seite.fill('#suche', 'bescheid');
  const trefferText = await seite.textContent('#suche-treffer');
  pruefe(/^[1-9]\d* Treffer$/.test(trefferText) && await seite.locator('#leinwand.fokus-aktiv').count() === 1, `Suche hebt nichts hervor (${trefferText})`);
  await seite.press('#suche', 'Enter');
  pruefe((await seite.innerText('#detail h2')).toLowerCase().includes('bescheid') && /^1 \/ \d+$/.test(await seite.textContent('#suche-treffer')), 'Eingabe springt nicht zum ersten Treffer');
  await seite.press('#suche', 'Escape');
  pruefe(await seite.inputValue('#suche') === '' && await seite.locator('#leinwand.fokus-aktiv').count() === 0, 'Esc hebt die Suche nicht auf');
  await seite.locator('#leinwand .djs-shape[data-element-id="S_k_einreichen"]').click({ force: true });
  await seite.click('#pfad');
  const imPfad = await seite.locator('#leinwand .djs-shape.fokus[data-element-id^="S_"]').count();
  pruefe(imPfad >= 3 && imPfad < 21 && await seite.locator('#leinwand .djs-connection.fokus').count() >= 2, `Pfad hervorheben: ${imPfad} Schritte`);
  pruefe(await seite.locator('#leinwand .djs-shape.fokus[data-element-id="S_k_antrag"]').count() === 1, 'Pfad enthaelt den Vorgaenger nicht');
  await seite.click('#pfad');
  pruefe(await seite.locator('#leinwand.fokus-aktiv').count() === 0, 'Pfad laesst sich nicht abschalten');
  await seite.click('#karte');
  pruefe(await seite.isVisible('#leinwand .djs-minimap.open') && await seite.isVisible('#leinwand .bjs-powered-by'), 'Uebersichtskarte fehlt oder verdeckt das bpmn.io-Zeichen');
  const ueberlappt = await seite.evaluate(() => { const a = document.querySelector('#leinwand .djs-minimap').getBoundingClientRect(), b = document.querySelector('#leinwand .bjs-powered-by').getBoundingClientRect(); return !(a.right < b.left || b.right < a.left || a.bottom < b.top || b.bottom < a.top); });
  pruefe(!ueberlappt, 'Uebersichtskarte liegt ueber dem bpmn.io-Zeichen');
  await seite.click('#karte');
  pruefe(await seite.isHidden('#leinwand .djs-minimap'), 'Uebersichtskarte laesst sich nicht schliessen');
  const eingepasst = await seite.textContent('#zoom-wert');
  await seite.click('#zoom-eins');
  pruefe(await seite.textContent('#zoom-wert') === '100 %', 'Originalgroesse stellt nicht 100 % ein');
  await seite.locator('#seitentitel').click();
  await seite.keyboard.press('0');
  pruefe(await seite.textContent('#zoom-wert') === eingepasst, 'Taste 0 passt das Diagramm nicht ein');
  await seite.keyboard.press('/');
  pruefe(await seite.evaluate(() => document.activeElement?.id === 'suche'), 'Taste / springt nicht in die Suche');
  await seite.press('#suche', 'Escape');

  // Export: Bild, Steckbrief; Report nur mit Analyse
  await seite.click('#mehr-export');
  pruefe(await seite.isVisible('#seite-daten') && await seite.isDisabled('#ex-report'), 'Exportseite oeffnet nicht oder bietet den Report ohne Analyse an');
  const lade = async (knopf) => { const [d] = await Promise.all([seite.waitForEvent('download'), seite.click(knopf)]); return { name: d.suggestedFilename(), inhalt: readFileSync(await d.path()) }; };
  const svg = await lade('#ex-svg');
  const svgBreite = Number(/<svg[^>]*\swidth="([\d.]+)"/.exec(svg.inhalt.toString('utf8'))?.[1] ?? 0);
  pruefe(svg.name === 'wohngeld_beantragen.svg' && svgBreite > 800 && svg.inhalt.toString('utf8').includes('Antrag einreichen'), `SVG-Export fehlerhaft (Breite ${svgBreite})`);
  const png = await lade('#ex-png');
  pruefe(png.name === 'wohngeld_beantragen.png' && png.inhalt.subarray(1, 4).toString('latin1') === 'PNG' && png.inhalt.length > 20000, `PNG-Export fehlerhaft (${png.inhalt.length} Byte)`);
  const brief = await lade('#ex-steckbrief');
  const briefText = brief.inhalt.toString('utf8');
  pruefe(brief.name === 'wohngeld_beantragen_steckbrief.md' && briefText.includes('# Prozesssteckbrief: Wohngeld beantragen') && briefText.includes('## E Prozessschritte') && briefText.includes('| k_antrag | Antrag ausfüllen |'), 'Steckbrief-Export fehlerhaft');
  pruefe(!rohSchluessel.test(briefText.replace(/\|[^|\n]*\|/g, '|')), 'Steckbrief enthaelt unuebersetzte Schluessel');
  // Import per Einfuegen: Antwort des Agenten direkt aus dem Chat
  await seite.fill('#einfuegen', readFileSync(join(faelle2, 'pruefauftrag_abwickeln.md'), 'utf8'));
  await seite.click('#einfuegen-uebernehmen');
  await seite.waitForFunction(() => document.getElementById('dateiname').textContent.startsWith('eingefuegt.md'));
  pruefe(await seite.isVisible('#seite-modell') && (await seite.textContent('#prozessname')).length > 3 && await seite.locator('#leinwand .djs-shape').count() > 20, 'Eingefuegter Text wird nicht als Modell geladen');
  await seite.click('.menue-punkt[data-seite="daten"]');
  await seite.fill('#einfuegen', 'Das ist kein Prozess.');
  await seite.click('#einfuegen-uebernehmen');
  // Ein Modell ist geladen: der Fehler steht ueber dem Diagramm, das Modell bleibt (Entscheidung zu Befund F8)
  await seite.waitForSelector('#ladefehler:not([hidden])');
  pruefe(await seite.isVisible('#seite-modell') && (await seite.innerText('#ladefehler')).includes('eingefuegt.md') && (await seite.textContent('#dateiname')).startsWith('eingefuegt.md') && await seite.isEnabled('#export'), 'Fehler beim Einfuegen wird nicht gezeigt oder verwirft das Modell');
  await seite.click('.menue-punkt[data-seite="daten"]');
  pruefe(await seite.inputValue('#einfuegen') === 'Das ist kein Prozess.', 'Fehlgeschlagenes Einfuegen leert das Eingabefeld');
  // Qualitaetsurteil haengt an den Befunden, nicht am Hinweiskasten: Schliessen aendert das Urteil nicht (Befund F5)
  const ohneBedingung = JSON.parse(/```json\n([\s\S]*?)```/.exec(readFileSync(join(faelle2, 'wohngeld_beantragen.md'), 'utf8'))[1]);
  for (const s of ohneBedingung.schritte) if (Array.isArray(s.weiter) && s.weiter.length > 1) s.weiter = s.weiter.map((w) => (typeof w === 'string' ? w : w.zu));
  await seite.click('.menue-punkt[data-seite="daten"]');
  await seite.fill('#einfuegen', JSON.stringify(ohneBedingung));
  await seite.click('#einfuegen-uebernehmen');
  await seite.waitForFunction(() => document.getElementById('qualitaet-chip')?.textContent === 'Nachbesserung empfohlen');
  pruefe(await seite.inputValue('#einfuegen') === '', 'Eingabefeld bleibt nach erfolgreichem Laden gefuellt');
  await seite.click('.menue-punkt[data-seite="modell"]');
  await seite.click('#hinweise details button');
  // Wechsel der Darstellung zeichnet alles neu: erst dabei wuerde ein am Kasten haengendes Urteil kippen
  await seite.click('#kopf-theme button[data-wert="dunkel"]');
  await seite.click('#kopf-theme button[data-wert="hell"]');
  pruefe(await seite.isHidden('#hinweise') && (await seite.textContent('#qualitaet-chip')) === 'Nachbesserung empfohlen', 'Schliessen der Hinweise macht aus dem Urteil ein Bestanden');
  // Beispiele: Prozess und Analyse ohne eigene Datei
  await seite.click('#beispiel');
  await seite.waitForFunction(() => document.getElementById('prozessname').textContent === 'Wohngeld beantragen');
  await seite.click('.menue-punkt[data-seite="analyse"]');
  await seite.click('#analyse-beispiel');
  await seite.waitForSelector('#befundliste article');
  pruefe(await seite.isHidden('#analyse-assistent'), 'Assistent wird ohne Sprachmodell zur Analyse angeboten');
  await seite.click('.menue-punkt[data-seite="daten"]');
  pruefe(await seite.isEnabled('#ex-report'), 'Report wird mit Analyse nicht angeboten');
  // Analyse und Prozess gehoeren zusammen: nach einer Aenderung am Prozess ist die Analyse veraltet, Report gesperrt; Rueckgaengig hebt das auf
  await seite.click('.menue-punkt[data-seite="modell"]');
  await seite.locator('#leinwand .djs-shape[data-element-id="S_k_antrag"]').click({ force: true });
  await seite.fill('#b-name', 'Antrag online ausfüllen');
  await seite.click('#b-uebernehmen');
  await seite.waitForFunction(() => document.getElementById('report').disabled);
  await seite.click('.menue-punkt[data-seite="analyse"]');
  pruefe(await seite.locator('#analyse-veraltet').count() === 1, 'Analyse wird nach einer Prozessaenderung nicht als veraltet gezeigt');
  await seite.click('.menue-punkt[data-seite="daten"]');
  pruefe(await seite.isDisabled('#ex-report'), 'Report bleibt mit veralteter Analyse moeglich');
  await seite.click('.menue-punkt[data-seite="modell"]');
  await seite.click('#rueckgaengig');
  await seite.waitForFunction(() => !document.getElementById('report').disabled).catch(() => {});
  await seite.click('.menue-punkt[data-seite="analyse"]');
  pruefe(await seite.locator('#analyse-veraltet').count() === 0 && await seite.isEnabled('#report'), 'Rueckgaengig macht die Analyse nicht wieder gueltig');
  await seite.click('.menue-punkt[data-seite="start"]');
  await seite.screenshot({ path: join(ausgabe, `${art}-start.png`) });
  await seite.click('.menue-punkt[data-seite="modell"]');
  await seite.click('.reiter[data-reiter="schritte"]');
  await seite.screenshot({ path: join(ausgabe, `${art}-modell-tafel.png`) });

  // Schmale Ansicht
  await seite.setViewportSize({ width: 390, height: 800 });
  pruefe(await seite.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Schmale Ansicht laeuft waagerecht ueber');
  await seite.waitForTimeout(400);
  const sichtbar = await seite.evaluate(() => { const b = document.querySelector('#leinwand .viewport').getBoundingClientRect(); const l = document.getElementById('leinwand').getBoundingClientRect(); return l.height >= 200 && b.width > l.width * 0.5 && b.left >= l.left - 1 && b.right <= l.right + 1 && b.top >= l.top - 1 && b.bottom <= l.bottom + 1; });
  pruefe(sichtbar, 'Schmale Ansicht: eingepasstes Diagramm folgt der Groessenaenderung nicht');
  await seite.screenshot({ path: join(ausgabe, `${art}-schmal.png`) });

  // Kopierweg zum Copilot-Agenten: Auftrag kopieren, Antwort einfuegen, pruefen, uebernehmen; die Werkbank sendet dabei nichts
  await seite.setViewportSize({ width: 1440, height: 900 });
  await kontext.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: basis });
  await seite.goto(`${basis}/#assistent`);
  await seite.reload();
  await seite.waitForSelector('#kanal');
  const ablage = () => seite.evaluate(() => navigator.clipboard.readText());
  pruefe(await seite.isDisabled('#kanal button[data-wert="direkt"]') && await seite.getAttribute('#kanal button[data-wert="kopie"]', 'aria-pressed') === 'true'
    && (await seite.textContent('#kanal-aktiv')).includes('Kopierweg'), 'Enterprise: aktiver Kanal ist nicht als Kopierweg ausgewiesen');
  await seite.click('#weg button[data-wert="aendern"]');
  pruefe(await seite.isDisabled('#kopie-kopieren') && (await seite.innerText('#assistent-inhalt')).includes('muss ein Prozess geladen sein'), 'Kopierweg: Aendern ohne geladenen Prozess wird angeboten');
  await seite.click('#weg button[data-wert="aufnehmen"]');
  pruefe(await seite.isEnabled('#kopie-kopieren') && (await seite.inputValue('#kopie-text')).startsWith('Arbeite nach Weg A') && !(await seite.inputValue('#kopie-text')).includes('```json'), 'Kopierweg: Auftrag zum Aufnehmen fehlt oder enthaelt einen Prozess');
  const gutText = readFileSync(join(faelle2, 'wohngeld_beantragen.md'), 'utf8');
  await seite.setInputFiles('#datei', join(faelle2, 'wohngeld_beantragen.md'));
  await seite.waitForFunction(() => document.getElementById('prozessname').textContent === 'Wohngeld beantragen');
  await seite.click('.menue-punkt[data-seite="assistent"]');
  await seite.click('#weg button[data-wert="aendern"]');
  await seite.fill('#kopie-wunsch', 'Der Prozess heißt jetzt Wohngeld neu.');
  const auftrag = await seite.inputValue('#kopie-text');
  pruefe(auftrag.startsWith('Arbeite nach Weg D') && auftrag.includes('ÄNDERUNG:\nDer Prozess heißt jetzt Wohngeld neu.') && auftrag.includes('"name":"Wohngeld beantragen"') && auftrag.includes('"id":"k_antrag"'), 'Kopierweg: Auftrag enthaelt Weg, Aenderung oder Prozess nicht');
  pruefe((await seite.textContent('#kopie-zeichen')).includes(String(auftrag.length)), 'Kopierweg: Zeichenzahl des Auftrags stimmt nicht');
  await seite.click('#kopie-kopieren');
  await seite.waitForFunction(() => document.getElementById('kopie-meldung').textContent.includes('Zwischenablage'));
  pruefe(await ablage() === auftrag, 'Kopierweg: Zwischenablage enthaelt nicht den angezeigten Auftrag');
  // Antwort ohne Ergebnis, dann fehlerhafte Antwort: nichts wird uebernommen, der Korrekturauftrag ist kopierbar
  pruefe(await seite.isDisabled('#kopie-uebernehmen'), 'Kopierweg: Uebernehmen ohne Antwort moeglich');
  await seite.fill('#kopie-antwort', 'Gern. Was genau soll sich ändern?');
  await seite.click('#kopie-uebernehmen');
  pruefe((await seite.innerText('#kopie-ergebnis')).includes('kein json-Block') && await seite.inputValue('#kopie-antwort') !== '', 'Kopierweg: Antwort ohne Ergebnis wird nicht erklaert oder geht verloren');
  const kaputteAntwort = gutText.replace('"weiter": ["k_einreichen"]', '"weiter": ["gibt_es_nicht"]');
  if (kaputteAntwort === gutText) throw new Error('Testvorlage passt nicht mehr zum Beispielprozess');
  await seite.fill('#kopie-antwort', kaputteAntwort);
  await seite.click('#kopie-uebernehmen');
  await seite.waitForSelector('#kopie-korrektur');
  pruefe((await seite.innerText('#kopie-ergebnis')).includes('gibt_es_nicht') && await seite.textContent('#prozessname') === 'Wohngeld beantragen', 'Kopierweg: fehlerhafte Antwort wird uebernommen oder nicht begruendet');
  await seite.click('#kopie-korrektur');
  await seite.waitForFunction(() => document.getElementById('kopie-meldung').textContent.includes('Korrekturauftrag'));
  const korrektur = await ablage();
  pruefe(korrektur.startsWith('PRÜFUNG:') && korrektur.includes('gibt_es_nicht') && !rohSchluessel.test(korrektur), 'Kopierweg: Korrekturauftrag fehlt in der Zwischenablage');
  // Gueltige Antwort: uebernommen und rueckgaengig zu machen
  await seite.fill('#kopie-antwort', gutText.replace('"name": "Wohngeld beantragen"', '"name": "Wohngeld neu"'));
  await seite.click('#kopie-uebernehmen');
  await seite.waitForFunction(() => document.getElementById('prozessname').textContent === 'Wohngeld neu');
  pruefe((await seite.innerText('#kopie-ergebnis')).includes('Wohngeld neu') && await seite.inputValue('#kopie-antwort') === '', 'Kopierweg: uebernommenes Ergebnis wird nicht bestaetigt');
  await seite.click('.menue-punkt[data-seite="modell"]');
  pruefe(await seite.isEnabled('#rueckgaengig'), 'Kopierweg: Uebernahme laesst sich nicht rueckgaengig machen');
  await seite.click('#rueckgaengig');
  await seite.waitForFunction(() => document.getElementById('prozessname').textContent === 'Wohngeld beantragen');
  // Analyse ueber den Kopierweg
  await seite.click('.menue-punkt[data-seite="assistent"]');
  await seite.click('#weg button[data-wert="analysieren"]');
  pruefe((await seite.inputValue('#kopie-text')).includes('analyse-json/1') && await seite.locator('#kopie-ergebnis *').count() === 0, 'Kopierweg: Analyseauftrag fehlt oder altes Ergebnis bleibt stehen');
  await seite.fill('#kopie-antwort', readFileSync(join(faelle2, 'wohngeld_beantragen_analyse.md'), 'utf8'));
  await seite.click('#kopie-uebernehmen');
  await seite.waitForFunction(() => document.getElementById('kopie-ergebnis').textContent.includes('Analyse'));
  await seite.click('.menue-punkt[data-seite="analyse"]');
  pruefe(await seite.locator('#befundliste article').count() > 0, 'Kopierweg: eingefuegte Analyse erscheint nicht');
  // Der Arbeitsweg bestimmt, was angenommen wird: ein Prozess im Weg "analysieren" ersetzt das Modell nicht
  await seite.click('.menue-punkt[data-seite="assistent"]');
  await seite.fill('#kopie-antwort', gutText.replace('"name": "Wohngeld beantragen"', '"name": "Wohngeld neu"'));
  await seite.click('#kopie-uebernehmen');
  await seite.waitForFunction(() => document.getElementById('kopie-ergebnis').textContent.includes('Analyse erwartet'));
  pruefe(await seite.textContent('#prozessname') === 'Wohngeld beantragen' && await seite.inputValue('#kopie-antwort') !== '', 'Kopierweg: Prozess wird im Arbeitsweg Analyse als Modell uebernommen');
  // Ein Ladefehler verschwindet, sobald danach etwas erfolgreich geladen wird, hier eine Analyse
  await seite.setInputFiles('#datei', join(ausgabe, 'kaputt.bpmn'));
  await seite.waitForSelector('#ladefehler:not([hidden])');
  await seite.setInputFiles('#datei', join(faelle2, 'wohngeld_beantragen_analyse.md'));
  await seite.waitForSelector('#befundliste article');
  pruefe(await seite.isHidden('#ladefehler'), 'Ladefehler bleibt nach erfolgreich geladener Analyse stehen');
  // Das Urteil im Kopierweg gehoert zum Modell: nach dem Laden eines anderen Prozesses steht es nicht mehr da
  await seite.click('.menue-punkt[data-seite="assistent"]');
  await seite.fill('#kopie-antwort', readFileSync(join(faelle2, 'wohngeld_beantragen_analyse.md'), 'utf8'));
  await seite.click('#kopie-uebernehmen');
  await seite.waitForFunction(() => document.getElementById('kopie-ergebnis').textContent.includes('übernommen'));
  await seite.setInputFiles('#datei', join(faelle2, 'pruefauftrag_abwickeln.md'));
  await seite.waitForFunction(() => document.getElementById('dateiname').textContent.startsWith('pruefauftrag'));
  await seite.click('.menue-punkt[data-seite="assistent"]');
  pruefe(await seite.locator('#kopie-ergebnis *').count() === 0, 'Kopierweg: Urteil zum vorigen Modell bleibt nach Modellwechsel stehen');
  await seite.setInputFiles('#datei', join(faelle2, 'wohngeld_beantragen.md'));
  await seite.waitForFunction(() => document.getElementById('prozessname').textContent === 'Wohngeld beantragen');
  await seite.setInputFiles('#datei', join(faelle2, 'wohngeld_beantragen_analyse.md'));
  await seite.waitForSelector('#befundliste article');
  await seite.screenshot({ path: join(ausgabe, `${art}-kopierweg.png`) });
  // Der angezeigte Auftrag folgt dem Modell: nach einer Aenderung von Hand und nach Rueckgaengig (Codex-Befund)
  await seite.click('.menue-punkt[data-seite="assistent"]');
  await seite.click('#weg button[data-wert="aendern"]');
  pruefe((await seite.inputValue('#kopie-text')).includes('"name":"Wohngeld beantragen"'), 'Kopierweg: Auftrag zeigt den geladenen Prozess nicht');
  await seite.click('.menue-punkt[data-seite="modell"]');
  await seite.click('#leinwand [data-element-id="S_k_antrag"]');
  await seite.waitForSelector('#b-name');
  await seite.fill('#b-name', 'Antrag von Hand umbenannt');
  await seite.click('#b-uebernehmen');
  await seite.waitForFunction(() => document.querySelector('#leinwand')?.textContent.includes('von Hand'));
  await seite.click('.menue-punkt[data-seite="assistent"]');
  pruefe((await seite.inputValue('#kopie-text')).includes('Antrag von Hand umbenannt'), 'Kopierweg: Auftrag zeigt nach einer Aenderung von Hand den alten Prozess');
  await seite.click('.menue-punkt[data-seite="modell"]');
  await seite.click('#rueckgaengig');
  await seite.waitForFunction(() => !document.querySelector('#leinwand')?.textContent.includes('von Hand'));
  await seite.click('.menue-punkt[data-seite="assistent"]');
  pruefe(!(await seite.inputValue('#kopie-text')).includes('Antrag von Hand umbenannt'), 'Kopierweg: Auftrag zeigt nach Rueckgaengig den verworfenen Stand');

  pruefe(konsole.length === 0, `Konsolenfehler: ${konsole.slice(0, 3).join(' | ')}`);
  pruefe(fremd.length === 0, `Anfragen nach aussen: ${fremd.slice(0, 3).join(', ')}`);
} finally {
  await browser.close();
  prozess.kill();
}

console.log(`e2e (${art}): ${geprueft} Pruefungen, ${fehler.length} Fehler`);
if (fehler.length) { console.error(fehler.map((f) => `  - ${f}`).join('\n')); process.exit(1); }
