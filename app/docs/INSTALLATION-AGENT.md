# Installation durch einen Agenten (Computer Use)

Diese Datei richtet sich an einen Agenten, der die BPMN-Werkbank auf dem Rechner des Nutzers installiert. Sie ist so geschrieben, dass jeder Schritt ein Befehl mit einem prüfbaren Ergebnis ist. Für Menschen gibt es [INSTALLATION.md](INSTALLATION.md). Ein fertiger Auftrag zum Einfügen in Codex steht in [CODEX-INSTALLATION.md](CODEX-INSTALLATION.md).

## Auftrag

Installiere die BPMN-Werkbank aus dem Repo `https://github.com/dpinart1/adonis-ai-forge-DP` in den Benutzerordner und weise nach, dass sie startet. Arbeite im Terminal; die Oberfläche brauchst du nur für die Sichtprüfung am Ende.

## Grenzen (verbindlich)

- Keine Administratorrechte verwenden, kein `sudo`. Die Installation braucht sie nicht.
- Node.js nicht selbst installieren oder aktualisieren. Fehlt es oder ist es älter als Version 20: anhalten und dem Nutzer melden.
- Keine Schlüssel, Kennwörter oder Flow-Adressen eintragen, erfragen, anzeigen oder in den Chat schreiben. Diese Werte trägt der Nutzer selbst in die Konfigurationsdatei ein.
- Die Zeile `rechner` in der Konfiguration nicht ändern. Eine vorhandene Konfiguration nicht löschen und nicht überschreiben.
- Nur die unten genannten Befehle ausführen. Scheitert einer, nicht umgehen: Ausgabe sichern, anhalten, melden.
- Die Betriebsart `home` nur einrichten, wenn der Nutzer gesagt hat, dass dies der Rechner „DP Home“ ist.

## Schritte

Windows: Befehle in PowerShell ausführen. macOS und Linux: im Terminal.

| Nr. | Befehl | Erwartet | Bei Abweichung |
|---|---|---|---|
| 1 | `node --version` | `v20` oder höher | anhalten, melden |
| 2 | `git --version` | eine Versionsnummer | Repo stattdessen als ZIP von GitHub laden („Code → Download ZIP“) und entpacken |
| 3 | `git clone https://github.com/dpinart1/adonis-ai-forge-DP.git` | Ordner `adonis-ai-forge-DP` | existiert der Ordner schon: hineinwechseln und `git pull` |
| 4 | `cd adonis-ai-forge-DP/app` | – | – |
| 5 | Enterprise: `node scripts/einspielen.mjs`<br>DP Home: `node scripts/einspielen.mjs --home` | fünf Zeilen `OK 1/5` bis `OK 5/5`, letzte Zeile `ERGEBNIS {"ok":true,…}` | Zeile `FEHLER n/5 …` wörtlich melden, anhalten |
| 6 | Starter ausführen: die Zeile `Start: …` aus Schritt 5 nennt den Pfad (`start.command` oder `start.bat`) | Browser öffnet `http://127.0.0.1:4780`, oben steht die Betriebsart | Serverfenster lesen; ist Port 4780 belegt, mit `PORT=4781` starten |

Schritt 5 dauert beim ersten Mal einige Minuten (Bibliotheken laden, bauen). Er startet die Werkbank nur kurz auf dem Prüfport 4789 und beendet sie wieder. Ist dieser Port belegt: `WERKBANK_PRUEFPORT=4799` setzen und wiederholen.

## Ergebnis lesen

Die letzte Zeile von Schritt 5 ist maschinenlesbar:

```
ERGEBNIS {"ok":true,"version":"0.9.4","ort":"<Installationsordner>","modus":"enterprise","konfigFehler":[],"stufe":5}
```

- `ok`: `true` heißt installiert und Start geprüft.
- `modus`: `enterprise`, `home` oder `flow`. Steht dort `enterprise`, obwohl `--home` verlangt war, nennt `konfigFehler` den Grund.
- `stufe`: letzte erfolgreich abgeschlossene Stufe (1 Voraussetzungen, 2 Bau, 3 Installation, 4 Einrichtung, 5 Startprüfung).

## Sichtprüfung nach Schritt 6

1. Oben in der App steht „Enterprise“ oder „Home“.
2. Über „Import“ die Datei `adonis-ai-forge-DP/app/tests/faelle/wohngeld_beantragen.md` öffnen.
3. Erwartet: ein Diagramm mit dem Namen „Wohngeld beantragen“, keine Fehlerliste.

## Nach `--home`: Übergabe an den Nutzer

Das Skript legt `~/.bpmn-werkbank/werkbank.config.json` (Windows: `%USERPROFILE%\.bpmn-werkbank\`) mit der Vorgabe für ein lokales Modell über Ollama an (`http://127.0.0.1:11434/v1`). Melde dem Nutzer:

- den Pfad der Datei,
- dass er dort im Abschnitt `modell` Adresse, Modellname und bei OpenRouter den Schlüssel selbst einträgt,
- dass danach ein Neustart der Werkbank nötig ist.

Trage diese Werte nicht selbst ein.

## Abschlussmeldung an den Nutzer

Nenne: Version, Installationsordner, Betriebsart, Ergebnis der Sichtprüfung, Pfad der Konfiguration (falls angelegt) und jeden Schritt, der nicht wie erwartet lief, mit der wörtlichen Ausgabe.

## Stand der Erprobung

Das Skript `einspielen.mjs` ist unter Linux erprobt (Enterprise und `--home`, auch aus einem frischen Klon). Unter macOS läuft derselbe Weg über `installieren.command`. Unter Windows ruft es `installieren.bat` auf; dieser Weg ist nicht erprobt.
