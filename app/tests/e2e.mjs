// Abnahme Slice S1 im echten Browser. Aufruf: node tests/e2e.mjs [node|python]
// Braucht das gebaute Paket (dist/) und Playwright. Schreibt Bildschirmfotos nach tests/ausgabe/.
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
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
  pruefe((await seite.textContent('#oeffnen')) === 'BPMN-Datei öffnen', 'Deutsche Beschriftung fehlt');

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
  pruefe((await seite.textContent('#oeffnen')) === 'Open BPMN file', 'Englische Beschriftung fehlt');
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

  // Fehlerpfade: falsche Endung, kaputter Inhalt, BPMN ohne Diagrammdaten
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

  // Schmale Ansicht
  await seite.setViewportSize({ width: 390, height: 800 });
  pruefe(await seite.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'Schmale Ansicht laeuft waagerecht ueber');
  await seite.waitForTimeout(400);
  const sichtbar = await seite.evaluate(() => { const b = document.querySelector('#leinwand .viewport').getBoundingClientRect(); const l = document.getElementById('leinwand').getBoundingClientRect(); return l.height >= 200 && b.width > l.width * 0.5 && b.left >= l.left - 1 && b.right <= l.right + 1 && b.top >= l.top - 1 && b.bottom <= l.bottom + 1; });
  pruefe(sichtbar, 'Schmale Ansicht: eingepasstes Diagramm folgt der Groessenaenderung nicht');
  await seite.screenshot({ path: join(ausgabe, `${art}-schmal.png`) });

  pruefe(konsole.length === 0, `Konsolenfehler: ${konsole.slice(0, 3).join(' | ')}`);
  pruefe(fremd.length === 0, `Anfragen nach aussen: ${fremd.slice(0, 3).join(', ')}`);
} finally {
  await browser.close();
  prozess.kill();
}

console.log(`e2e (${art}): ${geprueft} Pruefungen, ${fehler.length} Fehler`);
if (fehler.length) { console.error(fehler.map((f) => `  - ${f}`).join('\n')); process.exit(1); }
