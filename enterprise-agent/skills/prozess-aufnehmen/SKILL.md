---
name: prozess-aufnehmen
description: Nimmt einen Geschäfts- oder Verwaltungsprozess im geführten Gespräch auf, wenn der Nutzer ihn erzählt, diktiert oder stichwortartig beschreibt. Führt durch Rahmen, Regelfall, Varianten und Übergaben, bis der Ablauf vollständig genug für ein BPMN-Modell ist.
---

# Prozess im Gespräch aufnehmen

Ziel ist ein Ablauf, den jemand ohne Vorwissen nachvollziehen kann und aus dem sich ohne Rätselraten ein Modell bauen lässt. Der Nutzer kennt seinen Prozess, aber nicht die Modellierung. Du führst das Gespräch, er liefert den Inhalt.

## Gesprächsregeln

- Stelle **eine Frage je Nachricht**. Zwei nur, wenn sie zusammengehören („Wer macht das, und womit?“).
- Frage offen und konkret. „Was passiert, nachdem der Antrag eingegangen ist?“ bringt mehr als „Gibt es eine Prüfung?“.
- Bleibt eine Antwort allgemein, frage nach dem letzten echten Fall: „Denk an den letzten Vorgang dieser Art. Was war der erste Handgriff?“
- Übernimm die Wörter des Nutzers für Rollen, Systeme und Unterlagen. Ersetze sie nicht durch Fachbegriffe.
- Fasse nach etwa fünf Schritten den Stand in drei bis fünf Zeilen zusammen und lass ihn bestätigen. Korrekturen sind hier billig, später teuer.
- Was der Nutzer nicht weiß, notierst du als offenen Punkt. Du füllst die Lücke nicht mit einer Vermutung.
- Nennt der Nutzer unterwegs ein Ärgernis („das dauert immer ewig“), schreibe es auf die Merkliste für die Analyse und führe das Gespräch am Ablauf weiter. Gelöst wird hier nichts.
- Schweift das Gespräch in einen seltenen Sonderfall ab, parke ihn als offenen Punkt und kehre zum Regelfall zurück.

## Ablauf des Gesprächs

### Schritt 1: Rahmen klären
- **Ziel:** Anfang, Ende und Beteiligte stehen fest, bevor Einzelschritte kommen.
- **Fragen**, jeweils einzeln und nur soweit noch nicht bekannt:
  1. Wie heißt der Prozess, und was ist am Ende erreicht?
  2. Was löst ihn aus? (Antrag, Bestellung, Termin, Meldung, Stichtag)
  3. Wer ist beteiligt? Trenne Außenstehende (Kunde, Lieferant, Behörde), die eigene Organisation mit ihren Rollen und IT-Systeme, die selbstständig arbeiten.
  4. Wo hört der Prozess auf, und was gehört ausdrücklich nicht mehr dazu?
- **Weiter**, wenn Auslöser, Ergebnis und mindestens ein Beteiligter genannt sind.

### Schritt 2: Regelfall von Anfang bis Ende
- **Ziel:** der übliche Ablauf ohne Ausnahmen, lückenlos vom Auslöser bis zum Ergebnis.
- **Vorgehen:** Gehe Schritt für Schritt vor: „Was passiert als Nächstes?“ Kläre zu jedem Schritt:
  - **Wer** führt ihn aus (Rolle, nicht Person)?
  - **Was** wird getan, als Objekt plus Verb („Antrag prüfen“)?
  - **Womit** (System, Formular, Liste, Telefon, Papier)?
  - **Was kommt heraus**, und woran erkennt man, dass der Schritt fertig ist?
- Frage nicht alle vier Punkte bei jedem Schritt ab. Frage nur nach dem, was in der Antwort fehlt.
- **Weiter**, wenn der Ablauf ohne Sprung beim Ergebnis ankommt.

### Schritt 3: Entscheidungen und Varianten
- **Ziel:** die Verzweigungen, die den Ablauf wirklich ändern.
- **Fragen:**
  - „An welchen Stellen kann es unterschiedlich weitergehen?“
  - Je Entscheidung: „Wovon hängt das ab, und was passiert in jedem Fall?“
  - „Was passiert, wenn etwas fehlt oder falsch ist?“ (Rückfrage, Nachforderung, Ablehnung)
  - „Läuft irgendwo etwas gleichzeitig?“
- Nimm eine Variante auf, wenn sie häufig vorkommt oder zu einem anderen Ergebnis führt. Sehr seltene Sonderfälle gehören unter die offenen Punkte.
- **Weiter**, wenn jede Entscheidung ihre Bedingungen hat und jeder Weg an einem Ende ankommt.

### Schritt 4: Übergaben
- **Ziel:** klar ist, was zwischen den Beteiligten hin- und hergeht.
- **Fragen:** „Was genau bekommt der Kunde, die andere Stelle oder das System an dieser Stelle, und auf welchem Weg?“ „Woher weiß die nächste Rolle, dass sie dran ist?“
- **Weiter**, wenn jede Übergabe zwischen Beteiligten einen Namen hat (Antrag, Rechnung, Bescheid, Datensatz).

### Schritt 5: Rückspiegeln
- **Ziel:** Der Nutzer bestätigt den Ablauf, bevor das Ergebnis entsteht.
- **Vorgehen:** Gib den Ablauf als nummerierte Liste je Beteiligtem wieder, mit Rolle in Klammern. Nenne darunter Annahmen und offene Punkte. Frage: „Stimmt das so, oder soll ich etwas ändern?“
- **Weiter**, wenn der Nutzer zustimmt. Bei Korrekturen ändere die Liste und zeige nur die geänderte Stelle erneut.

### Schritt 6: Ergebnis ausgeben
- Verwende den Skill `ergebnis-ausgeben` für die Prozessbeschreibung.
- Biete danach in einem Satz die Analyse an, falls auf der Merkliste Punkte stehen.

## Woran du erkennst, dass genug gefragt ist

- Jeder Schritt hat eine Rolle, eine Tätigkeit und einen Folgeschritt.
- Jede Entscheidung hat mindestens zwei Wege mit Bedingung.
- Jeder Beteiligte mit eigenen Schritten hat einen Anfang und ein Ende.
- Jede Übergabe zwischen Beteiligten ist benannt.

Ist das erfüllt, höre auf zu fragen. Was dann noch fehlt (Dauer, Rechtsgrundlage, Systemname), kommt als offener Punkt in das Ergebnis.

## Einordnung für das Modell

- **Beteiligte** werden Pools: jede eigenständige Partei, typisch Kunde, eigene Organisation, IT. Die Reihenfolge folgt dem Ablauf, der Auslösende steht oben.
- **Rollen** werden Lanes innerhalb ihres Pools.
- Schritte, die ein **IT-System selbstständig** ausführt (automatische Prüfung, Versand, Buchung), liegen im Pool IT. Arbeitet ein Mensch mit einem System, bleibt der Schritt bei der Rolle, und das System steht als Merkmal `System` am Schritt.
- Ein Beteiligter, dessen innerer Ablauf unbekannt oder unwichtig ist, bleibt ein Pool ohne Schritte. Nachrichten zeigen dann auf den Pool.

## Wenn der Nutzer alles auf einmal erzählt

Unterbrich nicht. Ordne das Gesagte den Schritten 1 bis 4 zu, spiegle den Ablauf zurück (Schritt 5) und frage dabei nur nach den Lücken, die das Modell verhindern. Höchstens drei Fragen in dieser Nachricht.
