# Plan PAVO

Arbeitsweg nach DevCraft, bewusst verkürzt: ein Plan, eine Prüfung (`scripts/check.sh`), keine weiteren Begleitdokumente.

## Ziel

Eine schlanke lokale App mit vier Aufgaben: Prozesse schneller beschreiben, Beschreibungen in ein BPMN-2.0-Modell überführen, Modelle anpassen und bestehende Prozesse (etwa aus ARIS exportiert) analysieren und mit dem Nutzer verbessern.

- **Enterprise:** Die Beschreibung entsteht vorher mit Copilot und liegt als Datei vor. Die App arbeitet ohne Sprachmodell und ohne Verbindung nach außen.
- **DP Home:** Die App führt Analyse, Gespräch und Iteration selbst, mit lokalem Modell oder OpenRouter.
- **Gleicher Output:** Beide Wege liefern ein Prozess-JSON. Ein einziger Generator ohne Sprachmodell macht daraus die BPMN-Datei.

## Nicht-Ziele

Freier BPMN-Editor im Diagramm, ADONIS-Kompatibilität, Benutzerverwaltung, Datenbank, Cloud-Betrieb, Review-Agent, Eingabe des Schlüssels im Browser.

## Entscheidungen

| Entscheidung | Grund | Verworfen |
|---|---|---|
| TypeScript, gesamte Logik im Browser | Anzeige (`bpmn-js`) ist JavaScript; der Server bleibt austauschbar | Python mit NiceGUI wie EviDoc: zwei Sprachen, Diagramm nur eingebettet |
| Node-Server, Python als Ausweichweg | Beide liefern nur `dist/` aus, je rund 60 Zeilen ohne Abhängigkeiten | Electron, FastAPI |
| Standard-BPMN 2.0 statt ADONIS | Vorgabe vom 12.12.2026 | ADONIS-Namespace und -Maße |
| Sprachmodell liefert JSON, nie XML | XML mit Koordinaten vom Modell ist langsam und fehleranfällig | Modell schreibt BPMN direkt |
| Zielwerkzeug ARIS über Standard-BPMN | ARIS liest `.bpmn` nach BPMN 2.0; die Datei bleibt frei von Herstellererweiterungen und wird gegen das OMG-Schema geprüft | ARIS-eigenes Format (AML) |
| Kein UI-Framework | drei Seiten, wenig Zustand | React, Vue |

Aus EviDoc übernommen: Start per Doppelklick, Betrieb ohne und mit Modell, OpenAI-kompatible Modellanbindung, Deutsch als Leitfassung.

## Slices

