# BPMN-Werkbank

Lokale App für Prozessmodelle: Prozess beschreiben, als BPMN 2.0 anzeigen, gegen Modellierungsregeln prüfen, anpassen, analysieren und weitergeben. Sie läuft nur auf dem eigenen Rechner.

Stand: Version 0.9.4, Slices S1 bis S9, siehe [docs/PLAN.md](docs/PLAN.md). Kurzanleitung für Anwender: [docs/LIESMICH.md](docs/LIESMICH.md). Installation Schritt für Schritt: [docs/INSTALLATION.md](docs/INSTALLATION.md), durch einen Agenten: [docs/INSTALLATION-AGENT.md](docs/INSTALLATION-AGENT.md), fertiger Auftrag für Codex: [docs/CODEX-INSTALLATION.md](docs/CODEX-INSTALLATION.md). Einordnung in eine Architektur: [docs/ARCHITEKTUR.md](docs/ARCHITEKTUR.md). Auftrag für die Gegenprüfung durch Codex: [docs/CODEX-PRUEFAUFTRAG.md](docs/CODEX-PRUEFAUFTRAG.md).

## Betriebsarten und Kanäle

Der Assistent hat zwei Kanäle; der Nutzer wählt oben auf der Seite, und die Zeile daneben nennt den aktiven:

- **Über Copilot kopieren** (immer verfügbar, auch mit dem Python-Server): Die Werkbank baut den Auftrag für den Copilot-Agenten „Prozessanalyst“ (Arbeitsweg, Anliegen, geladener Prozess) und legt ihn in die Zwischenablage. Die Antwort des Agenten wird eingefügt, geprüft und nur gültig übernommen; bei Fehlern gibt es einen Korrekturauftrag zum Kopieren. Die Werkbank sendet dabei nichts.
- **Direkt** (nur wenn eingerichtet): das Sprachmodell (Home) oder der Power-Automate-Flow (Betriebsart `flow`, „Enterprise + Flow“). Aufbau des Flows: [docs/FLOW.md](docs/FLOW.md).

Die Betriebsart `flow` (`"modus": "flow"`, `"flow": { "adresse": "https://…" }`, angelegt durch `flow-einrichten`) ist wie Home an den Rechner gebunden. Der Server ruft den Flow auf und wartet auf dessen Antwort (höchstens 130 Sekunden, `WERKBANK_FLOW_ZEIT`); die Adresse mit ihrem Zugangsschlüssel bleibt im Server. Kein n8n und kein Modellverzeichnis in dieser Betriebsart.


| | Enterprise (Vorgabe) | Home |
|---|---|---|
| Auslöser | Vorgabe: keine Konfiguration, oder eine, die nicht für diesen Rechner ausgestellt ist | Konfiguration mit `"modus": "home"` und dem Namen dieses Rechners (`"rechner"`), angelegt durch `home-einrichten` |
| Gespräch und Analyse | Copilot-Agent „Prozessanalyst“ (`../enterprise-agent/`), Ergebnis als Datei oder eingefügter Text | Assistent in der App, über lokales Modell oder OpenRouter |
| Verbindung nach außen | keine | nur zum eingetragenen Modell und Webhook; außerhalb des Rechners nur `https`, dauerhaft angezeigt |
| Ergebnis | Prozess-JSON `prozess-json/1`, Analyse `analyse-json/1` | dasselbe Format, dieselben Anweisungen und Skills |

Der Assistent verwendet die Texte des Agenten unverändert (`../enterprise-agent/anweisungen.md`, `skills/`, `prompts/`), ergänzt um `prompts/home-vorspann.md`. Jede Ausgabe mit JSON-Block prüft die Werkbank; besteht sie nicht, geht die Fehlerliste zurück an das Modell (höchstens zwei Korrekturrunden). Der Schlüssel eines Anbieters steht nur in `werkbank.config.json` oder der Umgebungsvariable `WERKBANK_SCHLUESSEL`; der Browser spricht ausschließlich mit dem eigenen Server.

