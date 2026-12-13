# PAVO: Installation Schritt für Schritt

Die Anleitung gilt für das Paket `pavo-<version>.zip`, für die Installation direkt von GitHub und für den Copilot-Agenten „Prozessanalyst“. Für die Installation durch einen Agenten (Computer Use) gibt es die Kurzfassung [INSTALLATION-AGENT.md](INSTALLATION-AGENT.md).

**Wichtig vorab:** Die Windows-Skripte (`.bat`) und der Doppelklick unter macOS sind nicht erprobt, der Agent ist in keinem Microsoft-365-Mandanten gelaufen. Die Schritte beschreiben das vorgesehene Verhalten. Weicht etwas ab, hilft Abschnitt 6.

## Übersicht: Was brauchst du auf welchem Rechner?

| Rechner | Abschnitte | Ergebnis |
|---|---|---|
| Enterprise | 1, 2, 4 | PAVO ohne Außenverbindung, Prozessaufnahme über den Copilot-Agenten |
| Enterprise mit Firmen-KI | 1, 2, 4, 5 | zusätzlich Gespräch direkt in PAVO über Power Automate |
| DP Home | 1, 2, 3 | PAVO mit eigenem Sprachmodell (lokal oder OpenRouter) |

Es ist auf allen Rechnern dasselbe Paket. Ohne weitere Einrichtung läuft PAVO immer als Enterprise.

---

## 1. Voraussetzung prüfen

PAVO braucht **Node.js 20 oder neuer** oder **Python 3**.

| Laufzeit | Funktionsumfang |
|---|---|
| Node.js | alles: Anzeige, Bearbeiten, Analyse, Assistent, Flow, lokale Schnittstelle, MCP, n8n |
| nur Python | Anzeige, Bearbeiten, Analyse, Kopierweg zu Copilot. Kein Sprachmodell, kein Flow, keine Schnittstelle |

1. Eingabeaufforderung (Windows) oder Terminal (macOS) öffnen.
2. `node --version` eingeben. Erscheint `v20…` oder höher, ist alles da.
3. Sonst `python --version` (Windows) oder `python3 --version` (macOS) prüfen.
4. Fehlt beides: Node.js installieren. Auf dem Enterprise-Rechner über euer Softwareportal oder die IT.

DP Home und „Enterprise mit Firmen-KI“ brauchen Node.js.

## Update von „BPMN-Werkbank“ (bis Version 0.9.4)

Bis Version 0.9.4 hieß die App „BPMN-Werkbank“. Ein Update auf PAVO installierst du wie jede neue Version (Abschnitt 2 oder 2a). Dabei geschieht automatisch:

- Die Konfiguration zieht von `~/.bpmn-werkbank/werkbank.config.json` nach `~/.pavo/pavo.config.json` um. Home oder Flow bleiben eingerichtet.
- Die alte Installation (`BPMN-Werkbank` im Programmordner) und der alte Starter auf dem Desktop werden entfernt.
- Darstellung, Sprache und Farbe aus den Einstellungen bleiben erhalten.

Bis zum Update liest PAVO die alte Konfiguration weiter. Auch die Umgebungsvariablen `WERKBANK_CONFIG`, `WERKBANK_SCHLUESSEL` und `WERKBANK_FLOW_ZEIT` gelten weiter; die neuen Namen beginnen mit `PAVO_`.

## 2a. Von GitHub installieren (Rechner mit Node.js und Internet, etwa DP Home)

Dieser Weg braucht kein Zip. Er baut PAVO aus dem Repo, installiert es und prüft den Start.

1. Terminal öffnen.
2. Repo holen:
   ```bash
   git clone https://github.com/dpinart1/adonis-ai-forge-DP.git
   cd adonis-ai-forge-DP/app
   ```
   Ohne Git: auf GitHub „Code → Download ZIP“, entpacken und in den Ordner `app` wechseln.
3. Installieren:
   ```bash
   node scripts/einspielen.mjs          # Enterprise
   node scripts/einspielen.mjs --home   # zusätzlich Home für diesen Rechner einrichten
   ```
4. Das Skript meldet fünf Stufen mit `OK n/5`. Die letzte Zeile beginnt mit `ERGEBNIS` und nennt Version, Ort und Betriebsart.
5. Weiter mit Abschnitt 2, Schritt 5 (starten). Mit `--home` danach Abschnitt 3 ab Schritt 4 (Modell eintragen).

Update: im Repo-Ordner `git pull`, dann Schritt 3 wiederholen. Die Konfiguration bleibt erhalten.

Der Bau lädt Bibliotheken von `registry.npmjs.org`. Ist das auf einem Rechner gesperrt, nimm dort das Zip (Abschnitt 2).

## 2. PAVO installieren aus dem Zip (jeder Rechner)