| Slice | Ergebnis | Abnahme | Stand |
|---|---|---|---|
| S1 Viewer | Gerüst mit Design, `.bpmn` laden, Zoom, Detail-Seitenleiste, Glossar, Einstellungen | alle Modelle aus `Create_BPMN/` werden dargestellt; `check.sh` grün gegen beide Server | erledigt |
| S2 Import und Export | Prozess-JSON als Format, Agent `PAVO`, Import `.md`/`.json`/`.txt`, Prüfung mit Fehlern und Hinweisen, Generator mit Layout, Export `.bpmn` | zwei unveränderte Modell-Ergebnisse und das Formatbeispiel ergeben gültiges, überlappungsfreies BPMN; `check.sh` grün | erledigt |
| S3 Bestand und Bearbeiten | Bestehendes BPMN in das Prozess-JSON zurücklesen; Schritt, Pool, Lane und Prozess in der Seitenleiste ändern, Schritt einfügen und löschen, Rückgängig; Export des Prozess-JSON | alle Modelle aus `Create_BPMN/` werden übernommen; Erzeugen und Zurücklesen ergibt denselben Prozess; `check.sh` grün | erledigt |
| S4 Analyse einlesen | Format `analyse-json/1`, Kennzahlen aus dem Modell, Seite „Analyse“, Marken im Diagramm, Ist/Soll, Report als HTML | eine durchgespielte Analyse wird ohne Befund übernommen, ihr Soll-Prozess besteht das BPMN-Schema; `check.sh` grün | erledigt |
| S5 Enterprise-Agent | Deklarativer Agent „Prozessanalyst“ für Microsoft 365 Copilot mit vier Skills (aufnehmen, Unterlagen auswerten, analysieren, ausgeben) und Prüfskript; Paketbau mit Grenzprüfung | Paket hält die dokumentierten Grenzen ein; ein Durchlauf mit den Skills ergibt eine gültige Analyse | erledigt, im Mandanten nicht erprobt |
| S6 Modus und Assistent (Home) | Betriebsart über `pavo.config.json`, im Kopf und in der Fußzeile angezeigt; Modellanbindung über den Node-Server (OpenAI-Format: Ollama, LM Studio, OpenRouter); Assistent mit den Anweisungen, Skills und Formaten des Agenten; Korrekturrunde bei Prüffehlern | Gegen ein Stellvertreter-Modell: Rückfrage, fehlerhaftes Ergebnis, Korrektur, gültiges Ergebnis im Modell; Analyse; Unterlage; Schlüssel nie im Browser | erledigt, mit keinem echten Modell erprobt |
| S7 Orientierung und Lesbarkeit | Seitenleiste in vier Gruppen mit Symbolen, Startseite, Titelzeile, Werkzeuge im Diagramm (Suche, Pfad, Karte, Zoom, Vollbild, Tasten), Tafel unter dem Diagramm, Import & Export mit Einfügen, SVG, PNG, Steckbrief; Modellierungsregeln mit Qualitätsurteil | `check.sh` grün gegen beide Server | erledigt |
| S8 Schnittstellen und Auslieferung | Lokale HTTP-Schnittstelle, MCP-Server, n8n (Home); Paket mit `dist/`, Servern, Kurzanleitung | Paket startet an einem fremden Ort ohne `node_modules` mit Node.js und mit Python; MCP antwortet | erledigt, `start.bat` nicht auf Windows erprobt |
| S9 Enterprise mit Assistent | Kopierweg zum Copilot-Agenten (Auftrag kopieren, Antwort einfügen, prüfen, übernehmen, Korrekturauftrag); Betriebsart `flow` über einen Power-Automate-Flow mit AI Builder; Kanalwahl mit Anzeige des aktiven Kanals | Kopierweg im Browser auf beiden Servern; Flow gegen einen Stellvertreter: Anfrage, Antwort, Fehler, Wartezeit, kein Schlüssel im Browser oder Protokoll | erledigt, nicht in Power Platform erprobt |

## Modus

- **Enterprise ist Vorgabe.** Ohne `pavo.config.json` mit `"modus": "home"` kennt der Server keinen Weg zu einem Sprachmodell oder Webhook; die Endpunkte dafür antworten mit 403. Der Assistent bleibt im Menü sichtbar und erklärt, wie es im jeweiligen Setup geht. Kennzahlen, Regelprüfung, das Einlesen einer Analyse, Report und die lokale Schnittstelle funktionieren auch hier.
- **Home** steht in der Konfigurationsdatei neben den Startdateien (Adresse, Modell, Schlüssel, Webhook). Der Browser spricht weiterhin nur mit dem eigenen Server, der Server reicht an das Modell durch. Adressen außerhalb des Rechners müssen `https` verwenden.
- Der Python-Ausweichserver bleibt ohne Modellanbindung und ist damit immer Enterprise.
- Kopf und Fußzeile zeigen die Betriebsart dauerhaft; liegt das Modell außerhalb des Rechners, steht der Zielrechner in der Fußzeile, am Assistenten und beim Serverstart.

## Aus dem Ausgangsprojekt übernommen

| Quelle | Übernommen als | Nicht übernommen |
|---|---|---|
| Modellierungsleitfaden, `BPMN_Documentation.instructions.md`, Review-Kriterien MP1–MP41 | `src/regeln.ts`: Regeln, die für Standard-BPMN gelten und sich ohne Sprachmodell prüfen lassen; dreistufiges Urteil nach dem Muster des Review-Ergebnisses | Regeln zu ADONIS-Darstellung, Modellnummern, Geschäftszeichen, Objektgrößen und Kantenführung |
| `templates/Steckbrief_Template.md` | `src/steckbrief.ts`: Abschnitte A bis I und O, berechnet aus dem Modell, „nn“ für Unbekanntes | Quellenverzeichnis, RACI, Regeln und Vorgaben, Ausführbarkeit: stehen nicht im Prozess-JSON |
| Agent „Moritz“ (Interviewführung) | bereits im Skill `prozess-aufnehmen`: eine Frage je Nachricht, Rückspiegelung, chronologische Leitfragen | Beschränkung auf einen Pool |
| KO/KOI-Agenten (Kunde, Organisation, IT) | Pools und Lanes im Format; keine Pflicht für bestimmte Pools | Pflicht-Pools „Kunde“ und „Organisation“: gilt für das ADONIS-Vorgehen, nicht für beliebige Prozesse |

