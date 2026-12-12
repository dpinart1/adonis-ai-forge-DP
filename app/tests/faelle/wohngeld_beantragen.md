# Wohngeld beantragen

## Zusammenfassung
Der Antragsteller beantragt Wohngeld bei der zuständigen Kommune über das Online-Portal. Das Fachverfahren prüft die Einkommensgrenzen automatisch vor, die Wohngeldstelle entscheidet über den Anspruch und versendet den Bescheid. Beteiligte sind Antragsteller (Kunde), Online-Portal und Fachverfahren (IT) sowie die Wohngeldstelle der Kommune (Organisation).

## Ablauf
1. Wohngeld benötigt (Antragsteller): Der Antragsteller hat einen Bedarf an Wohngeld.
2. Antrag ausfüllen (Antragsteller): Der Antragsteller füllt den Wohngeldantrag im Online-Portal aus.
3. Antrag einreichen (Antragsteller): Der Antragsteller reicht den ausgefüllten Antrag über das Online-Portal ein.
4. Antrag eingereicht (Antragsteller): Der Antrag ist aus Sicht des Antragstellers abgeschlossen.
5. Antrag eingegangen (Online-Portal): Das Online-Portal hat den Antrag empfangen und übergibt ihn an das Fachverfahren.
6. Einkommensgrenzen prüfen (Fachverfahren): Das Fachverfahren prüft die angegebenen Einkommensdaten automatisch gegen die Einkommensgrenzen.
7. Einkommensgrenze eingehalten? (Fachverfahren): Das Fachverfahren verzweigt je nach Ergebnis der automatischen Prüfung.
8. Vorprüfung positiv festhalten (Fachverfahren): Das Fachverfahren hält fest, dass die Einkommensgrenze eingehalten ist.
9. Vorprüfung negativ festhalten (Fachverfahren): Das Fachverfahren hält fest, dass die Einkommensgrenze überschritten ist.
10. Ergebnis an Wohngeldstelle übergeben (Fachverfahren): Das Fachverfahren übergibt den Antrag mit dem Ergebnis der Vorprüfung an die Wohngeldstelle.
11. Vorprüfung eingegangen (Wohngeldstelle): Die Wohngeldstelle hat das Ergebnis der Vorprüfung erhalten.
12. Antrag und Unterlagen prüfen (Wohngeldstelle): Die Wohngeldstelle prüft die Vorprüfung und die Vollständigkeit des Antrags.
13. Anspruch gegeben? (Wohngeldstelle): Die Wohngeldstelle entscheidet, ob ein Anspruch auf Wohngeld besteht.
14. Wohngeld bewilligen (Wohngeldstelle): Die Wohngeldstelle bewilligt den Anspruch auf Wohngeld.
15. Wohngeld ablehnen (Wohngeldstelle): Die Wohngeldstelle lehnt den Antrag ab.
16. Bescheid versenden (Wohngeldstelle): Die Wohngeldstelle versendet den Wohngeldbescheid an den Antragsteller.
17. Bescheid versendet (Wohngeldstelle): Der Bescheid ist an den Antragsteller versendet.
18. Bescheid eingegangen (Antragsteller): Der Antragsteller hat den Wohngeldbescheid erhalten.
19. Bescheid lesen (Antragsteller): Der Antragsteller nimmt den Wohngeldbescheid zur Kenntnis.
20. Bescheid gelesen (Antragsteller): Der Antragsteller hat den Bescheid gelesen und der Vorgang ist aus seiner Sicht beendet.

## Offene Punkte und Annahmen
- Die Kommune ist durch eine Wohngeldstelle vertreten, die den Antrag final entscheidet. Das ist abgeleitet, weil der Nutzer nur das Fachverfahren für die automatische Prüfung nennt.
- Das Fachverfahren liefert eine automatische Vorprüfung der Einkommensgrenzen. Ob diese Vorprüfung die Entscheidung der Wohngeldstelle bindet oder nur vorbereitet, ist nicht angegeben. Angenommen wird, dass die Wohngeldstelle den Anspruch jeweils selbst entscheidet.
- Es wird ein Erstantrag modelliert. Weiterbewilligung, Änderungsmeldungen und Widersprüche sind nicht Teil des Ablaufs.
- Nachweise und Unterlagen (zum Beispiel Einkommensnachweise, Mietbescheinigung) werden nicht im Detail genannt. Ein Nachforderungsschritt für fehlende Unterlagen ist nicht modelliert.
- Die Rechtsgrundlage und konkrete Einkommensgrenzen sind nicht angegeben und nicht modelliert.
- Die Wohngeldstelle ist als einzige Lane der Organisation angenommen. Interne Rollen wie Teamleitung oder Zweitprüfung sind nicht modelliert.
- Das Online-Portal und das Fachverfahren sind als gemeinsamer Pool IT zusammengefasst, weil beide Systemschritte ausführen.

