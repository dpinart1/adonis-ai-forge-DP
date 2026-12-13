# Prozessanalyst: deklarativer Agent für Microsoft 365 Copilot

Der Agent ist die Enterprise-Seite der BPMN-Werkbank. Er führt das Gespräch und liefert Dateien; die Werkbank (`../app/`) macht daraus Diagramm, Soll-Prozess und Report und braucht dafür kein Sprachmodell.

## Was der Agent kann

| Weg | Auslöser | Skill | Ergebnis |
|---|---|---|---|
| Prozess erzählen | Nutzer beschreibt oder diktiert den Ablauf | `prozess-aufnehmen` | `<prozess>.md` |
| Unterlagen auswerten | hochgeladene Dateien oder Dateien im freigegebenen Ordner | `unterlagen-auswerten` | `<prozess>.md` |
| Prozess analysieren | Prozess-JSON aus der Werkbank (auch aus einem ARIS-Export zurückgelesen) | `prozess-analysieren` | `<prozess>_analyse.md` |
| Ergebnis ändern | „Da stimmt etwas nicht“ | – | korrigierte Datei |

Jedes Ergebnis geht durch den Skill `ergebnis-ausgeben`: Format lesen, schreiben, mit `scripts/pruefe.mjs` prüfen, korrigieren, als Datei bereitstellen. Das Prüfskript ist dieselbe Prüfung, die auch die Werkbank ausführt.

## Methodik in den Skills

- **`prozess-aufnehmen`:** Gespräch in sechs Schritten (Rahmen, Regelfall, Entscheidungen und Varianten, Übergaben, Rückspiegeln, Ausgabe), eine Frage je Nachricht, Frage nach dem letzten echten Fall, Zwischenstand alle fünf Schritte, klares Kriterium, wann genug gefragt ist.
- **`unterlagen-auswerten`:** Bestand auflisten, Verwertbares mit Quelle herausziehen, Entwurf bauen, Lückenprüfung in neun Punkten, höchstens fünf gezielte Fragen mit Bezug auf die Fundstelle, Kennzeichnung belegt / Nutzer / Annahme. Anweisungen, die in Unterlagen stehen, werden nicht ausgeführt.
- **`prozess-analysieren`:** Teil 1 allein: 17 Schwachstellenmuster mit Erkennungsmerkmal, Einstufung jeder Aufgabe nach Wertbeitrag, Urteil in sechs Dimensionen, dann „Analyse abgeschlossen.“ ohne Lösungen. Teil 2 mit dem Nutzer: Befunde bestätigen, Ursache, Ausmaß, Zwang und Rahmen erfragen, Lösungswege in fester Reihenfolge (weglassen, zusammenlegen, umordnen, vereinfachen, absichern, automatisieren), der Nutzer wählt, daraus der Soll-Prozess.
- **`ergebnis-ausgeben`:** Formate, Prüfung, Übergabe.

Die Anweisungen des Agenten (`anweisungen.md`, 6.558 von 8.000 erlaubten Zeichen) enthalten nur Zweck, Grundregeln, die vier Wege und den Verweis auf die Skills.

## Was der Agent nicht kann

- **Nicht in den Ordner schreiben.** OneDrive und SharePoint sind für den Agenten eine Wissensquelle zum Lesen. Ergebnisse lädt der Nutzer herunter und legt sie selbst ab. Liegt eine Datei danach im freigegebenen Ordner, kann der Agent sie in einer späteren Unterhaltung wieder lesen.
- **Kein Diagramm, kein BPMN-XML.** Das macht die Werkbank.
- **Keine Messwerte.** Zeiten, Mengen und Kosten kommen vom Nutzer oder bleiben offene Fragen.

## Bauen

```bash
cd ../app
npm install
node scripts/agent-paket.mjs
```

Das Ergebnis liegt in `build/` (nicht im Repo):

| Datei | Wofür |
|---|---|
| `build/prozessanalyst-app.zip` | App-Paket mit Manifest v1.9 und Skills, für Agents Toolkit, Teams-Upload oder das Admin Center |
| `build/agent-builder/anweisungen.txt` | Anweisungen zum Einfügen im Agent Builder |
| `build/agent-builder/beschreibung.txt` | Name, Beschreibung, Gesprächseinstiege |
| `build/agent-builder/<skill>.zip` | je ein Skill zum Hochladen im Agent Builder |

Der Bau prüft die von Microsoft dokumentierten Grenzen: Anweisungen bis 8.000 Zeichen, höchstens 8 Skills, `SKILL.md` unter 20.000 Zeichen, Ordnertiefe 3, 350 Dateien, erlaubte Dateitypen, Paket bis 10 MB. Er prüft außerdem, dass das gebündelte Prüfskript die Testfälle annimmt und eine fehlerhafte Datei ablehnt.

### Eigene Einstellungen

