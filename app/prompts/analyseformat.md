# Ausgabeformat der Prozessanalyse

Dieses Dokument legt fest, wie das Ergebnis einer Prozessanalyse aussieht. Die BPMN-Werkbank liest es ein, zeigt Bewertung und Befunde, markiert die betroffenen Schritte im Diagramm, zeichnet den Soll-Prozess und erstellt daraus den Report. Es gilt für jeden Weg, auf dem eine Analyse entsteht (Agent im Enterprise-Setup, Assistent im Home-Setup).

Grundlage ist immer ein Ist-Prozess als Prozess-JSON (siehe `ausgabeformat.md`). Die Analyse verweist auf dessen Schritte über ihre `id`. Erfinde deshalb keine ids und ändere keine.

## Aufbau der Antwort

Ein Markdown-Dokument mit diesen Abschnitten, in dieser Reihenfolge:

```
# Analyse: <Prozessname>
## Fazit
## Bewertung
## Befunde
## Maßnahmen
## Offene Fragen
## Analyse-JSON
```

Die Abschnitte bis „Offene Fragen“ sind für Menschen geschrieben. Der Abschnitt „Analyse-JSON“ enthält genau einen `json`-Codeblock mit denselben Inhalten in fester Struktur. Die Werkbank liest nur diesen Block.

## Analyse-JSON

```json
{
  "format": "analyse-json/1",
  "prozess": "Parkausweis beantragen",
  "fazit": "Der Ablauf ist kurz und klar. Die Prüfung im Ordnungsamt hängt an einer Person, und abgelehnte Anträge erhalten keine Begründung.",
  "bewertung": [
    { "dimension": "zeit", "urteil": "mittel", "begruendung": "Zwischen Antrag und Prüfung liegt eine Übergabe ohne Frist." },
    { "dimension": "qualitaet", "urteil": "gut", "begruendung": "Die Prüfung folgt festen Kriterien." },
    { "dimension": "kosten", "urteil": "mittel", "begruendung": "Kosten sind nicht erhoben; die Einschätzung beruht auf dem manuellen Anteil." },
    { "dimension": "risiko", "urteil": "gut", "begruendung": "Kein Schritt ohne Zuständigkeit." },
    { "dimension": "digitalisierung", "urteil": "mittel", "begruendung": "Antrag digital, Prüfung und Ausstellung von Hand." },
    { "dimension": "kunde", "urteil": "kritisch", "begruendung": "Bei Ablehnung erfährt der Kunde den Grund nicht." }
  ],
  "befunde": [
    {
      "id": "b1",
      "dimension": "kunde",
      "titel": "Ablehnung ohne Begründung",
      "beschreibung": "Der Schritt beschreibt nur die Ablehnung. Eine Mitteilung des Grundes ist nicht vorgesehen, Rückfragen sind die Folge.",
      "schritte": ["o_ablehnen"],
      "schwere": "hoch",
      "grundlage": "nutzer"
    },
    {
      "id": "b2",
      "dimension": "digitalisierung",
      "titel": "Prüfung ohne Systemunterstützung",
      "beschreibung": "Für die Prüfung ist kein System genannt, obwohl der Antrag digital eingeht.",
      "schritte": ["o_pruefen"],
      "schwere": "mittel",
      "grundlage": "modell"
    }
  ],
  "massnahmen": [
    {
      "id": "m1",
      "titel": "Ablehnungsgrund mitteilen",
      "beschreibung": "Die Ablehnung nennt den Grund und den Weg zur erneuten Antragstellung.",
      "befunde": ["b1"],
      "wirkung": "hoch",
      "aufwand": "niedrig"
    }
  ],
  "offen": ["Wie viele Anträge werden pro Monat abgelehnt?"],
  "soll": { "format": "prozess-json/1", "name": "Parkausweis beantragen (Soll)", "pools": [], "schritte": [], "nachrichten": [] }
}
```

Im Beispiel ist `soll` gekürzt. In einer echten Antwort steht dort ein vollständiges Prozess-JSON.

## Regeln

- **`dimension`** ist genau einer dieser Werte: `zeit` (Zeit und Effizienz), `qualitaet`, `kosten`, `risiko` (Risiko und Compliance), `digitalisierung`, `kunde` (Kundensicht).
- **`bewertung`** enthält jede Dimension höchstens einmal, mit `urteil` gleich `gut`, `mittel` oder `kritisch` und einer Begründung in einem Satz. Lässt sich eine Dimension aus den vorliegenden Angaben nicht beurteilen, fehlt sie in der Liste; der Grund steht unter `offen`.
- **`befunde`**: Jeder Befund hat eine eigene `id`, einen Titel, eine Beschreibung und nennt unter `schritte` die betroffenen Schritte des Ist-Prozesses mit ihrer `id`. `schwere` ist `hoch`, `mittel` oder `niedrig`.
- **`grundlage`** sagt, worauf der Befund beruht: `modell` (im Ablauf ablesbar, etwa eine Übergabe, eine Schleife, ein fehlendes System), `nutzer` (der Nutzer hat es gesagt oder bestätigt) oder `annahme` (plausibel, aber nicht belegt). Ein Befund ohne Beleg ist eine `annahme` und wird nicht als Tatsache formuliert.
- **Keine erfundenen Messwerte.** Dauer, Mengen, Fehlerquoten und Kosten stehen nur dann in der Analyse, wenn der Nutzer sie genannt hat. Sonst gehört die Frage danach unter `offen`.
- **`massnahmen`** verweisen unter `befunde` auf die Befunde, die sie beheben. `wirkung` und `aufwand` sind `hoch`, `mittel` oder `niedrig`. Aufgenommen werden nur Maßnahmen, die mit dem Nutzer besprochen sind; Vorschläge, zu denen er sich nicht geäußert hat, stehen unter `offen`.
- **`offen`** ist eine Liste von Fragen und ungeklärten Punkten als Text.
- **`soll`** ist optional und enthält den verbesserten Ablauf als vollständiges Prozess-JSON nach `ausgabeformat.md`, mit allen Regeln von dort.
  - Unveränderte und geänderte Schritte behalten ihre `id` aus dem Ist-Prozess. Nur so erkennt die Werkbank, was neu, geändert oder entfallen ist.
  - Neue Schritte bekommen eine neue, bisher nicht verwendete `id`.
  - Der Soll-Prozess setzt nur die Maßnahmen aus `massnahmen` um, nichts darüber hinaus.
  - Solange keine Maßnahme vereinbart ist, fehlt `soll`.

## Was die Werkbank selbst rechnet

Aufgaben, Beteiligte, Rollen, Übergaben zwischen Rollen, Nachrichten, Entscheidungen, Schleifen und genannte IT-Systeme zählt die Werkbank aus dem Modell, für Ist und Soll. Diese Zahlen gehören nicht in das Analyse-JSON.