## Oberfläche

- **Start:** fünf Schritte vom erzählten Ablauf zum geprüften Modell, je nach Betriebsart.
- **Modell:** Diagramm mit Suche (`/`), Pfad hervorheben, Übersichtskarte, Zoom (`+`, `−`, `0`, `1`), Vollbild. Darunter die Tafel mit Überblick, Schrittliste, Beteiligten, Nachrichten und Prüfung; jede Zeile springt ins Diagramm. Rechts Beschreibung und Bearbeitung des gewählten Elements.
- **Assistent** (Home): Prozess erzählen, Unterlagen auswerten (Text, Word `.docx`, PDF), analysieren, ändern.
- **Analyse:** Kennzahlen sofort, Bewertung, Befunde, Maßnahmen, Ist/Soll, Report.
- **Import & Export:** Datei öffnen oder Text einfügen; BPMN, Prozess-JSON, Steckbrief, SVG, PNG, Report.
- **Verbindungen:** Sprachmodell, lokale Schnittstelle und MCP, n8n.

## Prüfung gegen Modellierungsregeln

`src/regeln.ts` prüft ohne Sprachmodell, was sich aus dem Leitfaden und den Review-Kriterien des Ausgangsprojekts auf Standard-BPMN übertragen lässt: Platzhalternamen, Aufgaben aus einem Wort, Entscheidungen ohne Frage, mehr als fünf Ausgänge, Entscheidungsketten, doppelte Namen, unerklärte Abkürzungen, parallele Teilung ohne Zusammenführung, Beschreibung gleich Name, vermutete personenbezogene Daten (E-Mail, IBAN, Telefon), sehr große Modelle, fehlender Zweck. Das Ergebnis ist ein Urteil in drei Stufen (Bestanden, Bestanden mit Hinweisen, Nachbesserung empfohlen) mit Sprung zum Schritt. Die Regeln sind Heuristiken und können Fehlalarme liefern.

## Schnittstellen (Node-Server)

| Weg | Zweck |
|---|---|
| `POST /api/pruefen`, `/api/bpmn`, `/api/steckbrief` | andere Programme auf dem Rechner lassen prüfen und rechnen; Eingabe `{"text": "…"}` |
| `node server/mcp.mjs` | MCP-Server (stdio) mit `format_lesen`, `prozess_pruefen`, `analyse_pruefen`, `bpmn_erzeugen`, `steckbrief_erzeugen` |
| `POST /api/n8n` (Home) | schickt Prozess oder Analyse an den in der Konfiguration hinterlegten Webhook |

Der Server bindet an `127.0.0.1`, nimmt nur Anfragen an die eigene Adresse an (Schutz vor DNS-Rebinding) und weist schreibende Aufrufe ab, die eine fremde Webseite auslöst (Herkunftsprüfung, nur `application/json`).

## Ablauf

1. Ein Sprachmodell analysiert den Prozess und gibt Markdown mit einem eingebetteten Prozess-JSON aus. Das Format steht in [prompts/ausgabeformat.md](prompts/ausgabeformat.md); der Copilot-Agent `BPMN_Werkbank` (`../.github/agents/`) hält sich daran. Für jedes andere Modell genügt es, diese Datei an den eigenen Analyse-Prompt anzuhängen.
2. Die App liest die Datei, prüft sie und berechnet daraus das BPMN samt Layout. Das Sprachmodell schreibt nie XML.
3. **BPMN exportieren** speichert das Modell als `.bpmn`: Standard BPMN 2.0 ohne Herstellererweiterungen, gegen das Schema der OMG geprüft. Damit ist die Datei für Werkzeuge mit BPMN-2.0-Import gedacht, etwa ARIS; der Import in ARIS selbst ist bisher nicht erprobt.

Beispiele für Schritt 1 liegen in `tests/faelle/`.

## Bestehende Modelle

Eine vorhandene BPMN-Datei, etwa ein Export aus ARIS, wird beim Öffnen in das Prozess-JSON zurückgelesen. Damit lässt sie sich bearbeiten, als Prozess-JSON exportieren und später analysieren.

