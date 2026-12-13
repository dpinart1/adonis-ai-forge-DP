# Firmen-KI über Power Automate anbinden (Betriebsart „flow“)

Mit dieser Betriebsart führt der Assistent der Werkbank Gespräch und Analyse im Unternehmen selbst, ohne eigenes
Sprachmodell: Die Werkbank ruft einen Power-Automate-Flow auf, der Flow fragt einen AI-Builder-Prompt und gibt
dessen Antwort zurück. Die Werkbank prüft jedes Ergebnis wie im Home-Setup.

**Stand der Prüfung:** Die Werkbank-Seite ist gegen einen Stellvertreter-Flow getestet. In einer echten
Power-Platform-Umgebung ist nichts davon gelaufen. Lizenz, DLP-Richtlinien und das Verhalten des AI-Builder-Modells
musst du in eurer Umgebung prüfen.

## Richtung der Verbindung

```
Werkbank (dein Rechner)  ──HTTPS-Anfrage──▶  Flow  ──▶  AI-Builder-Prompt
                         ◀──Antwort────────  Flow  ◀──
```

Die Verbindung geht immer von der Werkbank aus; die Antwort kommt auf derselben Verbindung zurück. Der Flow muss
deinen Rechner nicht erreichen, und das kann er auch nicht: Die Werkbank lauscht nur auf `127.0.0.1`. Es wird kein
Port geöffnet und kein Gateway gebraucht.

## Voraussetzungen

- Auslöser **„Beim Empfang einer HTTP-Anforderung“** („When an HTTP request is received“). Das ist ein
  Premium-Konnektor.
- AI-Builder-Aktion **„Prompt ausführen“** („Run a prompt“); sie verbraucht AI-Builder-Guthaben.
- Eure DLP-Richtlinien müssen beide Konnektoren in derselben Gruppe zulassen.
- Node.js 20 oder neuer auf dem Rechner (der Python-Server kann keinen Flow aufrufen).

## 1. Prompt in AI Builder anlegen

Lege einen eigenen Prompt mit drei Text-Eingaben an: `anweisung`, `gespraech`, `frage`. Inhalt des Prompts:

```
{anweisung}

---
BISHERIGES GESPRÄCH (die letzte Nachricht des Nutzers steht am Ende):
{gespraech}

Antworte als ASSISTENT auf die letzte Nachricht des Nutzers. Halte dich genau an die Anweisung oben.
Gib ein Ergebnis nur in dem dort beschriebenen Format aus.
```

Einstellungen des Prompts:

- Ausgabe als **Text**, nicht als JSON. Die Werkbank liest den json-Block selbst aus dem Text.
- Ein Modell mit großem Kontext und großer Ausgabelänge wählen. Die Anweisung ist rund 30.000 Zeichen lang, ein
  vollständiger Prozess in der Antwort kann 10.000 Zeichen und mehr haben.
- Keine Wissensquellen, kein Code Interpreter.

## 2. Flow bauen

1. **Erstellen → Sofortiger Cloud-Flow → „Beim Empfang einer HTTP-Anforderung“.**
2. Im Auslöser:
   - **Wer kann den Flow auslösen: „Jeder“ („Anyone“).** Die Werkbank meldet sich nicht mit einem
     Entra-ID-Token an; mit „Jeder Benutzer in meinem Mandanten“ lehnt der Flow ihre Anfragen ab. Bei „Jeder“ ist
     die Adresse selbst der Zugangsschlüssel (siehe „Sicherheit“).
   - **Methode:** POST.
   - **JSON-Schema des Anforderungstexts:**

     ```json
     {
       "type": "object",
       "properties": {
         "quelle": { "type": "string" },
         "version": { "type": "string" },
         "anweisung": { "type": "string" },
         "gespraech": { "type": "string" },
         "frage": { "type": "string" },
         "nachrichten": {
           "type": "array",
           "items": { "type": "object", "properties": { "role": { "type": "string" }, "content": { "type": "string" } } }
         }
       }
     }
     ```
3. Aktion **„Prompt ausführen“**: deinen Prompt wählen, die Eingaben `anweisung`, `gespraech`, `frage` mit den
   gleichnamigen Werten des Auslösers füllen.
4. Aktion **„Antwort“** („Response“):
   - Statuscode `200`
   - Kopfzeile `Content-Type: application/json`
   - Text: `{ "antwort": <Ausgabe „Text“ der Prompt-Aktion> }`. Damit Anführungszeichen und Zeilenumbrüche gültig
     bleiben, den Text als Ausdruck setzen:
     `setProperty(json('{}'), 'antwort', outputs('Prompt_ausführen')?['body/responsev2/predictionOutput/text'])`
     (den Namen der Aktion und den Pfad der Ausgabe aus der dynamischen Auswahl übernehmen; er kann in eurer
     Umgebung anders heißen).
   - Alternativ: Kopfzeile `Content-Type: text/plain` und als Text nur die Ausgabe „Text“. Die Werkbank nimmt
     beides an.
   - **„Asynchrone Antwort“ ausgeschaltet lassen.**
5. Speichern. Danach zeigt der Auslöser die **HTTP-URL** an; sie beginnt mit `https://` und enthält `sig=…`.

## 3. Werkbank einrichten

