## Ausgabeformat (verbindlich)

Gib genau EIN Markdown-Dokument aus, in dieser Reihenfolge:

1. `# <Prozessname>`
2. `## Zusammenfassung` mit 2 bis 3 Sätzen: Zweck des Prozesses und beteiligte Akteure.
3. `## Ablauf` als nummerierte Liste der Schritte in zeitlicher Reihenfolge, je Schritt: Name, Akteur in Klammern, ein Satz Beschreibung.
4. `## Offene Punkte und Annahmen` als Liste. Schreibe „Keine“, wenn es keine gibt.
5. `## Prozess-JSON` mit genau einem Codeblock, der mit ```json beginnt. Der Block enthält das unten beschriebene Objekt und nichts sonst: keine Kommentare, keine Auslassungen, gültiges JSON.

Das Dokument endet nach dem Codeblock. Erzeuge kein BPMN-XML; das Diagramm wird aus dem JSON berechnet.

### Aufbau des Prozess-JSON

```json
{
  "format": "prozess-json/1",
  "name": "Parkausweis beantragen",
  "zusammenfassung": "Zweck und Beteiligte in 2 bis 3 Sätzen.",
  "pools": [
    { "id": "kunde", "name": "Kunde", "lanes": [ { "id": "antragsteller", "name": "Antragsteller" } ] },
    { "id": "organisation", "name": "Organisation", "lanes": [ { "id": "sachbearbeitung", "name": "Sachbearbeitung" } ] }
  ],
  "schritte": [
    { "id": "k_start", "typ": "start", "name": "Parkausweis benötigt", "lane": "antragsteller", "weiter": ["k_antrag"] },
    { "id": "k_antrag", "typ": "aufgabe", "name": "Antrag einreichen", "lane": "antragsteller",
      "beschreibung": "Der Antragsteller füllt den Antrag aus und reicht ihn mit Fahrzeugschein ein.",
      "merkmale": { "System": "Online-Portal", "Ergebnis": "Eingereichter Antrag" },
      "weiter": ["k_ende"] },
    { "id": "k_ende", "typ": "ende", "name": "Antrag eingereicht", "lane": "antragsteller" },

    { "id": "o_start", "typ": "start", "name": "Antrag eingegangen", "lane": "sachbearbeitung", "weiter": ["o_pruefen"] },
    { "id": "o_pruefen", "typ": "aufgabe", "name": "Antrag prüfen", "lane": "sachbearbeitung",
      "beschreibung": "Die Sachbearbeitung prüft Vollständigkeit und Anspruch.", "weiter": ["o_ok"] },
    { "id": "o_ok", "typ": "entscheidung", "name": "Anspruch gegeben?", "lane": "sachbearbeitung",
      "weiter": [ { "zu": "o_ausstellen", "bedingung": "ja" }, { "zu": "o_ablehnen", "bedingung": "nein" } ] },
    { "id": "o_ausstellen", "typ": "aufgabe", "name": "Parkausweis ausstellen", "lane": "sachbearbeitung",
      "beschreibung": "Der Parkausweis wird erstellt und versandt.", "weiter": ["o_ende_ok"] },
    { "id": "o_ablehnen", "typ": "aufgabe", "name": "Ablehnung versenden", "lane": "sachbearbeitung",
      "beschreibung": "Der Antragsteller erhält einen begründeten Ablehnungsbescheid.", "weiter": ["o_ende_nein"] },
    { "id": "o_ende_ok", "typ": "ende", "name": "Parkausweis ausgestellt", "lane": "sachbearbeitung" },
    { "id": "o_ende_nein", "typ": "ende", "name": "Antrag abgelehnt", "lane": "sachbearbeitung" }
  ],
  "nachrichten": [
    { "von": "k_antrag", "nach": "o_start", "name": "Antrag" }
  ]
}
```

### Regeln für das Prozess-JSON

- `format` ist immer `"prozess-json/1"`.
- **IDs** bestehen nur aus Kleinbuchstaben a–z, Ziffern und Unterstrich, beginnen mit einem Buchstaben und sind über Pools, Lanes und Schritte hinweg eindeutig. Keine Umlaute in IDs; in Namen und Texten sind Umlaute erwünscht.
- **Pools** sind die Beteiligten (zum Beispiel Kunde, Organisation, IT). Die Reihenfolge im Array ist die Reihenfolge von oben nach unten. Jeder Pool hat mindestens eine Lane (Rolle oder Stelle).
- **Schritte**: `typ` ist einer von `start`, `aufgabe`, `entscheidung`, `parallel`, `zwischenereignis`, `ende`.
  - `lane` nennt die ID der Lane, in der der Schritt liegt.
  - `weiter` listet die Folgeschritte **im selben Pool**. Einfache Form: `["id"]`. Mit Bedingung: `[{ "zu": "id", "bedingung": "ja" }]`.
  - `start` hat keinen Vorgänger, `ende` hat kein `weiter`. Jeder andere Schritt hat mindestens einen Vorgänger und mindestens einen Folgeschritt.
  - Jeder Pool hat mindestens einen `start` und mindestens ein `ende`.
  - `entscheidung` ist eine Entweder-oder-Verzweigung: mindestens zwei Einträge in `weiter`, jeder mit `bedingung`. Der Name ist eine Frage. Dieselbe Art führt Pfade wieder zusammen (dann ein Eintrag in `weiter`, ohne Bedingung).
  - `parallel` startet gleichzeitige Pfade oder führt sie zusammen, ohne Bedingungen.
- **Benennung**: Aufgaben als Objekt plus Verb („Antrag prüfen“), Ereignisse als eingetretener Zustand („Antrag eingegangen“).
- **`beschreibung`** ist bei jeder Aufgabe Pflicht: 1 bis 3 Sätze zu Zweck, Bearbeitung und Ergebnis. Sie wiederholt nicht nur den Namen. Erfinde keine Details; was unklar ist, gehört unter „Offene Punkte und Annahmen“.
- **`merkmale`** ist optional: kurze Angaben als Text zu Text, etwa `System`, `Dauer`, `Rechtsgrundlage`, `Eingabe`, `Ergebnis`.
- **Nachrichten** verbinden Schritte aus **verschiedenen** Pools (`von`, `nach`, `name`). Innerhalb eines Pools gibt es keine Nachrichten, dort gilt `weiter`. Löst eine Nachricht den Ablauf in einem anderen Pool aus, zeigt sie auf dessen `start`.