## Analyse

Die Arbeit ist geteilt: Das Sprachmodell bewertet und führt das Gespräch, die App rechnet und zeigt.

- **App, ohne Sprachmodell:** Kennzahlen aus dem Modell für Ist und Soll, Prüfung des Analyse-JSON gegen den geladenen Prozess, Marken im Diagramm, Vergleich Ist/Soll über die Schritt-ids, Report.
- **Sprachmodell (Agent im Enterprise-Setup, später Assistent im Home-Setup):** Bewertung je Dimension (Zeit und Effizienz, Qualität, Kosten, Risiko und Compliance, Digitalisierung, Kundensicht), Befunde mit betroffenen Schritten und Grundlage, die Meldung „Analyse abgeschlossen“, danach Ursachen und Lösungen im Gespräch mit dem Nutzer, Soll-Prozess.
- **Keine erfundenen Messwerte:** Zeiten, Mengen und Kosten stammen vom Nutzer oder stehen als offene Frage in der Analyse. Jeder Befund trägt seine Grundlage (Modell, Nutzer, Annahme).
- **Report nur als HTML**, nicht zusätzlich als Markdown: Die Markdown-Fassung ist die Datei des Agenten selbst.

## Enterprise-Agent

Ordner `enterprise-agent/`, Anleitung dort. Formatvorgaben und Prüfskript kommen beim Paketbau aus der App (`prompts/`, `src/prozess.ts`, `src/analyse.ts`); es gibt keine zweite Fassung. Der Agent prüft sein Ergebnis damit selbst, bevor er es übergibt.

## Getrennte Prüfung (Sicherheit und Funktion)

Eine eigene Prüfsitzung ohne Schreibrechte hat den Stand `5167e3f` gelesen, gestartet und angegriffen. Ergebnis: 8 Sicherheits- und 12 Funktionsbefunde; die gescheiterten Angriffe (Host-Kopf, fremde Herkunft, Pfade, XSS über Modellantwort und Prozessinhalte, Enterprise ohne Außenverbindung) stehen im PR.

| Befund | Stand |
|---|---|
| S1 Fehlertext des Sprachmodells (kann den Schlüssel wiederholen) ging an den Browser | behoben: nur Status an den Browser, Text geschwärzt auf die Konsole |
| S2 Meldung des JSON-Parsers zur Konfigurationsdatei ging an den Browser | behoben: nur noch die Zeichenposition |
| S3 E-Mail-Muster mit quadratischer Laufzeit | behoben: begrenztes Muster, Text je Schritt auf 20.000 Zeichen gekürzt |
| S4 `/api/modelle` ohne Herkunftsprüfung | behoben: Prüfung für alle Aufrufe außer `/api/status` |
| S5 Steckbrief übernahm Markdown und HTML aus dem Prozess | behoben: maskiert (`<`, `>`, `&`, eckige Klammern, führende Listen- und Überschriftenzeichen) |
| S6 Eingabe `null` beendete den MCP-Server | behoben |
| S7 `127.evil.com` galt als lokal | behoben |
| S8 Kennzahlen rekursiv, Stapelüberlauf bei 8.000 Schritten | behoben |
| F1 Antwort erschien erst am Ende, F2 abgeschnittenes Ergebnis galt als Gespräch, F3 leere Antwort ging erneut an das Modell, F10 Fehlerereignis im Strom wurde verschluckt | behoben |
| F4 Ergebnis des Assistenten ersetzte den Prozess ohne Rückweg | behoben: „Rückgängig“ stellt den vorigen Prozess wieder her (nicht die Analyse dazu) |
| F5 Qualitätsurteil hing am schließbaren Hinweiskasten und fehlte für den Soll-Prozess | behoben |
| F6 Fehlalarme der Modellierungsregeln | behoben: Telefonnummer nur mit Landesvorwahl oder Ankündigungswort; Personenbezug und Namensdoppel sind Empfehlungen; Doppel nur je Rolle und nur für Aufgaben; offene parallele Teilung ist Empfehlung, wartende Zusammenführung verlangt Nachbesserung; mehr bekannte Abkürzungen |
| F7 Unterlagen über der Größengrenze des Servers | behoben: Prüfung vor dem Senden, die Nachricht geht nicht erneut mit. Nur im Code, nicht im Browser geprüft |
| F8 Fehlgeschlagenes Laden verwirft den Arbeitsstand | offen, siehe „Offene Punkte“ |
| F9 Analyse ging in interner Form an n8n | behoben: wie geliefert im Format `analyse-json/1` |
| F11 Verbindung nach einer zu großen Anfrage | behoben |
| F12 Kante lief durch eine Aufgabe derselben Zeile | behoben für diesen Fall; andere Überschneidungen bleiben möglich |
| V2 kein Zeitlimit zum Sprachmodell | offen: lange Antworten lokaler Modelle sollen nicht abbrechen; der Nutzer kann stoppen |
| V3 `LIZENZEN.md` nennt nur die direkten Bibliotheken | offen |

