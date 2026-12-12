# Plan BPMN-Werkbank

Arbeitsweg nach DevCraft, bewusst verkürzt: ein Plan, eine Prüfung (`scripts/check.sh`), keine weiteren Begleitdokumente.

## Ziel

Eine schlanke lokale App mit vier Aufgaben: Prozesse schneller beschreiben, Beschreibungen in ein BPMN-2.0-Modell überführen, Modelle anpassen und bestehende Prozesse (etwa aus ARIS exportiert) analysieren und mit dem Nutzer verbessern.

- **Enterprise:** Die Beschreibung entsteht vorher mit Copilot und liegt als Datei vor. Die App arbeitet ohne Sprachmodell und ohne Verbindung nach außen.
- **DP Home:** Die App führt Analyse, Gespräch und Iteration selbst, mit lokalem Modell oder OpenRouter.
- **Gleicher Output:** Beide Wege liefern ein Prozess-JSON. Ein einziger Generator ohne Sprachmodell macht daraus die BPMN-Datei.

## Nicht-Ziele

Freier BPMN-Editor im Diagramm, ADONIS-Kompatibilität, Benutzerverwaltung, Datenbank, Cloud-Betrieb, Review-Agent.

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
| S6 Modus und Assistent (nur Home) | Modus Enterprise/Home über Startkonfiguration, im Kopf angezeigt; Modellanbindung über den Node-Server (Ollama, LM Studio, OpenRouter); Aufnahme, Analyse und Änderung per Chat in der App, mit denselben Skills und Formaten wie der Agent | gleiche Eingabe ergibt in beiden Setups dasselbe Format und dieselbe `.bpmn` | offen |
| S7 Auslieferung | fertiges Paket mit `dist/`, Kurzanleitung | Start auf einem Rechner ohne Node.js über Python | offen |

## Modus

- **Enterprise ist Vorgabe.** Der Server kennt dann keinen Weg zu einem Sprachmodell; der Assistent erscheint nicht im Menü. Kennzahlen, das Einlesen einer Analyse und der Report funktionieren auch hier, weil sie kein Sprachmodell brauchen.
- **Home** wird beim Start gewählt (Konfigurationsdatei neben dem Server, darin Endpunkt und Modell; der Schlüssel für OpenRouter liegt nur dort). Der Browser spricht weiterhin nur mit dem eigenen Server, der Server reicht an das Modell durch.
- Der Python-Ausweichserver bleibt ohne Modellanbindung und ist damit immer Enterprise.
- Der Kopf zeigt den Modus dauerhaft an; bei OpenRouter zusätzlich den Hinweis, dass Inhalte den Rechner verlassen.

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
- Kein Steckbrief-Export: Die Markdown-Ausgabe des Modells ist bereits die lesbare Beschreibung.
- ARIS als Quelle: Das Zurücklesen ist mit den Modellen dieses Repos und mit erzeugten Dateien geprüft, nicht mit einem echten ARIS-Export.
- Der Agent ist nicht in einem Microsoft-365-Mandanten erprobt. Geprüft sind die dokumentierten Grenzen des Pakets und ein Durchlauf, in dem ein Claude-Modell den Agenten mit den Skills gespielt hat. Offen sind: Laden des Pakets, Verhalten des Copilot-Modells, Ausführen des Prüfskripts in der Skill-Sandbox, Bereitstellen der Datei zum Herunterladen.
- Die Version des App-Manifests (`manifestVersion` 1.22) ist nicht gegen einen Mandanten geprüft.
- Die durchgespielte Analyse entstand vor dem letzten Nachschärfen der Skills (Umgang mit unkommentierten Befunden, gebündelte Rückfragen).
- ARIS als Ziel: Die erzeugten Dateien bestehen das BPMN-2.0-Schema der OMG. Ein Import in ARIS selbst ist nicht erprobt; ARIS-Version und Importfilter können das Ergebnis beeinflussen.
- `start.bat` ist nicht auf Windows erprobt.
