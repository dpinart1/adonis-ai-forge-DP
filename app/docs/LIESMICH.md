# BPMN-Werkbank

Lokale Anwendung: Prozessbeschreibung einlesen, als BPMN 2.0 anzeigen, prüfen, anpassen, analysieren und exportieren.
Sie läuft nur auf diesem Rechner (127.0.0.1) und braucht keine Installation, nur Node.js 20 oder neuer **oder** Python 3.

## Starten

| System | So geht es |
|---|---|
| Windows | Doppelklick auf `start.bat` |
| macOS, Linux | Doppelklick auf `start.command` oder `bash start.command` |

Der Browser öffnet `http://127.0.0.1:4780`. Beenden mit Strg+C im Fenster des Servers.
Anderer Port: Umgebungsvariable `PORT` setzen, zum Beispiel `PORT=4781`.

Mit Node.js stehen alle Funktionen bereit. Mit Python läuft die Werkbank als reine Anzeige- und Bearbeitungsanwendung:
ohne Sprachmodell, ohne lokale Schnittstelle, ohne n8n.

## Zwei Betriebsarten

**Enterprise (Vorgabe).** Ohne die Datei `werkbank.config.json` baut die Werkbank keine Verbindung nach außen auf.
Den Prozess beschreibst du mit dem Copilot-Agenten „Prozessanalyst“; seine Ausgabe öffnest du in der Werkbank
(Datei öffnen oder Text einfügen).

**Home.** Lege `werkbank.config.json` neben die Startdateien (Vorlage: `werkbank.config.beispiel.json`) und starte neu.
Dann führt der Assistent der Werkbank das Gespräch selbst, mit denselben Anweisungen und demselben Ausgabeformat.

```json
{
  "modus": "home",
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
- `start.bat` ist nicht auf Windows erprobt.
- Der Assistent ist mit einem Stellvertreter-Modell geprüft, nicht mit einem bestimmten lokalen Modell.
