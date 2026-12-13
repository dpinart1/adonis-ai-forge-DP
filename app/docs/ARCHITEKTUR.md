# BPMN-Werkbank: Beschreibung für die Architektur

Dieses Dokument beschreibt das Werkzeug so, dass es sich in eine bestehende Architektur einordnen lässt: Zweck, Bausteine, Schnittstellen, Datenflüsse, Betrieb und Grenzen. Details zur Entstehung stehen in [PLAN.md](PLAN.md).

## Steckbrief

| Merkmal | Wert |
|---|---|
| Zweck | Prozesse aus Gespräch oder Unterlagen aufnehmen, als BPMN 2.0 darstellen, prüfen, anpassen, analysieren, exportieren |
| Art | lokale Webanwendung für einen Nutzer, dazu ein deklarativer Copilot-Agent |
| Laufzeit | Node.js ab 20 (voller Umfang) oder Python 3 (nur Anzeige, Bearbeiten, Analyse laden) |
| Erreichbarkeit | nur `127.0.0.1`, Port 4780 (über `PORT` änderbar) |
| Datenhaltung | keine. Prozesse liegen nur im Arbeitsspeicher des Browsers; gespeichert wird durch Export |
| Konfiguration | eine JSON-Datei im Benutzerordner, an den Rechner gebunden |
| Abhängigkeiten zur Laufzeit | keine Pakete; Bibliotheken sind in `dist/` gebündelt |
| Quelle | `app/` (Werkbank), `enterprise-agent/` (Agent) |

## Einordnung

```
Enterprise                                         DP Home
┌───────────────────────────┐                      ┌───────────────────────────┐
│ Copilot-Agent             │                      │ Sprachmodell              │
│ „Prozessanalyst“ + Skills │                      │ lokal (Ollama, LM Studio) │
└────────────┬──────────────┘                      │ oder OpenRouter           │
   Datei oder Zwischenablage                       └────────────▲──────────────┘
   (Markdown mit JSON-Block)                            HTTPS / HTTP lokal
             │                                                  │
┌────────────▼──────────────────────────────────────────────────┴──────────────┐
│ BPMN-Werkbank (Browser + lokaler Server auf 127.0.0.1)                        │
│ prüfen → BPMN erzeugen → anzeigen → bearbeiten → analysieren → exportieren    │
└────────────┬──────────────────────────────┬──────────────────────────┬───────┘
        .bpmn-Datei                    HTTP lokal / MCP             Webhook
             │                              │                          │
        ARIS, andere                   Agenten, Skripte              n8n (nur Home)
        BPMN-Werkzeuge
```

Optional im Enterprise-Setup: Der Server ruft statt eines Modells einen Power-Automate-Flow mit AI-Builder-Prompt auf (Betriebsart `flow`).

## Bausteine

| Baustein | Ort | Aufgabe |
|---|---|---|
| Oberfläche | `src/`, gebaut nach `dist/` | TypeScript ohne UI-Framework; Diagramm mit `bpmn-js` |
| Rechenkern | `src/prozess.ts`, `generator.ts`, `regeln.ts`, `analyse.ts`, `steckbrief.ts`, `bpmn.ts` | Prüfung, BPMN-Erzeugung mit Layout, Modellierungsregeln, Kennzahlen, Steckbrief, Zurücklesen von BPMN |
| Rechenkern für den Server | `server/kern.mjs` (aus `src/` erzeugt) | derselbe Code für HTTP-Schnittstelle, MCP und das Prüfskript des Agenten |
| Server | `server/server.mjs` | liefert `dist/` aus, lokale Schnittstelle, Vermittler zu Modell, Flow und n8n; hält alle Geheimnisse |
| Ausweichserver | `server/server.py` | liefert nur `dist/` aus; immer Betriebsart Enterprise |
| MCP-Server | `server/mcp.mjs` | stdio-Server mit fünf Werkzeugen |
| Einrichtung | `server/einrichten.mjs`, `installieren.*`, `scripts/einspielen.mjs` | Installation in den Benutzerordner, Konfiguration für diesen Rechner |
| Agent | `enterprise-agent/` | Anweisungen und vier Skills für Microsoft 365 Copilot |
| Anweisungen | `prompts/`, `enterprise-agent/skills/` | Formate und Methodik; Agent und Assistent nutzen dieselben Texte |

Ein Grundsatz trägt die Architektur: **Das Sprachmodell liefert nur strukturierte Beschreibung, nie BPMN.** Diagramm und Datei berechnet der Rechenkern deterministisch. Deshalb liefern Enterprise und Home bei gleicher Eingabe dieselbe Datei.

## Betriebsarten

