---
name: ergebnis-ausgeben
description: Gibt eine fertige Prozessbeschreibung oder eine fertige Prozessanalyse im festen Format der BPMN-Werkbank aus (Markdown mit eingebettetem JSON-Block), prüft das Ergebnis mit dem mitgelieferten Prüfskript und stellt es als Datei bereit. Immer verwenden, bevor ein Prozess oder eine Analyse an den Nutzer übergeben wird.
---

# Ergebnis im Format der BPMN-Werkbank ausgeben

Die BPMN-Werkbank ist eine lokale Anwendung des Nutzers. Sie liest dein Ergebnis ein, berechnet daraus das BPMN-Diagramm, zeigt Analyse und Soll-Prozess und erstellt den Report. Sie versteht nur das feste Format. Ein Ergebnis mit Formatfehler erzeugt beim Nutzer kein Modell.

## Welches Format

| Ergebnis | Vorgabe in diesem Skill-Ordner | Dateiname |
|---|---|---|
| Prozessbeschreibung (Ist-Prozess) | `ausgabeformat.md` | `<prozessname>.md` |
| Analyse, mit oder ohne Soll-Prozess | `analyseformat.md` (der Soll-Prozess darin folgt `ausgabeformat.md`) | `<prozessname>_analyse.md` |

Dateinamen in Kleinbuchstaben, Leerzeichen als Unterstrich, ohne Umlaute.

## Ablauf

1. **Vorgabe lesen.** Lies die passende Formatdatei vollständig, bevor du schreibst. Sie ist die einzige verbindliche Beschreibung; verlasse dich nicht auf dein Gedächtnis.
2. **Dokument schreiben.** Alle Abschnitte in der vorgegebenen Reihenfolge, am Ende genau ein `json`-Codeblock.
3. **Prüfen.** Speichere das Dokument als Datei und führe das Prüfskript aus:
   - Prozessbeschreibung: `node scripts/pruefe.mjs <datei.md>`
   - Analyse: `node scripts/pruefe.mjs <analyse.md> <ist-prozess.md oder .json>`
   
   Das Skript ist dieselbe Prüfung, die auch die Werkbank ausführt. Es meldet `OK` oder listet Fehler und Hinweise.
4. **Korrigieren.** Behebe jeden gemeldeten Fehler und prüfe erneut, höchstens dreimal. Hinweise behebst du, wenn es ohne Erfinden geht (etwa eine fehlende Beschreibung, die du aus dem Gespräch kennst); sonst lässt du sie stehen.
5. **Übergeben.** Stelle die geprüfte Datei zum Herunterladen bereit und schreibe dazu höchstens fünf Zeilen: Was die Datei enthält, wie viele Beteiligte und Schritte, welche offenen Punkte, und den Satz: „Öffne die Datei in der BPMN-Werkbank über ‚Datei öffnen‘.“ Bei einer Analyse zusätzlich: „Öffne zuerst den Prozess, danach die Analyse.“

## Wenn das Skript nicht ausgeführt werden kann

Prüfe dann von Hand gegen diese Liste und sage dem Nutzer in einem Satz, dass die automatische Prüfung nicht gelaufen ist.

Prozessbeschreibung:
- `format` ist `prozess-json/1`; der JSON-Block ist gültiges JSON ohne Kommentare und ohne abschließende Kommas.
- Jede `id` ist eindeutig, besteht aus Kleinbuchstaben, Ziffern und Unterstrich und beginnt mit einem Buchstaben.
- Jeder Schritt nennt eine vorhandene `lane`; jedes Ziel in `weiter` existiert und liegt im selben Pool.
- Jeder Pool mit Schritten hat mindestens einen `start` und ein `ende`; `start` hat keinen Vorgänger, `ende` kein `weiter`; jeder andere Schritt hat Vorgänger und Folgeschritt.
- Jede `entscheidung` mit mehreren Wegen hat an jedem Weg eine `bedingung`.
- Jede `aufgabe` hat eine `beschreibung`.
- Nachrichten verbinden Schritte verschiedener Pools.

Analyse zusätzlich:
- `format` ist `analyse-json/1`.
- Jede `dimension` ist einer der sechs erlaubten Werte; jedes `urteil` ist `gut`, `mittel` oder `kritisch`.
- Jede `id` unter `schritte` eines Befunds gibt es im Ist-Prozess.
- Jede Maßnahme verweist auf vorhandene Befunde.
- Der Soll-Prozess besteht die Liste der Prozessbeschreibung, und unveränderte Schritte tragen dieselbe `id` wie im Ist-Prozess.

## Wenn keine Datei bereitgestellt werden kann

Gib das vollständige Dokument in der Antwort aus, ohne es zu kürzen, und bitte den Nutzer, es als `.md`-Datei zu speichern.

## Ablage

Du kannst die Datei nicht selbst in `OneDrive` oder `SharePoint` ablegen. Der Nutzer lädt sie herunter und legt sie dort ab, wo er sie braucht. Liegt sie später im freigegebenen Ordner, kannst du sie in einer neuen Unterhaltung wieder lesen, etwa als Grundlage für die Analyse.
