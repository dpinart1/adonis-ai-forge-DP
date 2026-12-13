# BPMN-Werkbank

Lokale Anwendung: Prozessbeschreibung einlesen, als BPMN 2.0 anzeigen, prüfen, anpassen, analysieren und exportieren.
Sie läuft nur auf diesem Rechner (127.0.0.1) und braucht Node.js 20 oder neuer **oder** Python 3.

## Installieren

Dasselbe Paket für jeden Rechner. Zip entpacken, dann:

| System | So geht es |
|---|---|
| Windows | Doppelklick auf `installieren.bat` |
| macOS, Linux | Doppelklick auf `installieren.command` oder `bash installieren.command` |

Das kopiert die Werkbank in den Benutzerordner (Windows: `%LOCALAPPDATA%\BPMN-Werkbank`, macOS/Linux:
`~/Applications/BPMN-Werkbank`) und legt einen Starter auf den Desktop. Administratorrechte sind nicht nötig.
Ausführlich: `INSTALLATION.md`. Einordnung in eine Architektur: `ARCHITEKTUR.md`.
Ohne Installation geht es auch: `start.bat` oder `start.command` direkt im entpackten Ordner.

Der Browser öffnet `http://127.0.0.1:4780`. Beenden mit Strg+C im Fenster des Servers.
Anderer Port: Umgebungsvariable `PORT` setzen, zum Beispiel `PORT=4781`.

Mit Node.js stehen alle Funktionen bereit. Mit Python läuft die Werkbank als reine Anzeige- und Bearbeitungsanwendung:
ohne Sprachmodell, ohne lokale Schnittstelle, ohne n8n.

## Betriebsarten, automatisch erkannt

**Enterprise (Vorgabe auf jedem Rechner).** Die Werkbank baut keine Verbindung nach außen auf.
Den Prozess beschreibst du mit dem Copilot-Agenten „Prozessanalyst“; seine Ausgabe öffnest du in der Werkbank
(Datei öffnen oder Text einfügen).
Der Assistent hilft dabei mit dem Kanal **„Über Copilot kopieren“**: Er baut den Auftrag für den Agenten, auch mit
dem geladenen Prozess und deinem Änderungswunsch, und legt ihn in die Zwischenablage. Die Antwort des Agenten fügst
du im Assistenten ein; die Werkbank prüft sie und übernimmt nur ein gültiges Ergebnis. Dabei sendet die Werkbank
nichts.

**Enterprise + Flow (wenn du einen Power-Automate-Flow mit AI Builder hast).** Einmal `flow-einrichten.bat` oder
`flow-einrichten.command` ausführen und die Adresse des Flows eintragen. Der Assistent führt das Gespräch dann
direkt über die Firmen-KI; Inhalte gehen dabei an den Flow. Aufbau des Flows: `FLOW.md`. Im Assistenten wählst du
jederzeit zwischen „Power Automate“ und „Über Copilot kopieren“; die Zeile daneben zeigt, was aktiv ist.

**Home (nur auf dem dafür eingerichteten Rechner).** Einmal `home-einrichten.bat` oder `home-einrichten.command`
ausführen. Das legt die Konfiguration im Benutzerordner an (`~/.bpmn-werkbank/werkbank.config.json`) und trägt den
Namen dieses Rechners ein. Der Assistent der Werkbank führt dann das Gespräch selbst, mit denselben Anweisungen und
demselben Ausgabeformat.

Die Werkbank prüft bei jedem Start, ob die Konfiguration für genau diesen Rechner ausgestellt ist. Fehlt die Datei,
fehlt der Rechnername oder passt er nicht, läuft sie als Enterprise. Eine auf einen anderen Rechner kopierte
Konfiguration schaltet dort nichts frei. Die Betriebsart steht dauerhaft oben in der App.

```json
{
  "modus": "home",
  "rechner": "<wird von home-einrichten eingetragen>",
  "modell": { "adresse": "http://127.0.0.1:11434/v1", "name": "", "schluessel": "" },
  "n8n": { "webhook": "" }
}
```

- `adresse`: jede Schnittstelle im OpenAI-Format, etwa Ollama (`http://127.0.0.1:11434/v1`), LM Studio
  (`http://127.0.0.1:1234/v1`) oder OpenRouter (`https://openrouter.ai/api/v1`).
- `name`: Modellname beim Anbieter. Bleibt er leer, wählst du das Modell in der App unter „Sprachmodell“.
- `schluessel`: nur für Anbieter, die einen verlangen. Er bleibt in dieser Datei und wird nie an den Browser gegeben.
  Alternativ die Umgebungsvariable `WERKBANK_SCHLUESSEL`.
- Adressen außerhalb dieses Rechners müssen mit `https` beginnen. Die Werkbank zeigt dann dauerhaft an,
  dass Inhalte den Rechner verlassen.
- Unterlagen für den Assistenten: Word (`.docx`), PDF und Textdateien. Der Text wird im Browser herausgelesen; ein gescanntes PDF ohne Text und altes `.doc` gehen nicht.
- Lokale Modelle brauchen eine Kontextlänge von mindestens 32.000 Token, sonst gehen die Vorgaben verloren.

## Schnittstellen (nur mit Node.js)

- **HTTP, lokal:** `POST /api/pruefen`, `/api/bpmn`, `/api/steckbrief` mit `{"text": "<Prozessbeschreibung>"}`.
- **MCP:** `node server/mcp.mjs` als stdio-Server in die Konfiguration des Agenten eintragen.
- **n8n:** Webhook in `werkbank.config.json`; in der App unter „n8n“ senden.

## Inhalt des Pakets

`dist/` Anwendung · `server/` Server (Node.js und Python), Rechenkern, MCP · `formate/` Formatbeschreibungen für
Prozess und Analyse · `LIZENZEN.md` enthaltene Bibliotheken.

## Grenzen

- Der Import der erzeugten BPMN-Datei in ARIS ist nicht erprobt. Die Datei besteht die Prüfung gegen das
  BPMN-2.0-Schema der OMG.
- Alle `.bat`-Dateien (`start`, `installieren`, `home-einrichten`, `flow-einrichten`) sind nicht auf Windows erprobt.
- Eine erneute Installation behält die Konfiguration im Benutzerordner. Liegt eine ältere Konfiguration noch im Programmordner, wird sie dorthin übernommen.
- Der Assistent ist mit einem Stellvertreter-Modell geprüft, nicht mit einem bestimmten lokalen Modell.