| Betriebsart | Voraussetzung | Verbindungen nach außen | Gespräch führt |
|---|---|---|---|
| `enterprise` (Vorgabe) | keine | keine | der Copilot-Agent; Übergabe per Datei oder Kopierweg |
| `flow` | Konfiguration mit Flow-Adresse, Node.js | an den Power-Automate-Flow im eigenen Mandanten | die Werkbank über den Flow |
| `home` | Konfiguration mit Modell, Node.js | an das eingetragene Modell; bei OpenRouter verlassen Inhalte den Rechner | die Werkbank über das Modell |

`home` und `flow` gelten nur, wenn die Konfiguration den Namen dieses Rechners trägt. Fehlt die Datei, fehlt der Name oder passt er nicht, läuft die Werkbank als `enterprise`. Die aktive Betriebsart steht dauerhaft in der Oberfläche.

## Datenformate

| Format | Kennung | Inhalt | Beschreibung |
|---|---|---|---|
| Prozessbeschreibung | `prozess-json/1` | Pools, Lanes, Schritte (start, aufgabe, entscheidung, parallel, zwischenereignis, ende), Folgen, Nachrichten | `prompts/ausgabeformat.md` |
| Analyse | `analyse-json/1` | Bewertung in sechs Dimensionen, Befunde mit Bezug auf Schritte, Maßnahmen, offene Fragen, Soll-Prozess | `prompts/analyseformat.md` |
| Diagramm | BPMN 2.0 XML mit Diagrammdaten | Austausch mit ARIS und anderen Werkzeugen | geprüft gegen das Schema der OMG |

Transport ist ein Markdown-Dokument mit genau einem `json`-Codeblock. Eingelesen werden `.md`, `.json`, `.txt` und `.bpmn`; als Unterlagen für den Assistenten zusätzlich `.docx` und PDF (Text wird im Browser herausgelesen).

## Schnittstellen

### HTTP, nur lokal (Node.js)

| Aufruf | Zweck | Verfügbar |
|---|---|---|
| `GET /api/status` | Betriebsart, Version, Hinweise zur Konfiguration, Modellhost (nie Schlüssel oder Adresse mit Schlüssel) | immer |
| `POST /api/pruefen` | Prozessbeschreibung prüfen: Fehler, Hinweise, Kennzahlen, Qualitätsurteil | immer |
| `POST /api/bpmn` | BPMN 2.0 erzeugen | immer |
| `POST /api/steckbrief` | Prozesssteckbrief als Markdown | immer |
| `GET /api/modelle` | Modelle des eingetragenen Anbieters | `home` |
| `POST /api/chat` | Gespräch mit Modell oder Flow, Antwort als Strom | `home`, `flow` |
| `POST /api/n8n` | Prozess oder Analyse an den hinterlegten Webhook | `home` mit Webhook |

Eingabe der drei Rechenaufrufe: `{"text": "<Markdown oder JSON>"}`. Anfragen nur als `application/json`, höchstens 2 MB.

### MCP (stdio)

`node server/mcp.mjs` im Installationsordner. Werkzeuge: `format_lesen`, `prozess_pruefen`, `analyse_pruefen`, `bpmn_erzeugen`, `steckbrief_erzeugen`. Der MCP-Server rechnet nur und baut keine Verbindungen auf.

Eintrag für einen MCP-Client:

```json
{ "mcpServers": { "bpmn-werkbank": { "command": "node", "args": ["<Installationsordner>/server/mcp.mjs"] } } }
```

### Ausgehend

| Ziel | Wann | Inhalt |
|---|---|---|
| Sprachmodell (OpenAI-Format, `/chat/completions`) | `home` | Anweisungen, Gespräch, geladener Prozess |
| Power-Automate-Flow | `flow` | `anweisung`, `gespraech`, `frage`, `nachrichten`; Aufbau in [FLOW.md](FLOW.md) |
| n8n-Webhook | `home`, auf Knopfdruck | `{quelle, version, art, name, inhalt}` |

### Dateien

Import und Export über den Browser. Die Werkbank liest und schreibt selbst keine Dateien außer der Konfiguration bei der Einrichtung.

## Datenflüsse

1. **Aufnehmen (Enterprise):** Nutzer ↔ Copilot-Agent → Markdown-Datei → Werkbank prüft → Diagramm.
2. **Aufnehmen (Home, Flow):** Nutzer ↔ Assistent der Werkbank ↔ Server ↔ Modell oder Flow → geprüftes Ergebnis → Diagramm.
3. **Anpassen:** Formular in der Seitenleiste, oder Änderungswunsch über Assistent bzw. Kopierweg. Jede Änderung läuft durch die Prüfung und ist rückgängig zu machen.
4. **Analysieren:** Kennzahlen berechnet die Werkbank ohne Modell. Bewertung, Befunde und Soll-Prozess kommen vom Agenten oder Assistenten als `analyse-json/1`; die Werkbank zeigt Ist und Soll und erzeugt den Report (HTML).
5. **Bestand übernehmen:** vorhandene `.bpmn`-Datei (etwa aus ARIS) wird in `prozess-json/1` zurückgelesen und ist danach bearbeitbar und analysierbar.

