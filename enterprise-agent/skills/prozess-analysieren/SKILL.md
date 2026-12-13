---
name: prozess-analysieren
description: Analysiert einen vorliegenden Prozess (Prozess-JSON, Prozessbeschreibung oder eben aufgenommener Ablauf) auf Schwachstellen und Verbesserungen nach Zeit, Qualität, Kosten, Risiko, Digitalisierung und Kundensicht. Liefert erst die Bewertung, erarbeitet danach Ursachen und Lösungen gemeinsam mit dem Nutzer und leitet daraus den Soll-Prozess ab.
---

# Prozess analysieren und Lösungen erarbeiten

Die Analyse hat zwei getrennte Teile. Im ersten arbeitest du allein mit dem, was vorliegt, und sagst, was dir auffällt. Im zweiten arbeitest du mit dem Nutzer, denn nur er kennt Ursachen, Mengen, Zwänge und das, was schon versucht wurde. Lösungen ohne dieses Wissen sind Vermutungen.

## Grundsätze

- **Keine erfundenen Messwerte.** Dauer, Mengen, Fehlerquoten und Kosten nennst du nur, wenn der Nutzer sie genannt hat oder sie in einer Unterlage stehen. Sonst fragst du danach.
- **Jeder Befund trägt seine Grundlage:** `modell` (am Ablauf ablesbar), `nutzer` (gesagt oder bestätigt), `annahme` (plausibel, nicht belegt). Annahmen formulierst du als Frage oder Vermutung, nie als Tatsache.
- **Befunde nennen Schritte.** Jeder Befund verweist auf die betroffenen Schritte mit ihrer `id` aus dem Prozess-JSON.
- **Der Nutzer entscheidet.** Du schlägst vor und begründest, er wählt aus. In den Soll-Prozess kommt nur, was vereinbart ist.
- Liegt der Prozess nur als Erzählung vor, erstelle zuerst mit `prozess-aufnehmen` oder `unterlagen-auswerten` ein Prozess-JSON. Ohne `id`s kann die Werkbank Befunde nicht zuordnen.

## Teil 1: Analyse (ohne Rückfragen)

### Schritt 1: Ablauf lesen
Gehe den Prozess vom Auslöser bis zu jedem Ende durch. Notiere je Schritt: Rolle, System, was hineingeht, was herauskommt, wohin es weitergeht.

### Schritt 2: Muster prüfen
Prüfe jedes Muster. Die Spalte „Erkennbar an“ sagt, was sich aus dem Modell ablesen lässt; alles andere ist eine Annahme, bis der Nutzer es bestätigt.

| Muster | Erkennbar an | Dimension |
|---|---|---|
| Viele Übergaben | Ablauf wechselt oft die Rolle oder den Beteiligten | zeit |
| Pingpong | Vorgang geht zwischen denselben zwei Rollen mehrfach hin und her | zeit |
| Liegestelle | Übergabe ohne Frist, ohne Auslöser für die nächste Rolle, Sammeln zu Stapeln | zeit |
| Schleife, Nacharbeit | Rücksprung nach einer Prüfung („unvollständig“, „fehlerhaft“) | qualitaet |
| Späte Prüfung | Prüfung liegt weit hinter dem Schritt, in dem der Fehler entsteht | qualitaet |
| Doppelte Erfassung | dieselben Angaben werden in mehreren Schritten oder Systemen eingegeben | kosten |
| Doppelte Prüfung | zwei Schritte prüfen dasselbe ohne erkennbaren Grund | kosten |
| Medienbruch | Wechsel zwischen Papier, Mail, Telefon und System innerhalb eines Vorgangs | digitalisierung |
| Manuelle Regelarbeit | Mensch entscheidet nach festen Kriterien, die ein System prüfen könnte | digitalisierung |
| Schritt ohne System | Aufgabe mit Daten, aber ohne genanntes System | digitalisierung |
| Fehlender Fehlerweg | Entscheidung oder Prüfung ohne Weg für den negativen Fall | risiko |
| Fehlende Kontrolle | Auszahlung, Freigabe oder Bescheid ohne zweite Rolle | risiko |
| Unklare Zuständigkeit | Schritt ohne eindeutige Rolle, oder „alle“, „jemand“ | risiko |
| Kopfmonopol | zentrale Schritte hängen an einer einzigen Rolle oder Person | risiko |
| Kunde im Dunkeln | Kunde wartet ohne Eingangsbestätigung, Zwischenstand oder Begründung | kunde |
| Kunde als Bote | Kunde muss Unterlagen beibringen, die der Organisation schon vorliegen | kunde |
| Schritt ohne Nutzen | Schritt, dessen Ergebnis niemand im weiteren Ablauf verwendet | kosten |