1. `pavo-<version>.zip` an einen beliebigen Ort entpacken, zum Beispiel in „Downloads“.
   Nicht in den späteren Installationsordner entpacken (siehe Schritt 3).
2. Im entpackten Ordner die Installation starten:
   - **Windows:** Doppelklick auf `installieren.bat`
   - **macOS:** Doppelklick auf `installieren.command`. Blockiert macOS die Datei: Rechtsklick → „Öffnen“. Alternativ im Terminal `bash installieren.command`.
3. Das Skript kopiert PAVO in den Benutzerordner und legt einen Starter auf den Desktop. Administratorrechte sind nicht nötig.
   - Windows: `%LOCALAPPDATA%\PAVO`
   - macOS: `~/Applications/PAVO`
4. Am Ende steht im Fenster „Installiert in: …“ und „Betriebsart: enterprise“.
5. PAVO starten: Doppelklick auf **PAVO** auf dem Desktop.
6. Der Browser öffnet `http://127.0.0.1:4780`. Das Fenster des Servers bleibt offen, solange PAVO läuft.

**Kontrolle:** Oben in der App steht **„Enterprise“**. Öffne über „Import“ eine BPMN- oder Markdown-Datei; das Diagramm erscheint.

**Beenden:** im Serverfenster Strg+C oder das Fenster schließen.

**Ohne Installation:** `start.bat` oder `start.command` direkt im entpackten Ordner starten.

**Update:** neues Paket entpacken und `installieren` erneut ausführen. Vorher PAVO beenden. Die Konfiguration bleibt erhalten.

## 3. DP Home einrichten (nur auf dem Home-Rechner)

1. Sprachmodell bereitstellen, eine der beiden Möglichkeiten:
   - **Lokal:** Ollama oder LM Studio installieren und ein Modell laden. Die Kontextlänge muss mindestens 32.000 Token betragen.
   - **OpenRouter:** Konto und API-Schlüssel bereithalten.
2. Im Installationsordner (Abschnitt 2, Schritt 3) ausführen:
   - Windows: `home-einrichten.bat`
   - macOS: `home-einrichten.command`
3. Das Skript legt die Konfiguration an und trägt den Namen dieses Rechners ein. Der Pfad steht im Fenster:
   - Windows: `%USERPROFILE%\.pavo\pavo.config.json`
   - macOS: `~/.pavo/pavo.config.json`
4. Die Datei mit einem Texteditor öffnen und den Abschnitt `modell` anpassen. Die Zeile `rechner` nicht ändern.

   Lokal mit Ollama (Vorgabe):
   ```json
   "modell": { "adresse": "http://127.0.0.1:11434/v1", "name": "", "schluessel": "" }
   ```
   Lokal mit LM Studio:
   ```json
   "modell": { "adresse": "http://127.0.0.1:1234/v1", "name": "", "schluessel": "" }
   ```
   OpenRouter:
   ```json
   "modell": { "adresse": "https://openrouter.ai/api/v1", "name": "<anbieter/modell>", "schluessel": "<dein Schlüssel>" }
   ```
   Bleibt `name` leer, wählst du das Modell später in der App.
5. PAVO neu starten.

**Kontrolle:**
- Oben in der App steht **„Home“**.
- Unter „Sprachmodell“ ist das Modell wählbar und die Verbindung lässt sich testen.
- Bei OpenRouter zeigt die App dauerhaft an, dass Inhalte den Rechner verlassen.

Der Schlüssel bleibt in der Konfigurationsdatei auf dem Rechner und wird nicht an den Browser gegeben. Die Datei nicht weitergeben und nicht in ein Repo legen.

## 4. Copilot-Agent „Prozessanalyst“ einrichten (Enterprise)

Du brauchst den Ordner `agent-builder` (aus `prozessanalyst-agent-builder.zip` oder aus `enterprise-agent/build/`). Er enthält `anweisungen.txt`, `beschreibung.txt` und vier Skill-Pakete.

1. Ordner `agent-builder` bereitlegen.
2. In Microsoft 365 Copilot einen neuen Agenten anlegen und „Konfigurieren“ wählen.
3. Name, Beschreibung und Gesprächseinstiege aus `beschreibung.txt` übernehmen.
4. Den Inhalt von `anweisungen.txt` in das Feld „Anweisungen“ einfügen.
5. Unter „Wissen“ den OneDrive- oder SharePoint-Ordner hinzufügen, in dem Unterlagen liegen. Nur diesen einen Ordner freigeben.
6. „Dokumente, Diagramme und Code erstellen“ (Code Interpreter) einschalten. Ohne ihn kann der Agent sein Ergebnis nicht prüfen und keine Datei bereitstellen.
7. Unter „Skills“ die vier Dateien einzeln hochladen: `prozess-aufnehmen.zip`, `unterlagen-auswerten.zip`, `prozess-analysieren.zip`, `ergebnis-ausgeben.zip`.
8. Speichern und zunächst nur für dich freigeben.