- Das Bild zeigt zunächst das Layout der Datei. Mit der ersten Änderung berechnet die App das Diagramm neu.
- Was das Prozess-JSON nicht kennt (Datenobjekte, Anmerkungen, Inhalte von Teilprozessen), bleibt im Bild sichtbar und geht mit der ersten Änderung verloren. Die App nennt die Anzahl.
- Passt ein Modell gar nicht (zum Beispiel ein Ablauf ohne Start- oder Endereignis), bleibt es bei der Ansicht; die Gründe stehen über dem Diagramm.

## Bearbeiten

Ohne Sprachmodell, in der Seitenleiste: Element anklicken, dann Name, Typ, Lane, Beschreibung, Merkmale und Bedingungen ändern, einen Schritt dahinter einfügen oder den Schritt löschen. Ohne Auswahl lassen sich Prozessname und Zusammenfassung ändern, bei gewähltem Pool oder gewählter Lane deren Name. Jede Änderung läuft durch dieselbe Prüfung wie der Import; eine ungültige wird mit Begründung abgelehnt. **Rückgängig** nimmt Änderungen schrittweise zurück.

## Analysieren

Die Seite „Analyse“ zeigt zu jedem geladenen Prozess sofort Kennzahlen, die aus dem Ablauf gezählt sind (Aufgaben, Übergaben zwischen Rollen, Nachrichten, Entscheidungen, Schleifen, genannte IT-Systeme). Dafür braucht es kein Sprachmodell. Zeiten, Mengen und Kosten stehen nicht im Modell und werden nicht geschätzt.

Die Bewertung selbst entsteht außerhalb der App, im Enterprise-Setup beim Agenten „Prozessanalyst“ (`../enterprise-agent/`):

1. Prozess öffnen und als Prozess-JSON exportieren.
2. Die Datei dem Agenten geben. Er bewertet, klärt Ursachen und Lösungen im Gespräch und liefert `<prozess>_analyse.md` nach `prompts/analyseformat.md`.
3. Erst den Prozess, dann die Analyse in der App öffnen.

Die App zeigt dann Fazit, Bewertung je Dimension, Befunde, Maßnahmen und offene Fragen. Schritte mit Befund sind im Diagramm rot umrandet; ein Klick auf einen Schritt im Befund springt dorthin. Enthält die Analyse einen Soll-Prozess, schaltet „Ist / Soll“ das Diagramm um: neue Schritte grün, geänderte gelb. In der Soll-Ansicht liefern die Export-Knöpfe den Soll-Prozess (`_soll.bpmn`, `_soll.json`); bearbeiten lässt er sich dort nicht. „Report speichern“ erzeugt eine eigenständige HTML-Datei mit allem und beiden Diagrammen, die sich drucken oder als PDF ablegen lässt.

## Starten

| System | Start |
|---|---|
| Windows | Doppelklick auf `start.bat` |
| macOS, Linux | Doppelklick auf `start.command` oder `bash start.command` |

Die Startdatei baut das Paket beim ersten Mal (dafür ist Node.js ≥ 20 nötig), startet den Server und öffnet `http://127.0.0.1:4780`. Ist kein Node.js vorhanden, aber ein gebautes `dist/`, übernimmt Python 3 die Auslieferung (`server/server.py`, nur Standardbibliothek). Ein anderer Port: Umgebungsvariable `PORT`.

`start.bat` ist bisher nicht auf einem Windows-Rechner erprobt.

## Bedienen

