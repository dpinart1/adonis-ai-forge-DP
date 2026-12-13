# Plan BPMN-Werkbank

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
| S2 Import und Export | Prozess-JSON als Format, Agent `BPMN_Werkbank`, Import `.md`/`.json`/`.txt`, Prüfung mit Fehlern und Hinweisen, Generator mit Layout, Export `.bpmn` | zwei unveränderte Modell-Ergebnisse und das Formatbeispiel ergeben gültiges, überlappungsfreies BPMN; `check.sh` grün | erledigt |
| S3 Bestand und Bearbeiten | Bestehendes BPMN in das Prozess-JSON zurücklesen; Schritt, Pool, Lane und Prozess in der Seitenleiste ändern, Schritt einfügen und löschen, Rückgängig; Export des Prozess-JSON | alle Modelle aus `Create_BPMN/` werden übernommen; Erzeugen und Zurücklesen ergibt denselben Prozess; `check.sh` grün | erledigt |
| S4 Analyse einlesen | Format `analyse-json/1`, Kennzahlen aus dem Modell, Seite „Analyse“, Marken im Diagramm, Ist/Soll, Report als HTML | eine durchgespielte Analyse wird ohne Befund übernommen, ihr Soll-Prozess besteht das BPMN-Schema; `check.sh` grün | erledigt |
| S5 Enterprise-Agent | Deklarativer Agent „Prozessanalyst“ für Microsoft 365 Copilot mit vier Skills (aufnehmen, Unterlagen auswerten, analysieren, ausgeben) und Prüfskript; Paketbau mit Grenzprüfung | Paket hält die dokumentierten Grenzen ein; ein Durchlauf mit den Skills ergibt eine gültige Analyse | erledigt, im Mandanten nicht erprobt |
| S6 Modus und Assistent (Home) | Betriebsart über `werkbank.config.json`, im Kopf und in der Fußzeile angezeigt; Modellanbindung über den Node-Server (OpenAI-Format: Ollama, LM Studio, OpenRouter); Assistent mit den Anweisungen, Skills und Formaten des Agenten; Korrekturrunde bei Prüffehlern | Gegen ein Stellvertreter-Modell: Rückfrage, fehlerhaftes Ergebnis, Korrektur, gültiges Ergebnis im Modell; Analyse; Unterlage; Schlüssel nie im Browser | erledigt, mit keinem echten Modell erprobt |
| S7 Orientierung und Lesbarkeit | Seitenleiste in vier Gruppen mit Symbolen, Startseite, Titelzeile, Werkzeuge im Diagramm (Suche, Pfad, Karte, Zoom, Vollbild, Tasten), Tafel unter dem Diagramm, Import & Export mit Einfügen, SVG, PNG, Steckbrief; Modellierungsregeln mit Qualitätsurteil | `check.sh` grün gegen beide Server | erledigt |
| S8 Schnittstellen und Auslieferung | Lokale HTTP-Schnittstelle, MCP-Server, n8n (Home); Paket mit `dist/`, Servern, Kurzanleitung | Paket startet an einem fremden Ort ohne `node_modules` mit Node.js und mit Python; MCP antwortet | erledigt, `start.bat` nicht auf Windows erprobt |

## Modus

- **Enterprise ist Vorgabe.** Ohne `werkbank.config.json` mit `"modus": "home"` kennt der Server keinen Weg zu einem Sprachmodell oder Webhook; die Endpunkte dafür antworten mit 403. Der Assistent bleibt im Menü sichtbar und erklärt, wie es im jeweiligen Setup geht. Kennzahlen, Regelprüfung, das Einlesen einer Analyse, Report und die lokale Schnittstelle funktionieren auch hier.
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

## Offene Punkte

- Das Format ist mit zwei Claude-Modellen durchgespielt, nicht mit Copilot im Enterprise-Setup und nicht mit einem lokalen Modell. Beides steht aus.
- Layout: Linien können durch fremde Elemente laufen (siehe README, Grenzen des Layouts).
- Der Assistent (Home) ist nur gegen ein Stellvertreter-Modell mit festen Antworten geprüft. Ob ein lokales Modell die langen Anweisungen (rund 30.000 Zeichen) einhält und gültiges JSON liefert, ist nicht belegt.
- Unterlagen für den Assistenten nur als Text (`.md`, `.txt`, `.json`, `.csv`, `.bpmn`); PDF und Word nicht.
- Die Modellierungsregeln sind Heuristiken; die Namensregeln sind auf deutsche Benennung ausgelegt.
- Die Gegenprüfung durch Codex steht aus: Codex ist in der Bauumgebung nicht installiert und nicht angemeldet. Ersatzweise hat eine getrennte Prüfsitzung den Stand gelesen und angegriffen.
- n8n ist gegen einen Stellvertreter-Webhook geprüft, nicht gegen eine n8n-Instanz. Der MCP-Server ist über das Protokoll geprüft, nicht in einem bestimmten Client.
- ARIS als Quelle: Das Zurücklesen ist mit den Modellen dieses Repos und mit erzeugten Dateien geprüft, nicht mit einem echten ARIS-Export.
- Der Agent ist nicht in einem Microsoft-365-Mandanten erprobt. Geprüft sind die dokumentierten Grenzen des Pakets und ein Durchlauf, in dem ein Claude-Modell den Agenten mit den Skills gespielt hat. Offen sind: Laden des Pakets, Verhalten des Copilot-Modells, Ausführen des Prüfskripts in der Skill-Sandbox, Bereitstellen der Datei zum Herunterladen.
- Die Version des App-Manifests (`manifestVersion` 1.22) ist nicht gegen einen Mandanten geprüft.
- Die durchgespielte Analyse entstand vor dem letzten Nachschärfen der Skills (Umgang mit unkommentierten Befunden, gebündelte Rückfragen).
- ARIS als Ziel: Die erzeugten Dateien bestehen das BPMN-2.0-Schema der OMG. Ein Import in ARIS selbst ist nicht erprobt; ARIS-Version und Importfilter können das Ergebnis beeinflussen.
- `start.bat` ist nicht auf Windows erprobt.
