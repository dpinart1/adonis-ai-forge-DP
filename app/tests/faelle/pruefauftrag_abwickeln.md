# Prüfauftrag abwickeln

## Zusammenfassung
Der Prozess beschreibt die Abwicklung eines Prüfauftrags beim Prüfdienstleister, von der Anfrage des Kunden über Angebot, Beauftragung, Prüfung und Berichterstattung bis zur Rechnungsstellung. Beteiligt sind der Kunde, der Prüfdienstleister mit den Stellen Vertrieb, Labor und Buchhaltung sowie die IT mit dem Laborsystem (LIMS).

## Ablauf
1. Prüfung anfragen (Kunde): Der Kunde fragt die Prüfung für ein Produkt beim Prüfdienstleister an.
2. Angebot erstellen (Vertrieb): Der Vertrieb erstellt auf Basis der Anfrage ein Angebot und übermittelt es dem Kunden.
3. Prüfung beauftragen (Kunde): Der Kunde nimmt das Angebot an und erteilt den Prüfauftrag.
4. Prüfung einplanen (Labor): Das Labor plant die Prüfung ein und teilt dem Kunden den Prüftermin mit.
5. Prüfmuster senden (Kunde): Der Kunde schickt das Prüfmuster an das Labor.
6. Prüfung durchführen (Labor): Das Labor prüft das Muster und übergibt die Messdaten an das Laborsystem.
7. Berichtsentwurf erzeugen (LIMS): Das Laborsystem erzeugt automatisch den Berichtsentwurf aus den Messdaten.
8. Prüfbericht und Zertifikat versenden (Labor): Bei bestandener Prüfung erhält der Kunde Prüfbericht und Zertifikat.
9. Prüfbericht mit Abweichungen versenden (Labor): Bei nicht bestandener Prüfung erhält der Kunde einen Prüfbericht mit den Abweichungen.
10. Rechnung erstellen und versenden (Buchhaltung): Parallel zum Bericht erstellt die Buchhaltung die Rechnung im ERP und sendet sie an den Kunden.

## Offene Punkte und Annahmen
- Annahme: Beteiligte sind die Pools Kunde, Prüfdienstleister (Lanes Vertrieb, Labor, Buchhaltung) und IT (Lane Laborsystem LIMS); das ERP wird als Systemmerkmal der Rechnungsaufgabe geführt, nicht als eigener Pool.
- Annahme: Das Labor teilt dem Kunden bei der Einplanung den Prüftermin mit; diese Nachricht ist in den Stichpunkten nicht ausdrücklich genannt.
- Annahme: Das Laborsystem erhält die Messdaten nach der Prüfung und stellt den Berichtsentwurf dem Labor bereit; eine fachliche Freigabe des Entwurfs wird nicht gesondert modelliert.
- Annahme: Die Rechnung wird parallel zur Berichterstellung ausgelöst, sobald die Prüfung durchgeführt ist.
- Nicht modelliert, wie vorgegeben: Nachbesserung durch den Kunden nach einem Prüfbericht mit Abweichungen.
- Nicht modelliert: Zahlungseingang, Mahnwesen sowie Ablehnung des Angebots durch den Kunden.