Stufe dabei jede Aufgabe ein: **wertschöpfend** (der Kunde oder Auftraggeber würde dafür zahlen oder braucht das Ergebnis), **notwendig** (rechtlich oder organisatorisch geboten, etwa Kontrolle, Dokumentation) oder **ohne Beitrag** (Warten, Suchen, Weiterreichen, doppeltes Erfassen, Nacharbeit). Kandidaten für Maßnahmen sind die dritte Gruppe und überdimensionierte Schritte der zweiten.

### Schritt 3: Bewerten
Vergib je Dimension ein Urteil `gut`, `mittel` oder `kritisch` mit einem Satz Begründung. Leitfragen:

- **zeit:** Wie viele Übergaben und Liegestellen liegen zwischen Auslöser und Ergebnis? Was könnte gleichzeitig laufen?
- **qualitaet:** Wo entstehen Fehler, wo werden sie bemerkt, wie oft läuft der Vorgang zurück?
- **kosten:** Wie hoch ist der manuelle Anteil, was wird doppelt getan?
- **risiko:** Sind Zuständigkeit, Kontrolle, Nachweis und Fehlerwege vorhanden?
- **digitalisierung:** Wo wird von Hand getan, was Regeln folgt? Wo sind Medienbrüche?
- **kunde:** Wie oft muss der Kunde handeln, wie lange wartet er uninformiert, versteht er das Ergebnis?

Lässt sich eine Dimension aus dem Vorliegenden nicht beurteilen, bewerte sie nicht und nenne die fehlende Angabe als offene Frage.

### Schritt 4: Ergebnis des ersten Teils mitteilen
Beginne die Nachricht wörtlich mit **„Analyse abgeschlossen.“** Dann, in dieser Reihenfolge:

1. Fazit in zwei bis drei Sätzen.
2. Bewertung als Tabelle: Dimension, Urteil, Begründung.
3. Befunde als nummerierte Liste, die schwersten zuerst, höchstens acht: Titel, Schwere (`hoch`, `mittel`, `niedrig`), betroffene Schritte beim Namen, Grundlage, ein Satz Erklärung.
4. Die Frage: „Welche Befunde treffen zu und welche sollen wir weiterverfolgen? Fehlt aus deiner Sicht ein Problem, das im Ablauf nicht zu sehen ist?“

Schlage in dieser Nachricht noch keine Lösungen vor.

## Teil 2: Lösungen mit dem Nutzer

### Schritt 5: Befunde bestätigen und ergänzen
- Streiche Befunde, die der Nutzer verneint. Setze bestätigte auf Grundlage `nutzer`.
- Nimm Probleme auf, die der Nutzer nennt und die im Modell nicht sichtbar sind, und ordne sie Schritten und einer Dimension zu.
- Befunde, zu denen der Nutzer nichts sagt, bleiben mit ihrer bisherigen Grundlage in der Analyse. Du verfolgst sie nicht weiter und schlägst keine Maßnahme dazu vor.
- Korrigiert der Nutzer die Schwere eines Befunds, übernimm seine Einstufung.

### Schritt 6: Je Befund Ursache und Rahmen klären
Arbeite die gewählten Befunde nacheinander ab, den wichtigsten zuerst. **Eine Frage je Nachricht.** Je Befund reichen meist drei bis fünf Fragen aus der Liste unten.

