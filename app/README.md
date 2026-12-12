# BPMN-Werkbank

Lokale App, die aus einer Prozessbeschreibung ein BPMN-2.0-Modell berechnet und anzeigt: Zoom, Verschieben und eine Seitenleiste, die das angeklickte Element beschreibt. Sie läuft nur auf dem eigenen Rechner und baut keine Verbindung nach außen auf.

Stand: Version 0.3.0, Slices S1 (Viewer), S2 (Import und Export) und S3 (Bestand einlesen und bearbeiten). Assistent und Analyse mit Sprachmodell folgen, siehe [docs/PLAN.md](docs/PLAN.md).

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
- Mausrad zoomt, Ziehen verschiebt, **Einpassen** zeigt das ganze Modell.
- Klick auf ein Element zeigt rechts Typ, Pool, Lane, Beschreibung, Vorgänger und Nachfolger. Ein Klick auf einen Vorgänger oder Nachfolger springt dorthin.
- Sprache (DE/EN) und Darstellung (Hell/Dunkel/System) stehen im Kopf, alles Weitere unter **Einstellungen**.

Gespeichert werden nur die Einstellungen (im Browser). Geladene Modelle bleiben im Arbeitsspeicher.

## Entwickeln

```
npm install
npm run dev        # Entwicklungsserver mit Neuladen
npm test           # Prüfung und Generator
npm run check      # Typen, Sprachdateien, Farbwerte, Tests, BPMN-Schema, Bau, Agentenpaket, Abnahme im Browser
node scripts/agent-paket.mjs   # nur das Paket des Agenten bauen und pruefen
```

Die Abnahme im Browser (`tests/e2e.mjs`) braucht Playwright und lädt alle Beispielmodelle aus `../Create_BPMN/`. Ohne Playwright meldet `check` sie ausdrücklich als ausgelassen.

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
| `server/` | `server.mjs` (Node) und `server.py` (Ausweichweg) |

## Grenzen des Layouts

Das Layout ist einfach gehalten: Spalten von links nach rechts, Verzweigungen untereinander, Linien nur waagerecht und senkrecht. Schritte überlappen nie. Linien können aber andere Linien kreuzen und in dichten Modellen durch ein fremdes Element laufen, vor allem Nachrichten über mehrere Lanes hinweg. Nachbearbeiten lässt sich die exportierte Datei in jedem BPMN-Werkzeug.

## Lizenzhinweis

Die Anzeige nutzt [bpmn-js](https://github.com/bpmn-io/bpmn-js). Dessen Lizenz verlangt, dass das bpmn.io-Zeichen im Diagramm sichtbar bleibt.