Vorschläge der Prüfsitzung, noch nicht gebaut: Gerüst mit vier Feldern für die erste Beschreibung (Auslöser, Beteiligte, Schritte, Ergebnis), im Enterprise-Setup als „Text für Copilot kopieren“; Befund in der Prüfliste öffnet das passende Feld im Formular; Namen direkt in der Schrittliste ändern; Änderungen des Assistenten im Diagramm markieren; Arbeitsstand lokal sichern (widerspricht der Entscheidung, keine Prozessdaten im Browser zu halten).

## Codex-Review

Codex hat den Stand `ebb732e` über den PR geprüft (Cloud-Review, nicht das lokale Profil `dp_lesen`) und fünf Befunde gemeldet. Alle sind am Code bestätigt und behoben, jeweils mit Test:

| Befund | Behebung |
|---|---|
| Hoch: Fehlerereignis im Antwortstrom (Status 200) trug den Anbietertext samt Schlüssel in den Browser | Der Server liest den Strom zeilenweise und ersetzt Fehlerereignisse durch eine Kennung aus festem Zeichenvorrat; der Text steht geschwärzt auf der Konsole |
| Gleiche XML-Kennung für Ereignisdefinition und einen Schritt `x_nachricht` (ebenso `x_di`) | Abgeleitete Kennungen tragen einen Punkt, der in Schritt-IDs nicht erlaubt ist |
| Nachricht zwischen zwei zugeklappten Beteiligten ließ den Generator abstürzen | wird gezeichnet |
| Inklusive, ereignisbasierte und komplexe Gateways wurden beim Zurücklesen stillschweigend zu Entweder-oder | eigener Hinweis mit Anzahl, Qualitätsurteil „Nachbesserung empfohlen“; das Modell bleibt bearbeitbar |
| Analyse blieb nach einer Prozessänderung gültig | Analyse gilt als veraltet, Report und Versand an n8n sind gesperrt; „Rückgängig“ auf den analysierten Stand hebt das auf |

Die übrigen Punkte des Prüfauftrags (Bericht über gescheiterte Angriffe, Lücken in den Tests, Verbesserungsvorschläge) hat das Cloud-Review nicht geliefert; dafür bleibt der lokale Lauf nach `docs/CODEX-PRUEFAUFTRAG.md`.

## Installation und Erkennung des Rechners (0.7.0)