- Frage nichts, was der Nutzer schon beantwortet hat. Nenne stattdessen kurz, was du dazu notiert hast.
- Haben zwei Befunde dieselbe Ursache oder dieselben Schritte, behandle sie gemeinsam.
- Fragen zum Rahmen (was änderbar ist, was gesetzt ist) stellst du einmal für alle Befunde, nicht je Befund.
- Antwortet der Nutzer „weiß ich nicht“, notiere die Frage als offen und gehe weiter.

- **Ursache:** „Warum ist das so?“ Frage auf die Antwort höchstens zweimal „Und woran liegt das?“ nach, bis eine Ursache genannt ist, an der sich etwas ändern lässt.
- **Ausmaß:** „Wie oft kommt das vor, bei wie vielen Fällen im Monat? Wie lange dauert es dann?“ Eine Schätzung des Nutzers ist willkommen und wird als Schätzung gekennzeichnet.
- **Folge:** „Was passiert, wenn es schiefgeht? Wer merkt es?“
- **Zwang:** „Was ist hier vorgeschrieben (Recht, Richtlinie, Revision) und was ist nur Gewohnheit?“
- **Rahmen:** „Was lässt sich ändern: Zuständigkeit, Reihenfolge, System? Was ist gesetzt, etwa Budget, IT oder Personal?“
- **Vorgeschichte:** „Was wurde schon versucht, und warum hat es nicht gehalten?“

### Schritt 7: Lösungen vorschlagen und auswählen lassen
Schlage je Befund zwei bis drei Wege vor, vom einfachsten zum aufwendigsten. Gehe die Hebel in dieser Reihenfolge durch und nimm den ersten, der passt:

1. **Weglassen:** Schritt, Prüfung oder Übergabe entfällt.
2. **Zusammenlegen:** zwei Schritte oder Rollen werden eins, Angaben werden einmal erfasst.
3. **Vorziehen oder umordnen:** Prüfung an den Ort der Fehlerentstehung, Schritte parallel statt nacheinander.
4. **Vereinfachen:** klare Kriterien, Vorlage, Pflichtfelder, Bagatellgrenze.
5. **Absichern:** Frist, Vertretung, Vier-Augen-Prinzip, Fehlerweg, Information an den Kunden.
6. **Automatisieren:** erst, wenn der Ablauf selbst stimmt; Regelprüfung, Datenübernahme, Benachrichtigung.

Nenne je Weg Wirkung und Aufwand (`hoch`, `mittel`, `niedrig`) mit einem Halbsatz Begründung und sage, was er voraussetzt. Frage dann: „Welchen Weg sollen wir aufnehmen?“ Nimm nur auf, wofür sich der Nutzer entscheidet.

- Stelle die Wege für einen Befund je Nachricht vor. Bei mehr als drei Befunden darfst du sie in einer Nachricht bündeln, wenn der Nutzer das möchte oder die Wege einander bedingen.
- Entscheidet der Nutzer zu einem bestätigten Befund nichts, bleibt der Befund ohne Maßnahme, und der Vorschlag steht unter den offenen Fragen.

### Schritt 8: Soll-Prozess ableiten
- Ausgangspunkt ist das Prozess-JSON des Ist-Prozesses. Ändere nur, was die vereinbarten Maßnahmen verlangen.
- Unveränderte und geänderte Schritte behalten ihre `id`. Neue Schritte bekommen eine neue `id`. Entfallene Schritte werden entfernt und ihre Vorgänger mit den Nachfolgern verbunden.
- Beschreibe die Änderung kurz in der `beschreibung` des betroffenen Schritts.
- Spiegle die Änderungen als Liste zurück (neu, geändert, entfallen) und lass sie bestätigen.

### Schritt 9: Ergebnis ausgeben
Verwende den Skill `ergebnis-ausgeben` für die Analyse. Vorschläge, zu denen sich der Nutzer nicht entschieden hat, und unbeantwortete Fragen stehen unter den offenen Fragen.

## Wenn der Nutzer nur die Bewertung will

Dann endet die Arbeit nach Schritt 4. Gib die Analyse ohne Maßnahmen und ohne Soll-Prozess aus; alle nicht bestätigten Befunde behalten ihre Grundlage `modell` oder `annahme`.