## Prozess-JSON
```json
{
  "format": "prozess-json/1",
  "name": "Prüfauftrag abwickeln",
  "zusammenfassung": "Der Prozess beschreibt die Abwicklung eines Prüfauftrags beim Prüfdienstleister, von der Anfrage des Kunden über Angebot, Beauftragung, Prüfung und Berichterstattung bis zur Rechnungsstellung. Beteiligt sind der Kunde, der Prüfdienstleister mit Vertrieb, Labor und Buchhaltung sowie die IT mit dem Laborsystem (LIMS).",
  "pools": [
    { "id": "kunde", "name": "Kunde", "lanes": [ { "id": "auftraggeber", "name": "Auftraggeber" } ] },
    { "id": "pruefdienstleister", "name": "Prüfdienstleister", "lanes": [
      { "id": "vertrieb", "name": "Vertrieb" },
      { "id": "labor", "name": "Labor" },
      { "id": "buchhaltung", "name": "Buchhaltung" }
    ] },
    { "id": "it", "name": "IT", "lanes": [ { "id": "lims", "name": "Laborsystem (LIMS)" } ] }
  ],
  "schritte": [
    { "id": "k_start", "typ": "start", "name": "Prüfung benötigt", "lane": "auftraggeber", "weiter": ["k_anfrage"] },
    { "id": "k_anfrage", "typ": "aufgabe", "name": "Prüfung anfragen", "lane": "auftraggeber",
      "beschreibung": "Der Kunde fragt die Prüfung für ein Produkt beim Prüfdienstleister an.",
      "merkmale": { "Ergebnis": "Prüfanfrage" },
      "weiter": ["k_angebot_ein"] },
    { "id": "k_angebot_ein", "typ": "zwischenereignis", "name": "Angebot eingegangen", "lane": "auftraggeber", "weiter": ["k_beauftragen"] },
    { "id": "k_beauftragen", "typ": "aufgabe", "name": "Prüfung beauftragen", "lane": "auftraggeber",
      "beschreibung": "Der Kunde nimmt das Angebot an und erteilt dem Prüfdienstleister den Prüfauftrag.",
      "merkmale": { "Eingabe": "Angebot", "Ergebnis": "Prüfauftrag" },
      "weiter": ["k_termin_ein"] },
    { "id": "k_termin_ein", "typ": "zwischenereignis", "name": "Prüftermin mitgeteilt", "lane": "auftraggeber", "weiter": ["k_muster"] },
    { "id": "k_muster", "typ": "aufgabe", "name": "Prüfmuster senden", "lane": "auftraggeber",
      "beschreibung": "Der Kunde schickt das Prüfmuster zum vereinbarten Termin an das Labor des Prüfdienstleisters.",
      "merkmale": { "Ergebnis": "Versandtes Prüfmuster" },
      "weiter": ["k_split"] },
    { "id": "k_split", "typ": "parallel", "name": "Parallele Eingänge", "lane": "auftraggeber", "weiter": ["k_bericht_ein", "k_rechnung_ein"] },
    { "id": "k_bericht_ein", "typ": "zwischenereignis", "name": "Prüfbericht eingegangen", "lane": "auftraggeber", "weiter": ["k_join"] },
    { "id": "k_rechnung_ein", "typ": "zwischenereignis", "name": "Rechnung eingegangen", "lane": "auftraggeber", "weiter": ["k_join"] },
    { "id": "k_join", "typ": "parallel", "name": "Eingänge zusammenführen", "lane": "auftraggeber", "weiter": ["k_ende"] },
    { "id": "k_ende", "typ": "ende", "name": "Prüfergebnis und Rechnung erhalten", "lane": "auftraggeber" },

    { "id": "o_start", "typ": "start", "name": "Prüfanfrage eingegangen", "lane": "vertrieb", "weiter": ["o_angebot"] },
    { "id": "o_angebot", "typ": "aufgabe", "name": "Angebot erstellen", "lane": "vertrieb",
      "beschreibung": "Der Vertrieb erstellt auf Basis der Prüfanfrage ein Angebot und übermittelt es dem Kunden.",
      "merkmale": { "Eingabe": "Prüfanfrage", "Ergebnis": "Angebot" },
      "weiter": ["o_auftrag_ein"] },
    { "id": "o_auftrag_ein", "typ": "zwischenereignis", "name": "Prüfauftrag eingegangen", "lane": "vertrieb", "weiter": ["o_einplanen"] },
    { "id": "o_einplanen", "typ": "aufgabe", "name": "Prüfung einplanen", "lane": "labor",
      "beschreibung": "Das Labor plant die Prüfung in die Laborkapazität ein und teilt dem Kunden den Prüftermin mit.",
      "merkmale": { "Eingabe": "Prüfauftrag", "Ergebnis": "Prüftermin" },
      "weiter": ["o_muster_ein"] },
    { "id": "o_muster_ein", "typ": "zwischenereignis", "name": "Prüfmuster eingegangen", "lane": "labor", "weiter": ["o_pruefen"] },
    { "id": "o_pruefen", "typ": "aufgabe", "name": "Prüfung durchführen", "lane": "labor",
      "beschreibung": "Das Labor prüft das Muster und übergibt die erfassten Messdaten an das Laborsystem.",
      "merkmale": { "Eingabe": "Prüfmuster", "Ergebnis": "Messdaten" },
      "weiter": ["o_split"] },
    { "id": "o_split", "typ": "parallel", "name": "Bericht und Rechnung parallel", "lane": "labor", "weiter": ["o_entwurf_ein", "o_rechnung"] },
    { "id": "o_entwurf_ein", "typ": "zwischenereignis", "name": "Berichtsentwurf bereitgestellt", "lane": "labor", "weiter": ["o_ok"] },
    { "id": "o_ok", "typ": "entscheidung", "name": "Prüfung bestanden?", "lane": "labor",
      "weiter": [ { "zu": "o_ok_bericht", "bedingung": "ja" }, { "zu": "o_abw_bericht", "bedingung": "nein" } ] },
    { "id": "o_ok_bericht", "typ": "aufgabe", "name": "Prüfbericht und Zertifikat versenden", "lane": "labor",
      "beschreibung": "Das Labor stellt den Prüfbericht fertig und versendet ihn zusammen mit dem Zertifikat an den Kunden.",
      "merkmale": { "Eingabe": "Berichtsentwurf", "Ergebnis": "Prüfbericht und Zertifikat" },
      "weiter": ["o_merge"] },
    { "id": "o_abw_bericht", "typ": "aufgabe", "name": "Prüfbericht mit Abweichungen versenden", "lane": "labor",
      "beschreibung": "Das Labor stellt den Prüfbericht mit den festgestellten Abweichungen fertig und versendet ihn an den Kunden.",
      "merkmale": { "Eingabe": "Berichtsentwurf", "Ergebnis": "Prüfbericht mit Abweichungen" },
      "weiter": ["o_merge"] },
    { "id": "o_merge", "typ": "entscheidung", "name": "Berichtspfade zusammenführen", "lane": "labor", "weiter": ["o_join"] },
    { "id": "o_rechnung", "typ": "aufgabe", "name": "Rechnung erstellen und versenden", "lane": "buchhaltung",
      "beschreibung": "Die Buchhaltung erstellt die Rechnung zum Prüfauftrag im ERP und sendet sie an den Kunden.",
      "merkmale": { "System": "ERP", "Ergebnis": "Rechnung" },
      "weiter": ["o_join"] },
    { "id": "o_join", "typ": "parallel", "name": "Bericht und Rechnung zusammenführen", "lane": "labor", "weiter": ["o_ende"] },
    { "id": "o_ende", "typ": "ende", "name": "Prüfauftrag abgewickelt", "lane": "labor" },

    { "id": "i_start", "typ": "start", "name": "Messdaten übermittelt", "lane": "lims", "weiter": ["i_entwurf"] },
    { "id": "i_entwurf", "typ": "aufgabe", "name": "Berichtsentwurf erzeugen", "lane": "lims",
      "beschreibung": "Das Laborsystem erzeugt den Berichtsentwurf automatisch aus den übermittelten Messdaten und stellt ihn dem Labor bereit.",
      "merkmale": { "System": "LIMS", "Eingabe": "Messdaten", "Ergebnis": "Berichtsentwurf" },
      "weiter": ["i_ende"] },
    { "id": "i_ende", "typ": "ende", "name": "Berichtsentwurf erzeugt", "lane": "lims" }
  ],
  "nachrichten": [
    { "von": "k_anfrage", "nach": "o_start", "name": "Prüfanfrage" },
    { "von": "o_angebot", "nach": "k_angebot_ein", "name": "Angebot" },
    { "von": "k_beauftragen", "nach": "o_auftrag_ein", "name": "Prüfauftrag" },
    { "von": "o_einplanen", "nach": "k_termin_ein", "name": "Prüftermin" },
    { "von": "k_muster", "nach": "o_muster_ein", "name": "Prüfmuster" },
    { "von": "o_pruefen", "nach": "i_start", "name": "Messdaten" },
    { "von": "i_entwurf", "nach": "o_entwurf_ein", "name": "Berichtsentwurf" },
    { "von": "o_ok_bericht", "nach": "k_bericht_ein", "name": "Prüfbericht und Zertifikat" },
    { "von": "o_abw_bericht", "nach": "k_bericht_ein", "name": "Prüfbericht mit Abweichungen" },
    { "von": "o_rechnung", "nach": "k_rechnung_ein", "name": "Rechnung" }
  ]
}
```