Kein Ergebnis eines Modells wird ungeprüft übernommen. Scheitert die Prüfung, fordert der Assistent höchstens zweimal eine Korrektur an.

## Sicherheit und Datenschutz

| Zusage | Umsetzung |
|---|---|
| Nur lokal erreichbar | Server bindet an `127.0.0.1`, prüft die Host-Kopfzeile |
| Keine Nutzung durch fremde Webseiten | Prüfung von `Origin` und `Sec-Fetch-Site` für `/api/*`, nur `application/json` |
| Browser spricht nur mit dem eigenen Server | Content-Security-Policy mit `connect-src 'self'` |
| Enterprise sendet nichts | ohne gültige Konfiguration gibt es keinen ausgehenden Aufruf |
| Geheimnisse bleiben im Server | Schlüssel und Flow-Adresse stehen nur in der Konfiguration oder in Umgebungsvariablen; sie werden in Antworten und im Protokoll geschwärzt |
| Kein HTML oder Skript aus Inhalten | Texte werden als Text gesetzt; der Report maskiert alle Inhalte |
| Externe Ziele nur verschlüsselt | Adressen außerhalb des Rechners müssen mit `https` beginnen; Weiterleitungen werden nicht verfolgt |
| Sichtbarkeit | verlassen Inhalte den Rechner, zeigt die Oberfläche das dauerhaft an |

Einstufung der Daten: Prozessbeschreibungen können interne Abläufe enthalten. Im Enterprise-Setup bleiben sie auf dem Rechner und im Mandanten (Copilot, optional Flow). Im Home-Setup mit OpenRouter gehen sie an einen externen Anbieter; dort keine Firmendaten verwenden.

## Betrieb

| Thema | Angabe |
|---|---|
| Installation | Zip mit `installieren.*` oder von GitHub mit `node scripts/einspielen.mjs`; siehe [INSTALLATION.md](INSTALLATION.md) |
| Installationsort | Windows `%LOCALAPPDATA%\BPMN-Werkbank`, macOS/Linux `~/Applications/BPMN-Werkbank` |
| Konfiguration | `~/.bpmn-werkbank/werkbank.config.json`; Vorrang hat die Umgebungsvariable `WERKBANK_CONFIG` |
| Umgebungsvariablen | `PORT`, `WERKBANK_CONFIG`, `WERKBANK_SCHLUESSEL`, `WERKBANK_FLOW_ZEIT` |
| Start, Stopp | `start.*` bzw. Starter auf dem Desktop; Beenden durch Schließen des Serverfensters. Kein Dienst, kein Autostart |
| Update | neu installieren; die Konfiguration bleibt |
| Protokoll | Ausgabe im Serverfenster, keine Protokolldatei |
| Sicherung | nicht nötig; es gibt keinen Datenbestand |
| Rechte | keine Administratorrechte |
| Prüfung des Stands | `bash scripts/check.sh` im Ordner `app` (Typen, Tests, Schema, Bau, Pakete, Abnahme im Browser) |

## Erweiterungspunkte

- **Anderes Sprachmodell:** jede Schnittstelle im OpenAI-Format; nur die Konfiguration ändert sich.
- **Firmen-KI ohne Flow:** Azure OpenAI spricht fast dasselbe Format wie der vorhandene Modellweg; ein eigener Adapter ist nicht gebaut.
- **Weitere Abnehmer:** über die lokale HTTP-Schnittstelle, MCP oder n8n, ohne Eingriff in die Werkbank.
- **Weitere Prüfregeln:** `src/regeln.ts`; sie wirken in App, Schnittstelle, MCP und Agentenprüfer zugleich.
- **Andere Methodik des Agenten:** `enterprise-agent/skills/`; der Assistent im Home-Setup übernimmt die Texte unverändert.

## Grenzen und offene Nachweise

- **Einzelplatz:** keine Mehrbenutzerfähigkeit, keine Anmeldung, keine zentrale Ablage, keine Versionierung von Modellen.
- **BPMN-Umfang:** gerader Ablauf, Entscheidungen, parallele Zweige, Zwischenereignisse, Nachrichten zwischen Pools. Datenobjekte, Anmerkungen und Inhalte von Teilprozessen werden angezeigt, aber nicht bearbeitet.
- **Layout:** automatisch berechnet; Linien können in dichten Modellen durch fremde Elemente laufen.
- **Flow:** setzt einen HTTP-Auslöser voraus, den „Jeder“ auslösen darf; eine Anmeldung mit Entra-ID-Token ist nicht gebaut.
- **Nicht erprobt:** Import in ARIS und echter ARIS-Export, der Agent in einem Microsoft-365-Mandanten, der Flow in Power Platform, ein echtes Sprachmodell im Home-Setup, n8n gegen eine echte Instanz, alle Skripte unter Windows.