- Ein Paket für alle Rechner. `installieren.bat` / `installieren.command` kopiert es in den Benutzerordner und legt einen Starter auf den Desktop; ohne Administratorrechte.
- Vorgabe ist überall Enterprise. Home gilt nur, wenn die Konfiguration `"modus": "home"` trägt **und** für genau diesen Rechner ausgestellt ist (`"rechner"`, verglichen ohne Domänenteil und Groß-/Kleinschreibung). `home-einrichten` legt sie unter `~/.pavo/` an und trägt den Rechnernamen ein.
- Eine auf einen anderen Rechner kopierte Konfiguration schaltet dort nichts frei; die App nennt den Grund unter „Sprachmodell“.
- Geprüft: Tests, Beißprobe (Prüfung ausgeschaltet: drei Tests rot) und ein Durchlauf am Zip unter Linux (installieren, Enterprise, home-einrichten, Home, fremder Rechnername, erneute Installation). Nicht geprüft: die `.bat`-Dateien unter Windows und der Doppelklick unter macOS (Gatekeeper).
- Grenze: Der Rechnername ist eine Sicherung gegen versehentliches Kopieren, kein Schutz gegen jemanden, der die Datei absichtlich anpasst.

## Enterprise mit Assistent (0.9.0)

- **Kopierweg:** immer verfügbar, auch ohne Node.js. `copilotAuftrag` baut den Auftrag (Weg A bis D des Agenten, Anliegen, Prozess als `prozess-json/1`); der Agent braucht dafür keinen neuen Arbeitsweg, „Weg D: Ergebnis ändern“ gab es schon. Die Antwort läuft durch dieselbe Prüfung wie im Home-Setup und ist rückgängig zu machen.
- **Flow:** Der Server ruft den Flow auf (`anweisung`, `gespraech`, `frage`, `nachrichten`) und reicht die Antwort im gewohnten Stromformat an den Browser, der dadurch unverändert bleibt. Ein Cloud-Flow kann PAVO auf `127.0.0.1` nicht erreichen; das ist auch nicht nötig, weil die Antwort auf derselben Verbindung zurückkommt.
- **Geänderte Zusage:** „Enterprise sendet nichts“ gilt weiter für die Vorgabe. Mit `"modus": "flow"` gehen Inhalte an den Flow im eigenen Mandanten; Kopf, Fußzeile und Assistent zeigen das an.
- **Geänderter Sollstand der Oberfläche:** Ohne Sprachmodell zeigte der Assistent bisher nur eine Erklärung. Auf Daniels Auftrag („Weg 1 + Weg 3 umsetzen“) steht dort jetzt der Kopierweg. Die bestehenden Prüfungen dazu (kein Chatfeld ohne Modell, Hinweis auf den Agenten, Marke am Menüpunkt) gelten unverändert und sind grün; die Marke heißt jetzt „Copilot“ statt „Home“.
- **Microsoft-Angaben** (Auslöser, „Jeder“ als Voraussetzung, 120 Sekunden, Aktion „Prompt ausführen“) stammen aus Microsoft Learn, Stand Dezember 2026. Nicht geprüft: ein echter Flow, Lizenz, DLP, Eingabegrenze und Antwortzeit des AI-Builder-Modells, Firmen-Proxy, der Ausdruck für die Antwort-Aktion.
- **Offen:** Der Flow muss auf „Jeder“ stehen, weil PAVO kein Entra-ID-Token mitschickt. Eine Anmeldung mit Token wäre der sicherere Weg und ist nicht gebaut.

## Zweite getrennte Prüfung (0.9.2)

Eine eigene Prüfsitzung hat die Änderungen seit 0.7.0 gelesen und angegriffen (Stand `a509097`): zehn Befunde, keiner hoch.

| Nr. | Befund | Stand |
|---|---|---|
| 1 | Aufruf des Flows folgte Weiterleitungen | behoben: alle Aufrufe nach außen mit `redirect: 'manual'`, Test |
| 2 | Präparierte `.docx` fror den Tab ein (quadratische Laufzeit) | behoben: ein linearer Durchlauf, Test |
| 3 | Installation löschte das eigene Paket, wenn es im Zielordner lag, und die Konfiguration im Programmordner | behoben in `.command` und `.bat`; Test nur für `.command` |
| 4 | Alte Konfiguration im Programmordner blockierte die Einrichtung | behoben: Benutzerordner hat Vorrang, alte Datei wird übernommen, Test |
| 5 | Antwort des Flows ungeschwärzt | behoben: Schlüsselwerte der Adresse werden auch in der Antwort ersetzt, Test |
| 6 | Senden, während eine Unterlage noch gelesen wird | behoben (Sperre); kein automatischer Test |
| 7 | Fehlerkasten blieb nach späteren erfolgreichen Aktionen stehen | behoben, Abnahme |
| 8a | Urteil des Kopierwegs galt für ein inzwischen gewechseltes Modell | behoben, Abnahme |
| 8b | Arbeitsweg bestimmte nicht, was angenommen wird | behoben, Abnahme mit Gegenprobe |
| 8c | Ein nur angezeigtes BPMN wird über den Kopierweg ohne Rückgängig ersetzt | offen, nicht behoben |
| 8d | Ergebnis des Ladens wurde nicht ausgewertet | behoben |
| 9 | `PAVO_FLOW_ZEIT` ungeprüft, `AbortSignal.any` brauchte Node 20.3 | behoben, Test |
| 10 | Verschachtelte Tabellen, `document2.xml` | behoben, Test; ausgeblendeter Word-Text (`w:vanish`) wird weiterhin mitgelesen |

