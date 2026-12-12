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
| S4 Modus und Assistent (nur Home) | Modus Enterprise/Home über Startkonfiguration, im Kopf angezeigt; Modellanbindung über den Node-Server (Ollama, LM Studio, OpenRouter), Interview, Änderung per Chat-Anweisung | gleiches Prozess-JSON ergibt in beiden Setups dieselbe `.bpmn` | offen |
| S5 Analyse (nur Home) | Bewertung nach Dimensionen, Rückfragen und Lösungen mit dem Nutzer, Soll-Prozess als zweites Diagramm, Report | siehe Abschnitt Analyse | offen |
| S6 Auslieferung | fertiges Paket mit `dist/`, Kurzanleitung | Start auf einem Rechner ohne Node.js über Python | offen |

## Modus

- **Enterprise ist Vorgabe.** Der Server kennt dann keinen Weg zu einem Sprachmodell; Assistent und Analyse erscheinen nicht im Menü.
- **Home** wird beim Start gewählt (Konfigurationsdatei neben dem Server, darin Endpunkt und Modell; der Schlüssel für OpenRouter liegt nur dort). Der Browser spricht weiterhin nur mit dem eigenen Server, der Server reicht an das Modell durch.
- Der Python-Ausweichserver bleibt ohne Modellanbindung und ist damit immer Enterprise.
- Der Kopf zeigt den Modus dauerhaft an; bei OpenRouter zusätzlich den Hinweis, dass Inhalte den Rechner verlassen.

## Analyse (S5)

1. **Kennzahlen aus dem Modell**, berechnet ohne Sprachmodell: Schritte, Übergaben zwischen Lanes und Pools, Entscheidungen, Schleifen, Systemwechsel, Anteil automatisierter Schritte.
2. **Bewertung durch das Modell** je Dimension (Zeit und Effizienz, Qualität, Kosten, Risiko und Compliance, Digitalisierung, Kundensicht): Befund, betroffene Schritte, Begründung, Schwere. Betroffene Schritte werden im Diagramm markiert.
3. **Meldung „Analyse abgeschlossen“** mit der Bewertung. Erst danach beginnt die Lösungsarbeit.
4. **Rückfragen an den Nutzer** zu jedem Befund, den er weiterverfolgen will: Ursachen, Rahmenbedingungen, Mengen und Zeiten. Zeit- und Kostenwerte stammen vom Nutzer oder werden als Schätzung gekennzeichnet; das Modell erfindet keine Messwerte.
5. **Soll-Prozess** als neues Prozess-JSON, durch denselben Generator. Anzeige Ist und Soll im Wechsel, geänderte Schritte markiert.
6. **Report** als Markdown und druckbares HTML: Bewertung, Kennzahlen Ist und Soll, vereinbarte Maßnahmen, offene Punkte, beide Diagramme.

## Offene Punkte

- Das Format ist mit zwei Claude-Modellen durchgespielt, nicht mit Copilot im Enterprise-Setup und nicht mit einem lokalen Modell. Beides steht aus.
- Layout: Linien können durch fremde Elemente laufen (siehe README, Grenzen des Layouts).
- Kein Steckbrief-Export: Die Markdown-Ausgabe des Modells ist bereits die lesbare Beschreibung.
- ARIS als Quelle: Das Zurücklesen ist mit den Modellen dieses Repos und mit erzeugten Dateien geprüft, nicht mit einem echten ARIS-Export.
- Analyse im Enterprise-Setup: Die App selbst nutzt dort kein Sprachmodell. Offen ist, ob die Analyse dort über einen Copilot-Agenten laufen soll, dessen Ergebnis die App einliest (wie bei der Beschreibung).
- ARIS als Ziel: Die erzeugten Dateien bestehen das BPMN-2.0-Schema der OMG. Ein Import in ARIS selbst ist nicht erprobt; ARIS-Version und Importfilter können das Ergebnis beeinflussen.
- `start.bat` ist nicht auf Windows erprobt.
