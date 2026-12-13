# Prüfauftrag für Codex

Für die Gegenprüfung auf DP Home, lesend, mit dem Profil `dp_lesen`. Codex ändert nichts; das Ergebnis ist ein Bericht.

## Start

Im Ordner des Repos, auf dem Branch des PR:

```
codex --profile dp_lesen
```

Dann den Abschnitt „Auftrag“ als Nachricht einfügen. Vorher einmal `cd app && npm install && npm run build`, damit Codex die App starten kann (`node server/server.mjs`, Port über `PORT`).

## Auftrag

Prüfe die Anwendung im Ordner `app/` und den Agenten in `enterprise-agent/`. Ändere keine Dateien. Lies zuerst `app/README.md` und `app/docs/PLAN.md` (dort: „Getrennte Prüfung“ mit den bereits behobenen Befunden und „Offene Punkte“). Bekanntes nicht wiederholen, außer die Behebung ist unvollständig.

Die App gibt fünf Zusagen. Versuche jede zu brechen und belege jeden Befund mit Datei, Zeile und einem Aufruf, der ihn zeigt:

1. Ohne `werkbank.config.json` mit `"modus": "home"` baut weder Server noch Browser eine Verbindung nach außen auf (`server/server.mjs`, `server/server.py`, CSP, gebautes Paket in `dist/`).
2. Der Schlüssel des Sprachmodells erreicht nie den Browser: nicht über `/api/status`, Fehlertexte, Protokolle im Browser oder das gebaute Paket.
3. Eine fremde Webseite kann die lokale Schnittstelle nicht benutzen (Host-Kopf, `Origin`, `Sec-Fetch-Site`, Inhaltstyp; DNS-Rebinding, Formulare, `no-cors`).
4. Inhalte aus Dateien, Unterlagen und Modellantworten werden nie als HTML oder Skript ausgeführt: in der App, im HTML-Report, im SVG-Export und im Steckbrief (`src/assistent.ts`, `src/analyse.ts`, `src/steckbrief.ts`, `src/tafel.ts`).
5. Kein Ergebnis eines Sprachmodells landet ungeprüft im Modell (`beurteile` in `src/assistent.ts`, `src/prozess.ts`, `src/analyse.ts`).

Danach Funktion:

- Erzeugtes BPMN (`src/generator.ts`): gültig gegen das Schema, lesbar in fremden Werkzeugen, Sonderfälle (Schleifen, mehrere Pools, zugeklappte Pools, parallele Wege, sehr große Prozesse).
- Zurücklesen von BPMN (`src/bpmn.ts`): Was geht bei fremden Dateien verloren, ohne dass die App es sagt?
- Assistent: Korrekturrunden, Abbruch, Größen- und Längengrenzen, Wechsel des Arbeitswegs mitten im Gespräch.
- Tests: Wo prüft ein Test weniger, als sein Name sagt? Welche Zusage hat keinen Test?

Zum Schluss höchstens fünf kleine Verbesserungen mit großem Nutzen für zwei Gruppen: Menschen, die zum ersten Mal einen Prozess beschreiben, und Modellierer, die bisher von Hand in einem BPMN-Werkzeug arbeiten.

## Form des Berichts

Je Befund: Schwere (hoch, mittel, niedrig), Datei und Zeile, Beleg, Vorschlag. Getrennt nach „ausprobiert“ und „nur gelesen“. Gescheiterte Angriffe in je einer Zeile. Nichts beschönigen, nichts auffüllen.