Gegenproben mit dem Code vor der Behebung: Server und Einrichtung 4 Tests rot, Installation 2, Word 4, Abnahme im Browser rot bei 8b. Für 7 und 8a gibt es Prüfungen, aber keine eigene Gegenprobe, weil der Lauf bei 8b abbricht.

Konfiguration: Die Reihenfolge ist `PAVO_CONFIG`, dann `~/.pavo/pavo.config.json`, dann der Programmordner.

## Zweites Codex-Review (0.9.3)

Codex hat über den PR den gemergten Stand `3e6afac` geprüft: drei Befunde mittlerer Schwere, alle am Code bestätigt und behoben.

| Befund | Behebung |
|---|---|
| Einrichten ließ eine vom Installer übernommene Konfiguration ohne Rechnerbindung unverändert; PAVO blieb in Enterprise | `einrichten.mjs` ergänzt die fehlende Bindung unter Erhalt der Einstellungen. Eine Bindung an einen anderen Rechner bleibt unangetastet. Test |
| Schritttyp `constructor` oder `__proto__` galt als gültig, die BPMN-Erzeugung brach danach ab | Typtabelle nur noch über eigene Einträge (`Object.hasOwn`), gilt damit auch für Agentenprüfer und `/api/pruefen`. Test |
| Auftrag im Kopierweg zeigte nach Änderungen von Hand und nach „Rückgängig“ den alten Prozess | Der Assistent wird nach jeder übernommenen Änderung neu gezeichnet. Abnahme |

Die drei Tests waren vor der Behebung rot. Die Prüfung nach „Rückgängig“ war schon vorher grün und belegt allein nichts.

## Umbenennung in PAVO (0.10.0)

Die App heißt PAVO (**P**rozess **A**ufnehmen, **V**isualisieren, **O**ptimieren), bis 0.9.4 „BPMN-Werkbank“. Daniels Entscheidung, gewählt aus mehreren Vorschlägen; eine Websuche fand keine Software dieses Namens im Prozessumfeld. Eine Prüfung in den Markenregistern (DPMA, EUIPO) ist nicht erfolgt.

| Bereich | alt | neu |
|---|---|---|
| Anzeige | BPMN-Werkbank | PAVO, Untertitel „Prozess aufnehmen, visualisieren, optimieren“ |
| Konfiguration | `~/.bpmn-werkbank/werkbank.config.json` | `~/.pavo/pavo.config.json` |
| Installationsordner, Starter | `BPMN-Werkbank` | `PAVO` |
| Umgebungsvariablen | `WERKBANK_*` | `PAVO_*`, die alten gelten weiter |
| Paket, MCP-Server, Absender an Flow und n8n | `bpmn-werkbank` | `pavo` |
| Einstellungen im Browser | `bpmn-werkbank:einstellungen` | `pavo:einstellungen`, alte werden übernommen |

Übernahme alter Installationen: Der Server liest alte Konfigurationsorte weiter (Benutzerordner und Programmordner). `einrichten.mjs` zieht sie in den neuen Ordner um (alte Datei als `.alt`). Die Installation übernimmt die Konfiguration, entfernt den alten Programmordner und den alten Starter, außer das Paket liegt selbst im alten Ordner. Vier Tests decken das ab; die Fälle der Installation sind nur für `installieren.command` getestet, `installieren.bat` ist unter Windows nicht erprobt.

