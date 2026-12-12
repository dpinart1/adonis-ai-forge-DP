# Plan BPMN-Werkbank

Arbeitsweg nach DevCraft, bewusst verkürzt: ein Plan, eine Prüfung (`scripts/check.sh`), keine weiteren Begleitdokumente.

## Ziel

Eine schlanke lokale App, die eine Prozessbeschreibung einliest, daraus ein BPMN-2.0-Modell erzeugt und es mit Zoom und Detail-Seitenleiste anzeigt.

- **Enterprise:** Die Beschreibung entsteht vorher mit Copilot und liegt als Datei vor. Die App arbeitet ohne Sprachmodell und ohne Verbindung nach außen.
- **DP Home:** Die App führt Analyse, Gespräch und Iteration selbst, mit lokalem Modell oder OpenRouter.
- **Gleicher Output:** Beide Wege liefern ein Prozess-JSON. Ein einziger Generator ohne Sprachmodell macht daraus die BPMN-Datei.

## Nicht-Ziele

BPMN-Editor, ADONIS-Kompatibilität, Benutzerverwaltung, Datenbank, Cloud-Betrieb, Review-Agent.

## Entscheidungen

| Entscheidung | Grund | Verworfen |
|---|---|---|
| TypeScript, gesamte Logik im Browser | Anzeige (`bpmn-js`) ist JavaScript; der Server bleibt austauschbar | Python mit NiceGUI wie EviDoc: zwei Sprachen, Diagramm nur eingebettet |
| Node-Server, Python als Ausweichweg | Beide liefern nur `dist/` aus, je rund 60 Zeilen ohne Abhängigkeiten | Electron, FastAPI |
| Standard-BPMN 2.0 statt ADONIS | Vorgabe vom 12.12.2026 | ADONIS-Namespace und -Maße |
| Sprachmodell liefert JSON, nie XML | XML mit Koordinaten vom Modell ist langsam und fehleranfällig | Modell schreibt BPMN direkt |
| Kein UI-Framework | drei Seiten, wenig Zustand | React, Vue |

Aus EviDoc übernommen: Start per Doppelklick, Betrieb ohne und mit Modell, OpenAI-kompatible Modellanbindung, Deutsch als Leitfassung.

## Slices

| Slice | Ergebnis | Abnahme | Stand |
|---|---|---|---|
| S1 Viewer | Gerüst mit Design, `.bpmn` laden, Zoom, Detail-Seitenleiste, Glossar, Einstellungen | alle Modelle aus `Create_BPMN/` werden dargestellt; `check.sh` grün gegen beide Server | erledigt |
| S2 Generator | Prozess-JSON-Schema, Import JSON und strukturiertes MD, Export `.bpmn` und Steckbrief | erzeugte Datei besteht Regelprüfung und wird vom Viewer dargestellt | offen, wartet auf ein echtes Copilot-Ergebnis |
| S3 Assistent | Modellanbindung (Ollama, LM Studio, OpenRouter), Interview, Iteration | gleiches Prozess-JSON ergibt in beiden Setups dieselbe `.bpmn` | offen |
| S4 Auslieferung | fertiges Paket mit `dist/`, Kurzanleitung | Start auf einem Rechner ohne Node.js über Python | offen |

## Offene Punkte

- Ein echtes Copilot-Ergebnis aus dem Enterprise-Setup fehlt. Davon hängt ab, welche Eingabeformate S2 lesen muss.
- Layout für Verzweigungen in S2: Start mit geradem Ablauf und einfacher Entweder-oder-Verzweigung.
- `start.bat` ist nicht auf Windows erprobt.
- Im Enterprise-Setup muss die Sperre nach außen auch für S3 gelten: Die Modellanbindung darf dort nicht einschaltbar sein.