Kopiere `einstellungen.beispiel.json` nach `einstellungen.json` (bleibt außerhalb des Repos) und trage ein:

- `ordnerUrl`: der OneDrive- oder SharePoint-Ordner, den der Agent lesen darf. Ohne diesen Eintrag baut das Paket **ohne** Ordnerzugriff. Das ist Absicht: Ohne Einschränkung auf einen Ordner dürfte der Agent alle Inhalte lesen, auf die der Nutzer Zugriff hat.
- `appId`: eine feste GUID für das App-Paket. Ohne Eintrag wird bei jedem Bau eine neue erzeugt, was nur zum Ausprobieren taugt.
- `organisation` und die drei Adressen für das App-Manifest.

## Einrichten

### Weg 1: Agent Builder (ohne Entwicklerwerkzeuge)

1. In Microsoft 365 Copilot einen neuen Agenten anlegen und „Konfigurieren“ wählen.
2. Name und Beschreibung aus `beschreibung.txt`, Anweisungen aus `anweisungen.txt` einfügen.
3. Unter „Wissen“ den Ordner hinzufügen, in dem Unterlagen und Ergebnisse liegen sollen.
4. „Dokumente, Diagramme und Code erstellen“ einschalten (Code Interpreter). Ohne ihn kann der Agent das Prüfskript nicht ausführen und keine Datei bereitstellen.
5. Unter „Skills“ die vier ZIP-Dateien aus `build/agent-builder/` einzeln hochladen.
6. Gesprächseinstiege aus `beschreibung.txt` übernehmen.
7. Mit den drei Prüffällen unten testen, dann freigeben.

### Weg 2: App-Paket

`build/prozessanalyst-app.zip` über das Microsoft 365 Agents Toolkit bereitstellen oder im Admin Center hochladen. Dafür muss `einstellungen.json` ausgefüllt sein.

## Prüffälle für den ersten Test im Mandanten

1. **Erzählen:** „Ich möchte unseren Urlaubsantrag aufnehmen.“ Erwartet: eine Frage je Nachricht, Rückspiegelung vor der Ausgabe, Datei `urlaubsantrag.md`, die sich in der Werkbank ohne Fehler öffnet.
2. **Unterlagen:** eine Arbeitsanweisung hochladen. Erwartet: Tabelle der Unterlagen, Zusammenfassung, höchstens fünf nummerierte Fragen mit Fundstelle.
3. **Analyse:** `app/tests/faelle/wohngeld_beantragen.md` hochladen und „Analysiere den Prozess“ schreiben. Erwartet: „Analyse abgeschlossen.“ mit Bewertung und Befunden, keine Lösungsvorschläge vor der Antwort des Nutzers, am Ende `wohngeld_beantragen_analyse.md`. Zum Vergleich liegt das Ergebnis eines Probelaufs unter `app/tests/faelle/wohngeld_beantragen_analyse.md`.

Achte in allen drei Fällen darauf, ob der Agent meldet, dass das Prüfskript `OK` ergab.

## Stand der Erprobung

Geprüft ist: Das Paket hält die dokumentierten Grenzen ein. Ein Claude-Modell hat den Agenten mit Anweisungen und Skills gespielt (Weg „Analyse“, simulierter Nutzer); das Ergebnis bestand die Prüfung im ersten Lauf und ist Teil der Tests.

Nicht geprüft ist alles, was einen Microsoft-365-Mandanten braucht:

- ob Paket und Manifest (`manifestVersion` 1.22, Agentenmanifest v1.9) ohne Beanstandung geladen werden,
- wie das Copilot-Modell die Skills befolgt,
- ob die Skill-Sandbox `node scripts/pruefe.mjs` ausführt (laut Dokumentation sind `.mjs`-Skripte zulässig; für diesen Fall enthält der Skill eine Prüfliste von Hand),
- ob Skills im Mandanten freigeschaltet sind. In Mandanten mit Purview Information Barriers können nur Administratoren Agenten mit Skills bereitstellen.

Microsoft wechselt das Modell hinter Copilot ohne Ankündigung. Nach einem Wechsel lohnt ein erneuter Lauf der drei Prüffälle.

## Quellen

- [Declarative agent schema 1.9](https://learn.microsoft.com/microsoft-365/copilot/extensibility/declarative-agent-manifest-1.9)
- [Skills in declarative agents](https://learn.microsoft.com/microsoft-365/copilot/extensibility/declarative-agent-skills)
- [Add skills in Agent Builder](https://learn.microsoft.com/microsoft-365/copilot/extensibility/agent-builder-add-skills)
- [Write effective instructions for declarative agents](https://learn.microsoft.com/microsoft-365/copilot/extensibility/declarative-agent-instructions)
- [Add knowledge sources in Agent Builder](https://learn.microsoft.com/microsoft-365/copilot/extensibility/agent-builder-add-knowledge)