**Kontrolle:** Schreibe dem Agenten „Ich möchte unseren Urlaubsantrag aufnehmen.“ Erwartet: eine Frage je Nachricht, am Ende eine Datei `urlaubsantrag.md`. Öffne sie in PAVO über „Import“; das Diagramm erscheint ohne Fehlerliste.

**Arbeitsweise danach:** Im Assistenten von PAVO den Kanal „Über Copilot kopieren“ nutzen. PAVO baut den Auftrag, du fügst ihn in Copilot ein und die Antwort wieder in PAVO. PAVO sendet dabei nichts.

Die beiden Agentenpakete entstehen mit `node scripts/agent-paket.mjs` im Ordner `app` und liegen danach in `enterprise-agent/build/`. Die Alternative `prozessanalyst-app.zip` (Upload über das Admin Center) ist für die IT gedacht. Ohne `enterprise-agent/einstellungen.json` wird sie ohne Ordnerzugriff und mit zufälliger App-Kennung gebaut und taugt so nur zum Ausprobieren.

## 5. Enterprise mit Firmen-KI über Power Automate (optional)

Voraussetzungen: Node.js, Power Automate mit Premium-Konnektor (HTTP-Auslöser), AI-Builder-Guthaben, und eure DLP-Richtlinien müssen beides zulassen.

1. Den Flow nach `FLOW.md` (liegt im Installationsordner) bauen: Auslöser „Beim Empfang einer HTTP-Anforderung“, Aktion „Prompt ausführen“, Aktion „Antwort“.
2. Beim Auslöser „Wer kann den Flow auslösen“ auf **„Jeder“** stellen. PAVO schickt kein Entra-ID-Token mit; die Adresse des Flows ist damit der Zugangsschlüssel.
3. Flow speichern und die angezeigte HTTP-URL kopieren (beginnt mit `https://`, enthält `sig=`).
4. Im Installationsordner `flow-einrichten.bat` oder `flow-einrichten.command` ausführen.
5. Die angelegte Konfiguration öffnen (Pfad wie in Abschnitt 3) und die URL bei `adresse` eintragen:
   ```json
   { "modus": "flow", "rechner": "<nicht ändern>", "flow": { "adresse": "https://…sig=…" } }
   ```
6. PAVO neu starten.

**Kontrolle:** Oben steht **„Enterprise + Flow“**. Unter „Sprachmodell“ auf „Verbindung testen“ klicken; das löst einen echten Flow-Lauf aus.

Die Flow-Adresse wie ein Passwort behandeln. Sie bleibt im Server und erscheint weder im Browser noch im Protokoll.

## 6. Wenn etwas nicht geht

| Anzeichen | Ursache und Abhilfe |
|---|---|
| „Weder Node.js noch Python 3 gefunden“ | Abschnitt 1: Node.js installieren, danach ein neues Fenster öffnen |
| „Dieses Paket liegt im Installationsordner“ | Paket an einem anderen Ort entpacken und von dort installieren |
| „Ersetzen … fehlgeschlagen“ (Windows) | PAVO läuft noch. Serverfenster schließen, Installation wiederholen |
| Browser zeigt „Seite nicht erreichbar“ | Das Serverfenster wurde geschlossen oder Port 4780 ist belegt. Mit anderem Port starten: Umgebungsvariable `PORT=4781` setzen |
| App zeigt „Enterprise“ statt „Home“ oder „Flow“ | Auf der Seite „Sprachmodell“ steht der Grund. Häufig: PAVO läuft mit Python statt Node.js, `rechner` passt nicht zu diesem Rechner, oder die Adresse fehlt |
| Konfiguration stammt von einem anderen Rechner | Gewollt wirkungslos. Datei löschen und `home-einrichten` bzw. `flow-einrichten` auf diesem Rechner neu ausführen |
| macOS öffnet `.command` nicht | Rechtsklick → „Öffnen“, oder im Terminal `bash <datei>.command` |
| Flow antwortet nicht | Power Automate beantwortet eine wartende Anfrage höchstens 120 Sekunden. Weitere Ursachen und der Firmen-Proxy stehen in `FLOW.md` |
| `.bat` bricht mit einer anderen Meldung ab | Meldung notieren und melden; diese Skripte sind unter Windows nicht erprobt |

## 7. Deinstallieren

1. PAVO beenden.
2. Installationsordner löschen (Abschnitt 2, Schritt 3).
3. Starter auf dem Desktop löschen.
4. Konfigurationsordner `.pavo` im Benutzerordner löschen. Er enthält gegebenenfalls deinen API-Schlüssel oder die Flow-Adresse.

PAVO schreibt sonst nichts auf den Rechner; geladene Prozesse werden nicht gespeichert.