- **Datei öffnen** oder Datei auf die Fläche ziehen: Prozessbeschreibung (`.md`, `.json`, `.txt`) oder fertiges BPMN (`.bpmn`, `.xml`, Beispiele in `../Create_BPMN/`).
- Fehler in der Prozessbeschreibung verhindern das Modell und werden einzeln aufgelistet. Hinweise (etwa eine fehlende Beschreibung) erscheinen über dem Diagramm, das Modell entsteht trotzdem.
- Mausrad zoomt, Ziehen verschiebt, **Einpassen** zeigt das ganze Modell. Werkzeuge dafür liegen oben rechts im Diagramm.
- Klick auf ein Element zeigt rechts Typ, Pool, Lane, Beschreibung, Vorgänger und Nachfolger. Ein Klick auf einen Vorgänger oder Nachfolger springt dorthin.
- Sprache (DE/EN) und Darstellung (Hell/Dunkel/System) stehen im Kopf, alles Weitere unter **Einstellungen**.

Gespeichert werden nur die Einstellungen (im Browser). Geladene Modelle bleiben im Arbeitsspeicher.

## Entwickeln

```
npm install
npm run dev        # Entwicklungsserver mit Neuladen
npm test           # Prüfung und Generator
npm run check      # Typen, Sprachdateien, Farbwerte, Tests, BPMN-Schema, Bau, Agentenpaket, Auslieferungspaket, Abnahme im Browser
npm run paket      # nur das Auslieferungspaket bauen und ohne Installation ausprobieren (paket/*.zip)
node scripts/agent-paket.mjs   # nur das Paket des Agenten bauen und pruefen
```

Die Abnahme im Browser braucht Playwright: `tests/e2e.mjs` (Enterprise, gegen beide Server, lädt alle Beispielmodelle aus `../Create_BPMN/`) und `tests/e2e-home.mjs` (Home, gegen ein Stellvertreter-Modell auf `127.0.0.1`). Ohne Playwright meldet `check` sie ausdrücklich als ausgelassen.

| Ort | Inhalt |
|---|---|
| `src/prozess.ts` | Prozess-JSON einlesen und prüfen |
| `src/bpmn.ts` | bestehendes BPMN in das Prozess-JSON zurücklesen |
| `src/bearbeiten.ts` | Änderungen am Prozess-JSON |
| `src/generator.ts` | BPMN und Layout aus dem Prozess-JSON berechnen |
| `prompts/ausgabeformat.md` | verbindliches Ausgabeformat für Sprachmodelle |
| `src/modell.ts` | Anzeige mit `bpmn-js`, Auswahl, Beschreibung eines Elements |
| `src/main.ts` | Oberfläche: Seiten, Detail-Seitenleiste, Glossar, Einstellungen |
| `src/i18n/` | Texte, `de.json` ist Leitfassung |
| `src/glossar.json` | Glossar BPMN, je Eintrag Deutsch und Englisch |
| `design-tokens.json` | alle Farben, Abstände, Schriftgrößen, Schatten |
| `src/regeln.ts`, `src/steckbrief.ts` | Modellierungsregeln, Steckbrief als Markdown |
| `src/tafel.ts`, `src/symbole.ts` | Tafel unter dem Diagramm, BPMN-Symbole |
| `src/assistent.ts`, `src/verbindung.ts` | Assistent (Home), Betriebsart und Verbindungsseiten |
| `server/` | `server.mjs` (Node: Auslieferung, Schnittstelle, Modell, n8n), `server.py` (Ausweichweg), `mcp.mjs`, `kern-quelle.mjs` (Rechenkern, wird zu `kern.mjs` gebündelt) |
| `scripts/paket.mjs` | Auslieferungspaket |

## Grenzen des Layouts

Das Layout ist einfach gehalten: Spalten von links nach rechts, Verzweigungen untereinander, Linien nur waagerecht und senkrecht. Schritte überlappen nie. Linien können aber andere Linien kreuzen und in dichten Modellen durch ein fremdes Element laufen, vor allem Nachrichten über mehrere Lanes hinweg. Nachbearbeiten lässt sich die exportierte Datei in jedem BPMN-Werkzeug.

## Lizenzhinweis

Die Anzeige nutzt [bpmn-js](https://github.com/bpmn-io/bpmn-js). Dessen Lizenz verlangt, dass das bpmn.io-Zeichen im Diagramm sichtbar bleibt.