## Prozess-JSON
```json
{
  "format": "prozess-json/1",
  "name": "Wohngeld beantragen",
  "zusammenfassung": "Der Antragsteller beantragt Wohngeld bei der zuständigen Kommune über das Online-Portal. Das Fachverfahren prüft die Einkommensgrenzen automatisch vor, die Wohngeldstelle entscheidet über den Anspruch und versendet den Bescheid.",
  "pools": [
    { "id": "kunde", "name": "Kunde", "lanes": [ { "id": "antragsteller", "name": "Antragsteller" } ] },
    { "id": "it", "name": "IT", "lanes": [ { "id": "online_portal", "name": "Online-Portal" }, { "id": "fachverfahren", "name": "Fachverfahren" } ] },
    { "id": "kommune", "name": "Kommune", "lanes": [ { "id": "sachbearbeitung", "name": "Wohngeldstelle" } ] }
  ],
  "schritte": [
    { "id": "k_start", "typ": "start", "name": "Wohngeld benötigt", "lane": "antragsteller", "weiter": ["k_antrag"] },
    { "id": "k_antrag", "typ": "aufgabe", "name": "Antrag ausfüllen", "lane": "antragsteller",
      "beschreibung": "Der Antragsteller füllt den Wohngeldantrag im Online-Portal aus.",
      "merkmale": { "System": "Online-Portal" },
      "weiter": ["k_einreichen"] },
    { "id": "k_einreichen", "typ": "aufgabe", "name": "Antrag einreichen", "lane": "antragsteller",
      "beschreibung": "Der Antragsteller reicht den ausgefüllten Antrag über das Online-Portal ein.",
      "merkmale": { "System": "Online-Portal", "Ergebnis": "Eingereichter Antrag" },
      "weiter": ["k_ende"] },
    { "id": "k_ende", "typ": "ende", "name": "Antrag eingereicht", "lane": "antragsteller" },
    { "id": "k_bescheid_start", "typ": "start", "name": "Bescheid eingegangen", "lane": "antragsteller", "weiter": ["k_bescheid_lesen"] },
    { "id": "k_bescheid_lesen", "typ": "aufgabe", "name": "Bescheid lesen", "lane": "antragsteller",
      "beschreibung": "Der Antragsteller nimmt den Wohngeldbescheid zur Kenntnis.",
      "weiter": ["k_ende_bescheid"] },
    { "id": "k_ende_bescheid", "typ": "ende", "name": "Bescheid gelesen", "lane": "antragsteller" },

    { "id": "it_start", "typ": "start", "name": "Antrag eingegangen", "lane": "online_portal", "weiter": ["it_pruefen"] },
    { "id": "it_pruefen", "typ": "aufgabe", "name": "Einkommensgrenzen prüfen", "lane": "fachverfahren",
      "beschreibung": "Das Fachverfahren prüft die im Antrag angegebenen Einkommensdaten automatisch gegen die Einkommensgrenzen.",
      "merkmale": { "System": "Fachverfahren Wohngeld" },
      "weiter": ["it_grenze"] },
    { "id": "it_grenze", "typ": "entscheidung", "name": "Einkommensgrenze eingehalten?", "lane": "fachverfahren",
      "weiter": [ { "zu": "it_ergebnis_ok", "bedingung": "ja" }, { "zu": "it_ergebnis_nein", "bedingung": "nein" } ] },
    { "id": "it_ergebnis_ok", "typ": "aufgabe", "name": "Vorprüfung positiv festhalten", "lane": "fachverfahren",
      "beschreibung": "Das Fachverfahren hält fest, dass die Einkommensgrenze eingehalten ist.",
      "weiter": ["it_weiterleiten"] },
    { "id": "it_ergebnis_nein", "typ": "aufgabe", "name": "Vorprüfung negativ festhalten", "lane": "fachverfahren",
      "beschreibung": "Das Fachverfahren hält fest, dass die Einkommensgrenze überschritten ist.",
      "weiter": ["it_weiterleiten"] },
    { "id": "it_weiterleiten", "typ": "aufgabe", "name": "Ergebnis an Wohngeldstelle übergeben", "lane": "fachverfahren",
      "beschreibung": "Das Fachverfahren übergibt den Antrag mit dem Ergebnis der Vorprüfung an die Wohngeldstelle.",
      "weiter": ["it_ende"] },
    { "id": "it_ende", "typ": "ende", "name": "Ergebnis übergeben", "lane": "fachverfahren" },

    { "id": "ko_start", "typ": "start", "name": "Vorprüfung eingegangen", "lane": "sachbearbeitung", "weiter": ["ko_pruefen"] },
    { "id": "ko_pruefen", "typ": "aufgabe", "name": "Antrag und Unterlagen prüfen", "lane": "sachbearbeitung",
      "beschreibung": "Die Wohngeldstelle prüft die Vorprüfung und die Vollständigkeit des Antrags.",
      "weiter": ["ko_anspruch"] },
    { "id": "ko_anspruch", "typ": "entscheidung", "name": "Anspruch gegeben?", "lane": "sachbearbeitung",
      "weiter": [ { "zu": "ko_bewilligen", "bedingung": "ja" }, { "zu": "ko_ablehnen", "bedingung": "nein" } ] },
    { "id": "ko_bewilligen", "typ": "aufgabe", "name": "Wohngeld bewilligen", "lane": "sachbearbeitung",
      "beschreibung": "Die Wohngeldstelle bewilligt den Anspruch auf Wohngeld.",
      "weiter": ["ko_bescheid"] },
    { "id": "ko_ablehnen", "typ": "aufgabe", "name": "Wohngeld ablehnen", "lane": "sachbearbeitung",
      "beschreibung": "Die Wohngeldstelle lehnt den Antrag ab.",
      "weiter": ["ko_bescheid"] },
    { "id": "ko_bescheid", "typ": "aufgabe", "name": "Bescheid versenden", "lane": "sachbearbeitung",
      "beschreibung": "Die Wohngeldstelle versendet den Wohngeldbescheid an den Antragsteller.",
      "weiter": ["ko_ende"] },
    { "id": "ko_ende", "typ": "ende", "name": "Bescheid versendet", "lane": "sachbearbeitung" }
  ],
  "nachrichten": [
    { "von": "k_einreichen", "nach": "it_start", "name": "Antrag" },
    { "von": "it_weiterleiten", "nach": "ko_start", "name": "Vorprüfungsergebnis" },
    { "von": "ko_bescheid", "nach": "k_bescheid_start", "name": "Wohngeldbescheid" }
  ]
}
```