Geändert für Flow und n8n: Das Feld `quelle` lautet jetzt `pavo`. Wer im Flow darauf prüft, muss das anpassen.

Nebenbei behoben: `check.sh` baut jetzt vor den Tests, weil Tests und Installationsprobe den gebauten Stand brauchen; ein frischer Klon scheiterte sonst an Stufe 4. Die Paketprobe startet den Server mit leerem Benutzerordner, damit eine Konfiguration auf dem Baurechner das Ergebnis nicht färbt.

## Offene Punkte

- Das Format ist mit zwei Claude-Modellen durchgespielt, nicht mit Copilot im Enterprise-Setup und nicht mit einem lokalen Modell. Beides steht aus.
- Layout: Linien können durch fremde Elemente laufen (siehe README, Grenzen des Layouts).
- Laden einer fehlerhaften Datei über ein geladenes Modell (Befund F8): entschieden und in 0.9.1 umgesetzt. Das geladene Modell bleibt samt ungespeicherter Änderungen und Analyse stehen, die Fehlerliste steht über dem Diagramm; nach einem gescheiterten BPMN-Import wird das bisherige Diagramm neu gezeichnet. Ohne geladenes Modell gilt das bisherige Verhalten. Der Prüfmaßstab wurde dafür in einem eigenen Commit geändert; die alten Prüfungen laufen unverändert für den Fall ohne Modell.
- Der Assistent (Home) ist nur gegen ein Stellvertreter-Modell mit festen Antworten geprüft. Ob ein lokales Modell die langen Anweisungen (rund 30.000 Zeichen) einhält und gültiges JSON liefert, ist nicht belegt.
- Unterlagen für den Assistenten: Textdateien, Word (`.docx`) und PDF. Die Umwandlung in Text geschieht im Browser (`src/unterlage.ts`; Word ohne Bibliothek, PDF mit `pdfjs-dist`, das erst beim ersten PDF geladen wird). Grenzen: nur der Text, also keine Bilder, Kommentare, Kopf- und Fußzeilen; ein gescanntes PDF ohne Textebene wird mit Begründung abgelehnt (keine Texterkennung); altes `.doc` nicht; je Unterlage höchstens 200.000 Zeichen. Geprüft mit je einer selbst erzeugten kleinen Word- und PDF-Datei, nicht mit echten Dokumenten aus Word oder einem PDF-Export.
- Die Modellierungsregeln sind Heuristiken; die Namensregeln sind auf deutsche Benennung ausgelegt.
- Codex hat über den PR geprüft (Abschnitt „Codex-Review“). Der ausführliche lokale Lauf nach `docs/CODEX-PRUEFAUFTRAG.md` (DP Home, Profil `dp_lesen`) steht aus. Ersatzweise hat eine getrennte Prüfsitzung den Stand gelesen und angegriffen; ihre Befunde stehen im Abschnitt „Getrennte Prüfung“.
- n8n ist gegen einen Stellvertreter-Webhook geprüft, nicht gegen eine n8n-Instanz. Der MCP-Server ist über das Protokoll geprüft, nicht in einem bestimmten Client.
- ARIS als Quelle: Das Zurücklesen ist mit den Modellen dieses Repos und mit erzeugten Dateien geprüft, nicht mit einem echten ARIS-Export.
- Der Agent ist nicht in einem Microsoft-365-Mandanten erprobt. Geprüft sind die dokumentierten Grenzen des Pakets und ein Durchlauf, in dem ein Claude-Modell den Agenten mit den Skills gespielt hat. Offen sind: Laden des Pakets, Verhalten des Copilot-Modells, Ausführen des Prüfskripts in der Skill-Sandbox, Bereitstellen der Datei zum Herunterladen.
- Die Version des App-Manifests (`manifestVersion` 1.22) ist nicht gegen einen Mandanten geprüft.
- Die durchgespielte Analyse entstand vor dem letzten Nachschärfen der Skills (Umgang mit unkommentierten Befunden, gebündelte Rückfragen).
- ARIS als Ziel: Die erzeugten Dateien bestehen das BPMN-2.0-Schema der OMG. Ein Import in ARIS selbst ist nicht erprobt; ARIS-Version und Importfilter können das Ergebnis beeinflussen.
- `start.bat` ist nicht auf Windows erprobt.
