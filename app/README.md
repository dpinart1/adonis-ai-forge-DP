# BPMN-Werkbank

Lokale App, die aus einer Prozessbeschreibung ein BPMN-2.0-Modell berechnet und anzeigt: Zoom, Verschieben und eine Seitenleiste, die das angeklickte Element beschreibt. Sie läuft nur auf dem eigenen Rechner und baut keine Verbindung nach außen auf.

Stand: Version 0.2.0, Slices S1 (Viewer) und S2 (Import und Export). Der Assistent mit Sprachmodell folgt, siehe [docs/PLAN.md](docs/PLAN.md).

## Ablauf

1. Ein Sprachmodell analysiert den Prozess und gibt Markdown mit einem eingebetteten Prozess-JSON aus. Das Format steht in [prompts/ausgabeformat.md](prompts/ausgabeformat.md); der Copilot-Agent `BPMN_Werkbank` (`../.github/agents/`) hält sich daran. Für jedes andere Modell genügt es, diese Datei an den eigenen Analyse-Prompt anzuhängen.
2. Die App liest die Datei, prüft sie und berechnet daraus das BPMN samt Layout. Das Sprachmodell schreibt nie XML.
3. **BPMN exportieren** speichert das Modell als `.bpmn`: Standard BPMN 2.0 ohne Herstellererweiterungen, gegen das Schema der OMG geprüft. Damit ist die Datei für Werkzeuge mit BPMN-2.0-Import gedacht, etwa ARIS; der Import in ARIS selbst ist bisher nicht erprobt.

Beispiele für Schritt 1 liegen in `tests/faelle/`.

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
npm run check      # Typen, Sprachdateien, Farbwerte, Tests, BPMN-Schema, Bau, Abnahme im Browser
```

Die Abnahme im Browser (`tests/e2e.mjs`) braucht Playwright und lädt alle Beispielmodelle aus `../Create_BPMN/`. Ohne Playwright meldet `check` sie ausdrücklich als ausgelassen.

| Ort | Inhalt |
|---|---|
| `src/prozess.ts` | Prozess-JSON einlesen und prüfen |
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
