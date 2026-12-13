# Auftrag an Codex: BPMN-Werkbank installieren

Diesen Auftrag in Codex auf dem Zielrechner einfügen. Er verweist auf [INSTALLATION-AGENT.md](INSTALLATION-AGENT.md), die Codex nach dem Klonen liest.

## Voraussetzungen

- Codex läuft auf dem Rechner, auf dem die Werkbank installiert werden soll.
- Codex darf für diesen Lauf in den Benutzerordner schreiben und das Netz nutzen (GitHub, npm-Registry). Mit einem reinen Leseprofil wie `dp_lesen` geht die Installation nicht.
- Node.js 20 oder neuer und Git sind installiert.

## Auftrag für DP Home

```
Installiere die BPMN-Werkbank auf diesem Rechner. Dieser Rechner ist „DP Home“.

1. Klone https://github.com/dpinart1/adonis-ai-forge-DP.git in einen Arbeitsordner
   (existiert er schon: hineinwechseln und `git pull`).
2. Lies app/docs/INSTALLATION-AGENT.md vollständig und halte dich genau daran,
   einschließlich des Abschnitts „Grenzen“.
3. Führe im Ordner app aus: node scripts/einspielen.mjs --home
4. Starte danach die Werkbank über den Pfad aus der Zeile „Start: …“ und mache
   die Sichtprüfung aus der Anleitung.

Regeln:
- Keine Administratorrechte, kein sudo. Node.js nicht installieren oder aktualisieren;
  fehlt Node.js 20 oder neuer, halte an und melde es.
- Trage keinen API-Schlüssel und kein Modell in die Konfiguration ein. Das mache ich selbst.
- Scheitert ein Schritt, umgehe ihn nicht: halte an und gib mir die wörtliche Ausgabe.

Melde am Ende: die Zeile „ERGEBNIS {…}“ wörtlich, den Installationsordner, den Pfad
der Konfigurationsdatei und das Ergebnis der Sichtprüfung.
```

## Abweichung für einen Enterprise-Rechner

Im Auftrag zwei Stellen ändern:

- erste Zeile: „Dieser Rechner ist ein Enterprise-Rechner.“
- Schritt 3: `node scripts/einspielen.mjs` (ohne `--home`)

Die Werkbank läuft dann ohne Verbindung nach außen. Ist die npm-Registry auf dem Rechner gesperrt, scheitert Stufe 2; dann das Zip nach [INSTALLATION.md](INSTALLATION.md), Abschnitt 2, verwenden.

## Hinweise

- Die Schritte 1 bis 3 laufen im Terminal. Die Bedienung des Bildschirms braucht Codex nur für die Sichtprüfung im Browser. Kann Codex das nicht, `http://127.0.0.1:4780` selbst öffnen.
- Nach `--home`: Modell und gegebenenfalls den OpenRouter-Schlüssel selbst in `~/.bpmn-werkbank/werkbank.config.json` eintragen (Windows: `%USERPROFILE%\.bpmn-werkbank\`), dann die Werkbank neu starten.
- Update: denselben Auftrag erneut geben. Die Konfiguration bleibt erhalten.

## Stand der Erprobung

Der Ablauf ist unter Linux aus einem frischen Klon erprobt. Nicht erprobt: macOS, Windows und Codex als ausführender Agent.