1. Im Programmordner `flow-einrichten.bat` (Windows) oder `flow-einrichten.command` (macOS) ausführen. Das legt
   `~/.bpmn-werkbank/werkbank.config.json` für diesen Rechner an:

   ```json
   {
     "modus": "flow",
     "rechner": "<Name dieses Rechners>",
     "flow": { "adresse": "" }
   }
   ```
2. Die HTTP-URL des Flows bei `adresse` eintragen und die Werkbank neu starten.
3. In der Werkbank steht oben **„Enterprise + Flow“**. Unter **Sprachmodell → Verbindung testen** schickt die
   Werkbank eine kurze Testanfrage (das ist ein echter Flow-Lauf).
4. Im Assistenten wählst du oben den Kanal: **Power Automate** oder **Über Copilot kopieren**. Die Zeile daneben
   nennt, was gerade aktiv ist.

Gibt es schon eine Konfiguration (etwa von Home), überschreibt das Skript sie nicht; dann `modus` und `flow` von
Hand eintragen.

## Was der Flow erhält und zurückgibt

Anfrage (POST, JSON):

| Feld | Inhalt |
|---|---|
| `quelle`, `version` | `bpmn-werkbank` und die Programmversion |
| `anweisung` | Arbeitsanweisung, Skills, Formate und, falls geladen, der Prozess |
| `gespraech` | bisheriger Verlauf als Text, abwechselnd `NUTZER:` und `ASSISTENT:` |
| `frage` | die letzte Nachricht des Nutzers (steht auch am Ende von `gespraech`) |
| `nachrichten` | derselbe Verlauf einzeln, falls du statt AI Builder eine Chat-Schnittstelle ansprichst |

Antwort: Status 200 mit `{ "antwort": "…" }` (oder `{ "text": "…" }`) oder als reiner Text.

## Grenzen

- **120 Sekunden:** Power Automate beantwortet eine wartende HTTP-Anfrage höchstens zwei Minuten lang. Braucht das
  Modell länger, meldet die Werkbank `flow_zeit` oder den Status des Flows. Abhilfe: schnelleres Modell, kleinerer
  Prozess, oder der Kopierweg.
- **Kein Mitlesen:** Die Antwort erscheint am Stück, nicht Wort für Wort.
- **Größe:** Eine Anfrage darf höchstens 2 MB groß sein. Enger ist die Eingabegrenze des AI-Builder-Modells; sie
  hängt vom gewählten Modell ab und ist hier nicht geprüft.
- **Schneidet das Modell die Antwort ab,** besteht sie die Prüfung der Werkbank nicht. Die Werkbank bittet dann bis
  zu zweimal um Korrektur und übernimmt sonst nichts.

## Sicherheit

- Mit „Jeder“ kann jeder den Flow auslösen, der die Adresse kennt. Sie ist wie ein Kennwort zu behandeln: nicht
  weitergeben, nicht in ein Repository legen. Die Werkbank hält sie nur im Server; im Browser und im Status steht
  nur der Hostname, im Protokoll wird `sig=` geschwärzt.
- Ist die Adresse bekannt geworden, den Zugangsschlüssel des Flows neu erzeugen (Microsoft: „Regenerate the SAS key
  used in HTTP trigger flows“) und die neue Adresse eintragen.
- Prozessinhalte gehen in dieser Betriebsart an den Flow und damit in euren Mandanten. Die Werkbank zeigt das an.
  Ohne Flow-Konfiguration bleibt sie bei „Enterprise“ und sendet nichts.
- Die Konfiguration gilt nur für den Rechner, für den sie ausgestellt ist; auf einem anderen Rechner fällt die
  Werkbank auf „Enterprise“ zurück.

## Firmen-Proxy

Der Server der Werkbank ruft den Flow direkt auf. Erzwingt euer Netz einen Proxy, erreicht er die Adresse so
nicht (`nicht_erreichbar`). Neuere Node-Versionen können die Proxy-Angaben der Umgebung übernehmen
(`NODE_USE_ENV_PROXY=1` zusammen mit `HTTPS_PROXY`), und ein firmeneigenes Stammzertifikat lässt sich über
`NODE_EXTRA_CA_CERTS` angeben. Beides ist hier nicht geprüft; ob es bei euch nötig ist, zeigt der Verbindungstest.

## Fehlermeldungen

| Meldung im Assistenten | Bedeutung |
|---|---|
| `flow 401` / `flow 403` | Der Flow verlangt eine Anmeldung: Auslöser steht nicht auf „Jeder“, oder die Adresse ist veraltet |
| `flow 400` | Die Anfrage passt nicht zum Schema des Auslösers |
| `flow 502` / `flow 504` | Der Flow hat nicht rechtzeitig geantwortet oder ist fehlgeschlagen (Laufverlauf im Flow ansehen) |
| `flow_zeit` | Keine Antwort innerhalb der Wartezeit |
| `flow_antwort` | Antwort leer oder ohne Feld `antwort` |
| `nicht_erreichbar` | Der Rechner erreicht die Adresse nicht (Netz, Proxy, Tippfehler) |

Quellen (Microsoft Learn): „Add OAuth authentication for HTTP request triggers“, „Limits of automated, scheduled,
and instant flows“ (Anfragegrenzen), „Use your prompt in Power Automate“.
