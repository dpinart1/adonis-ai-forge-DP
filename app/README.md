# BPMN-Werkbank

Lokale App, die BPMN-2.0-Prozessmodelle anzeigt: Zoom, Verschieben und eine Seitenleiste, die das angeklickte Element beschreibt. Sie läuft nur auf dem eigenen Rechner und baut keine Verbindung nach außen auf.

Stand: Version 0.1.0, Slice S1 (Viewer). Import aus Prozessbeschreibungen, BPMN-Export und der Assistent mit Sprachmodell folgen, siehe [docs/PLAN.md](docs/PLAN.md).

## Starten

| System | Start |
|---|---|
| Windows | Doppelklick auf `start.bat` |
| macOS, Linux | Doppelklick auf `start.command` oder `bash start.command` |

Die Startdatei baut das Paket beim ersten Mal (dafür ist Node.js ≥ 20 nötig), startet den Server und öffnet `http://127.0.0.1:4780`. Ist kein Node.js vorhanden, aber ein gebautes `dist/`, übernimmt Python 3 die Auslieferung (`server/server.py`, nur Standardbibliothek). Ein anderer Port: Umgebungsvariable `PORT`.

`start.bat` ist bisher nicht auf einem Windows-Rechner erprobt.

## Bedienen

- **BPMN-Datei öffnen** oder Datei auf die Fläche ziehen (`.bpmn`, `.xml`). Beispiele liegen in `../Create_BPMN/`.
- Mausrad zoomt, Ziehen verschiebt, **Einpassen** zeigt das ganze Modell.
- Klick auf ein Element zeigt rechts Typ, Pool, Lane, Beschreibung, Vorgänger und Nachfolger. Ein Klick auf einen Vorgänger oder Nachfolger springt dorthin.
- Sprache (DE/EN) und Darstellung (Hell/Dunkel/System) stehen im Kopf, alles Weitere unter **Einstellungen**.

Gespeichert werden nur die Einstellungen (im Browser). Geladene Modelle bleiben im Arbeitsspeicher.

## Entwickeln

```
npm install
npm run dev        # Entwicklungsserver mit Neuladen
npm run check      # Typen, Sprachdateien, Farbwerte, Bau, Abnahme im Browser
```

Die Abnahme im Browser (`tests/e2e.mjs`) braucht Playwright und lädt alle Beispielmodelle aus `../Create_BPMN/`. Ohne Playwright meldet `check` sie ausdrücklich als ausgelassen.

| Ort | Inhalt |
|---|---|
| `src/modell.ts` | Anzeige mit `bpmn-js`, Auswahl, Beschreibung eines Elements |
| `src/main.ts` | Oberfläche: Seiten, Detail-Seitenleiste, Glossar, Einstellungen |
| `src/i18n/` | Texte, `de.json` ist Leitfassung |
| `src/glossar.json` | Glossar BPMN, je Eintrag Deutsch und Englisch |
| `design-tokens.json` | alle Farben, Abstände, Schriftgrößen, Schatten |
| `server/` | `server.mjs` (Node) und `server.py` (Ausweichweg) |

## Lizenzhinweis

Die Anzeige nutzt [bpmn-js](https://github.com/bpmn-io/bpmn-js). Dessen Lizenz verlangt, dass das bpmn.io-Zeichen im Diagramm sichtbar bleibt.
