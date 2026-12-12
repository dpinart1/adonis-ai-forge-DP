# Analyse: Wohngeld beantragen

## Fazit
Der Ablauf ist kurz und klar, hat aber zwei Hauptschwächen: Unvollständige Anträge werden erst in der Wohngeldstelle bemerkt und haben im Modell keinen Rückweg, und der Antragsteller erfährt nach dem Einreichen nichts. Zusätzlich wird die Einkommensprüfung des Fachverfahrens von Hand wiederholt. Vereinbart sind drei Maßnahmen, die ohne Änderung am Fachverfahren und ohne zusätzliches Personal auskommen.

## Bewertung
| Dimension | Urteil | Begründung |
|---|---|---|
| zeit | mittel | Die Übergabe an die Wohngeldstelle hat keine Frist; die Bearbeitung dauert nach Schätzung des Nutzers im Schnitt 6 Wochen bei etwa 300 Anträgen im Monat. |
| qualitaet | kritisch | Nach Angabe des Nutzers sind etwa 40 Prozent der Anträge unvollständig, und das fällt erst in der Prüfung der Wohngeldstelle auf. |
| kosten | mittel | Kosten sind nicht bekannt; die Einschätzung beruht darauf, dass die Einkommensprüfung von Hand wiederholt wird und Nachforderungen anfallen. |
| risiko | mittel | Für unvollständige Anträge ist im Modell kein Weg vorgesehen; Zuständigkeiten sind sonst klar, und eine Stichprobenprüfung besteht nach Angabe des Nutzers außerhalb des Prozesses. |
| digitalisierung | mittel | Antrag und Einkommensprüfung laufen digital, für die Schritte der Wohngeldstelle ist kein System genannt; der Versandweg des Bescheids ist nicht bekannt. |
| kunde | kritisch | Der Antragsteller erhält keine Eingangsbestätigung und wartet nach Angabe des Nutzers wochenlang ohne Nachricht, bis er anruft. |

## Befunde
1. **Antragsteller erfährt nach dem Einreichen nichts** (kunde, Schwere hoch, Grundlage nutzer; Schritte k_einreichen, k_ende): Nach dem Einreichen gibt es keine Eingangsbestätigung und keinen Zwischenstand. Nach Angabe des Nutzers erfahren Antragsteller wochenlang nichts und rufen an.
2. **Kein Rückweg für unvollständige Anträge** (risiko, Schwere hoch, Grundlage nutzer; Schritte ko_pruefen, ko_anspruch): Die Wohngeldstelle prüft die Vollständigkeit, aber die Entscheidung kennt nur ja und nein. Nach Angabe des Nutzers wird bei unvollständigen Anträgen per Brief nachgefordert; dieser Rückweg fehlt im Modell.
3. **Vollständigkeit wird erst in der Wohngeldstelle geprüft** (qualitaet, Schwere hoch, Grundlage nutzer; Schritte k_antrag, k_einreichen, ko_pruefen): Die Lücken entstehen beim Ausfüllen und Einreichen, werden aber erst in der Prüfung der Wohngeldstelle bemerkt. Nach Angabe des Nutzers sind etwa 40 Prozent der Anträge unvollständig.
4. **Einkommensprüfung wird von Hand wiederholt** (kosten, Schwere mittel, Grundlage nutzer; Schritte it_pruefen, ko_pruefen): Das Fachverfahren prüft die Einkommensgrenzen automatisch, und die Wohngeldstelle prüft sie noch einmal. Nach Angabe des Nutzers geschieht das, weil sie dem Ergebnis des Fachverfahrens nicht traut.
5. **Übergabe an die Wohngeldstelle ohne Frist** (zeit, Schwere mittel, Grundlage modell; Schritte it_weiterleiten, ko_start): Das Ergebnis der Vorprüfung geht ohne Frist und ohne erkennbaren Auslöser an die Wohngeldstelle; Anträge können dort zu Stapeln werden. Der Nutzer hat dazu nichts bestätigt.
6. **Schritte der Wohngeldstelle ohne genanntes System** (digitalisierung, Schwere niedrig, Grundlage modell; Schritte ko_pruefen, ko_bewilligen, ko_ablehnen, ko_bescheid): Für Prüfung, Bewilligung, Ablehnung und Bescheid ist kein System genannt, obwohl der Antrag digital eingeht. Der Nutzer hat dazu nichts bestätigt.
7. **Verzweigung der Vorprüfung ohne Wirkung auf den Ablauf** (kosten, Schwere niedrig, Grundlage modell; Schritte it_grenze, it_ergebnis_ok, it_ergebnis_nein): Beide Ergebnisse der Einkommensprüfung führen zum selben Folgeschritt; die Verzweigung ändert den Ablauf nicht. Der Nutzer hat dazu nichts bestätigt.

## Maßnahmen
- **Automatische Eingangsbestätigung** (zu b1; Wirkung mittel, Aufwand niedrig): Das Online-Portal versendet nach dem Einreichen automatisch eine Bestätigung mit Hinweis auf die übliche Bearbeitungsdauer.
- **Vollständigkeitsprüfung im Online-Portal vor dem Einreichen** (zu b2, b3; Wirkung hoch, Aufwand niedrig): Das Online-Portal prüft Pflichtfelder und Pflichtanhänge, bevor der Antrag eingereicht werden kann.
- **Einkommensprüfung des Fachverfahrens übernehmen** (zu b4; Wirkung mittel, Aufwand niedrig): Die Wohngeldstelle übernimmt das Ergebnis der Einkommensprüfung des Fachverfahrens und wiederholt sie nicht von Hand.

## Offene Fragen
- Statusabruf für Antragsteller: vom Nutzer jetzt nicht entschieden.
- Kosten je Antrag sind nicht bekannt und nicht erhoben.
- Die Bearbeitungsdauer von im Schnitt 6 Wochen und die rund 300 Anträge im Monat sind Schätzungen bzw. Angaben des Nutzers und nicht aus Daten belegt.
- Warum erfahren Antragsteller nach dem Einreichen nichts? Die Ursache ist dem Nutzer nicht bekannt.
- Warum sind etwa 40 Prozent der Anträge unvollständig? Die Ursache ist dem Nutzer nicht bekannt.
- Ist die erneute Einkommensprüfung vorgeschrieben oder Gewohnheit? Der Nutzer nennt als Grund fehlendes Vertrauen in das Ergebnis des Fachverfahrens.
- Der Rückweg Nachforderung per Brief bleibt im Ist- und im Soll-Prozess nicht abgebildet; die Vollständigkeitsprüfung im Portal soll ihn seltener nötig machen.
- Wortlaut der Eingangsbestätigung und die genannte übliche Bearbeitungsdauer sind noch festzulegen.
- Befunde b5, b6 und b7 sind am Ablauf abgelesen und vom Nutzer nicht bestätigt; Maßnahmen dazu sind nicht vereinbart.
- Auf welchem Weg wird der Bescheid versendet (Post, Portal)? Im Ablauf nicht angegeben.

## Analyse-JSON
```json
{
  "format": "analyse-json/1",
  "prozess": "Wohngeld beantragen",
  "fazit": "Der Ablauf ist kurz und klar, hat aber zwei Hauptschwächen: Unvollständige Anträge werden erst in der Wohngeldstelle bemerkt und haben im Modell keinen Rückweg, und der Antragsteller erfährt nach dem Einreichen nichts. Zusätzlich wird die Einkommensprüfung des Fachverfahrens von Hand wiederholt. Vereinbart sind drei Maßnahmen, die ohne Änderung am Fachverfahren und ohne zusätzliches Personal auskommen.",
  "bewertung": [
    {
      "dimension": "zeit",
      "urteil": "mittel",
      "begruendung": "Die Übergabe an die Wohngeldstelle hat keine Frist; die Bearbeitung dauert nach Schätzung des Nutzers im Schnitt 6 Wochen bei etwa 300 Anträgen im Monat."
    },
    {
      "dimension": "qualitaet",
      "urteil": "kritisch",
      "begruendung": "Nach Angabe des Nutzers sind etwa 40 Prozent der Anträge unvollständig, und das fällt erst in der Prüfung der Wohngeldstelle auf."
    },
    {
      "dimension": "kosten",
      "urteil": "mittel",
      "begruendung": "Kosten sind nicht bekannt; die Einschätzung beruht darauf, dass die Einkommensprüfung von Hand wiederholt wird und Nachforderungen anfallen."
    },
    {
      "dimension": "risiko",
      "urteil": "mittel",
      "begruendung": "Für unvollständige Anträge ist im Modell kein Weg vorgesehen; Zuständigkeiten sind sonst klar, und eine Stichprobenprüfung besteht nach Angabe des Nutzers außerhalb des Prozesses."
    },
    {
      "dimension": "digitalisierung",
      "urteil": "mittel",
      "begruendung": "Antrag und Einkommensprüfung laufen digital, für die Schritte der Wohngeldstelle ist kein System genannt; der Versandweg des Bescheids ist nicht bekannt."
    },
    {
      "dimension": "kunde",
      "urteil": "kritisch",
      "begruendung": "Der Antragsteller erhält keine Eingangsbestätigung und wartet nach Angabe des Nutzers wochenlang ohne Nachricht, bis er anruft."
    }
  ],
  "befunde": [
    {
      "id": "b1",
      "dimension": "kunde",
      "titel": "Antragsteller erfährt nach dem Einreichen nichts",
      "beschreibung": "Nach dem Einreichen gibt es keine Eingangsbestätigung und keinen Zwischenstand. Nach Angabe des Nutzers erfahren Antragsteller wochenlang nichts und rufen an.",
      "schritte": [
        "k_einreichen",
        "k_ende"
      ],
      "schwere": "hoch",
      "grundlage": "nutzer"
    },
    {
      "id": "b2",
      "dimension": "risiko",
      "titel": "Kein Rückweg für unvollständige Anträge",
      "beschreibung": "Die Wohngeldstelle prüft die Vollständigkeit, aber die Entscheidung kennt nur ja und nein. Nach Angabe des Nutzers wird bei unvollständigen Anträgen per Brief nachgefordert; dieser Rückweg fehlt im Modell.",
      "schritte": [
        "ko_pruefen",
        "ko_anspruch"
      ],
      "schwere": "hoch",
      "grundlage": "nutzer"
    },
    {
      "id": "b3",
      "dimension": "qualitaet",
      "titel": "Vollständigkeit wird erst in der Wohngeldstelle geprüft",
      "beschreibung": "Die Lücken entstehen beim Ausfüllen und Einreichen, werden aber erst in der Prüfung der Wohngeldstelle bemerkt. Nach Angabe des Nutzers sind etwa 40 Prozent der Anträge unvollständig.",
      "schritte": [
        "k_antrag",
        "k_einreichen",
        "ko_pruefen"
      ],
      "schwere": "hoch",
      "grundlage": "nutzer"
    },
    {
      "id": "b4",
      "dimension": "kosten",
      "titel": "Einkommensprüfung wird von Hand wiederholt",
      "beschreibung": "Das Fachverfahren prüft die Einkommensgrenzen automatisch, und die Wohngeldstelle prüft sie noch einmal. Nach Angabe des Nutzers geschieht das, weil sie dem Ergebnis des Fachverfahrens nicht traut.",
      "schritte": [
        "it_pruefen",
        "ko_pruefen"
      ],
      "schwere": "mittel",
      "grundlage": "nutzer"
    },
    {
      "id": "b5",
      "dimension": "zeit",
      "titel": "Übergabe an die Wohngeldstelle ohne Frist",
      "beschreibung": "Das Ergebnis der Vorprüfung geht ohne Frist und ohne erkennbaren Auslöser an die Wohngeldstelle; Anträge können dort zu Stapeln werden. Der Nutzer hat dazu nichts bestätigt.",
      "schritte": [
        "it_weiterleiten",
        "ko_start"
      ],
      "schwere": "mittel",
      "grundlage": "modell"
    },
    {
      "id": "b6",
      "dimension": "digitalisierung",
      "titel": "Schritte der Wohngeldstelle ohne genanntes System",
      "beschreibung": "Für Prüfung, Bewilligung, Ablehnung und Bescheid ist kein System genannt, obwohl der Antrag digital eingeht. Der Nutzer hat dazu nichts bestätigt.",
      "schritte": [
        "ko_pruefen",
        "ko_bewilligen",
        "ko_ablehnen",
        "ko_bescheid"
      ],
      "schwere": "niedrig",
      "grundlage": "modell"
    },
    {
      "id": "b7",
      "dimension": "kosten",
      "titel": "Verzweigung der Vorprüfung ohne Wirkung auf den Ablauf",
      "beschreibung": "Beide Ergebnisse der Einkommensprüfung führen zum selben Folgeschritt; die Verzweigung ändert den Ablauf nicht. Der Nutzer hat dazu nichts bestätigt.",
      "schritte": [
        "it_grenze",
        "it_ergebnis_ok",
        "it_ergebnis_nein"
      ],
      "schwere": "niedrig",
      "grundlage": "modell"
    }
  ],
  "massnahmen": [
    {
      "id": "m1",
      "titel": "Automatische Eingangsbestätigung",
      "beschreibung": "Das Online-Portal versendet nach dem Einreichen automatisch eine Bestätigung mit Hinweis auf die übliche Bearbeitungsdauer.",
      "befunde": [
        "b1"
      ],
      "wirkung": "mittel",
      "aufwand": "niedrig"
    },
    {
      "id": "m2",
      "titel": "Vollständigkeitsprüfung im Online-Portal vor dem Einreichen",
      "beschreibung": "Das Online-Portal prüft Pflichtfelder und Pflichtanhänge, bevor der Antrag eingereicht werden kann.",
      "befunde": [
        "b2",
        "b3"
      ],
      "wirkung": "hoch",
      "aufwand": "niedrig"
    },
    {
      "id": "m3",
      "titel": "Einkommensprüfung des Fachverfahrens übernehmen",
      "beschreibung": "Die Wohngeldstelle übernimmt das Ergebnis der Einkommensprüfung des Fachverfahrens und wiederholt sie nicht von Hand.",
      "befunde": [
        "b4"
      ],
      "wirkung": "mittel",
      "aufwand": "niedrig"
    }
  ],
  "offen": [
    "Statusabruf für Antragsteller: vom Nutzer jetzt nicht entschieden.",
    "Kosten je Antrag sind nicht bekannt und nicht erhoben.",
    "Die Bearbeitungsdauer von im Schnitt 6 Wochen und die rund 300 Anträge im Monat sind Schätzungen bzw. Angaben des Nutzers und nicht aus Daten belegt.",
    "Warum erfahren Antragsteller nach dem Einreichen nichts? Die Ursache ist dem Nutzer nicht bekannt.",
    "Warum sind etwa 40 Prozent der Anträge unvollständig? Die Ursache ist dem Nutzer nicht bekannt.",
    "Ist die erneute Einkommensprüfung vorgeschrieben oder Gewohnheit? Der Nutzer nennt als Grund fehlendes Vertrauen in das Ergebnis des Fachverfahrens.",
    "Der Rückweg Nachforderung per Brief bleibt im Ist- und im Soll-Prozess nicht abgebildet; die Vollständigkeitsprüfung im Portal soll ihn seltener nötig machen.",
    "Wortlaut der Eingangsbestätigung und die genannte übliche Bearbeitungsdauer sind noch festzulegen.",
    "Befunde b5, b6 und b7 sind am Ablauf abgelesen und vom Nutzer nicht bestätigt; Maßnahmen dazu sind nicht vereinbart.",
    "Auf welchem Weg wird der Bescheid versendet (Post, Portal)? Im Ablauf nicht angegeben."
  ],
  "soll": {
    "format": "prozess-json/1",
    "name": "Wohngeld beantragen (Soll)",
    "zusammenfassung": "Der Antragsteller beantragt Wohngeld bei der zuständigen Kommune über das Online-Portal. Das Fachverfahren prüft die Einkommensgrenzen automatisch vor, die Wohngeldstelle entscheidet über den Anspruch und versendet den Bescheid. Soll: Vollständigkeitsprüfung im Online-Portal vor dem Einreichen, automatische Eingangsbestätigung, keine Wiederholung der Einkommensprüfung durch die Wohngeldstelle.",
    "pools": [
      {
        "id": "kunde",
        "name": "Kunde",
        "lanes": [
          {
            "id": "antragsteller",
            "name": "Antragsteller"
          }
        ]
      },
      {
        "id": "it",
        "name": "IT",
        "lanes": [
          {
            "id": "online_portal",
            "name": "Online-Portal"
          },
          {
            "id": "fachverfahren",
            "name": "Fachverfahren"
          }
        ]
      },
      {
        "id": "kommune",
        "name": "Kommune",
        "lanes": [
          {
            "id": "sachbearbeitung",
            "name": "Wohngeldstelle"
          }
        ]
      }
    ],
    "schritte": [
      {
        "id": "k_start",
        "typ": "start",
        "name": "Wohngeld benötigt",
        "lane": "antragsteller",
        "weiter": [
          "k_antrag"
        ]
      },
      {
        "id": "k_antrag",
        "typ": "aufgabe",
        "name": "Antrag ausfüllen",
        "lane": "antragsteller",
        "beschreibung": "Der Antragsteller füllt den Wohngeldantrag im Online-Portal aus.",
        "merkmale": {
          "System": "Online-Portal"
        },
        "weiter": [
          "k_vollst"
        ]
      },
      {
        "id": "k_vollst",
        "typ": "aufgabe",
        "name": "Antrag auf Vollständigkeit prüfen",
        "lane": "antragsteller",
        "beschreibung": "Das Online-Portal prüft vor dem Einreichen automatisch, ob alle Pflichtfelder ausgefüllt und alle Pflichtanhänge beigefügt sind.",
        "merkmale": {
          "System": "Online-Portal"
        },
        "weiter": [
          "k_vollst_ok"
        ]
      },
      {
        "id": "k_vollst_ok",
        "typ": "entscheidung",
        "name": "Antrag vollständig?",
        "lane": "antragsteller",
        "weiter": [
          {
            "zu": "k_einreichen",
            "bedingung": "ja"
          },
          {
            "zu": "k_antrag",
            "bedingung": "nein"
          }
        ]
      },
      {
        "id": "k_bestaetigung_start",
        "typ": "start",
        "name": "Eingangsbestätigung eingegangen",
        "lane": "antragsteller",
        "weiter": [
          "k_bestaetigung_ende"
        ]
      },
      {
        "id": "k_bestaetigung_ende",
        "typ": "ende",
        "name": "Eingangsbestätigung erhalten",
        "lane": "antragsteller"
      },
      {
        "id": "k_einreichen",
        "typ": "aufgabe",
        "name": "Antrag einreichen",
        "lane": "antragsteller",
        "beschreibung": "Der Antragsteller reicht den ausgefüllten Antrag über das Online-Portal ein.",
        "merkmale": {
          "System": "Online-Portal",
          "Ergebnis": "Eingereichter Antrag"
        },
        "weiter": [
          "k_ende"
        ]
      },
      {
        "id": "k_ende",
        "typ": "ende",
        "name": "Antrag eingereicht",
        "lane": "antragsteller"
      },
      {
        "id": "k_bescheid_start",
        "typ": "start",
        "name": "Bescheid eingegangen",
        "lane": "antragsteller",
        "weiter": [
          "k_bescheid_lesen"
        ]
      },
      {
        "id": "k_bescheid_lesen",
        "typ": "aufgabe",
        "name": "Bescheid lesen",
        "lane": "antragsteller",
        "beschreibung": "Der Antragsteller nimmt den Wohngeldbescheid zur Kenntnis.",
        "weiter": [
          "k_ende_bescheid"
        ]
      },
      {
        "id": "k_ende_bescheid",
        "typ": "ende",
        "name": "Bescheid gelesen",
        "lane": "antragsteller"
      },
      {
        "id": "it_start",
        "typ": "start",
        "name": "Antrag eingegangen",
        "lane": "online_portal",
        "weiter": [
          "it_bestaetigung"
        ]
      },
      {
        "id": "it_bestaetigung",
        "typ": "aufgabe",
        "name": "Eingangsbestätigung versenden",
        "lane": "online_portal",
        "beschreibung": "Das Online-Portal versendet nach Eingang des Antrags automatisch eine Bestätigung an den Antragsteller, mit Hinweis auf die übliche Bearbeitungsdauer.",
        "merkmale": {
          "System": "Online-Portal"
        },
        "weiter": [
          "it_pruefen"
        ]
      },
      {
        "id": "it_pruefen",
        "typ": "aufgabe",
        "name": "Einkommensgrenzen prüfen",
        "lane": "fachverfahren",
        "beschreibung": "Das Fachverfahren prüft die im Antrag angegebenen Einkommensdaten automatisch gegen die Einkommensgrenzen.",
        "merkmale": {
          "System": "Fachverfahren Wohngeld"
        },
        "weiter": [
          "it_grenze"
        ]
      },
      {
        "id": "it_grenze",
        "typ": "entscheidung",
        "name": "Einkommensgrenze eingehalten?",
        "lane": "fachverfahren",
        "weiter": [
          {
            "zu": "it_ergebnis_ok",
            "bedingung": "ja"
          },
          {
            "zu": "it_ergebnis_nein",
            "bedingung": "nein"
          }
        ]
      },
      {
        "id": "it_ergebnis_ok",
        "typ": "aufgabe",
        "name": "Vorprüfung positiv festhalten",
        "lane": "fachverfahren",
        "beschreibung": "Das Fachverfahren hält fest, dass die Einkommensgrenze eingehalten ist.",
        "weiter": [
          "it_weiterleiten"
        ]
      },
      {
        "id": "it_ergebnis_nein",
        "typ": "aufgabe",
        "name": "Vorprüfung negativ festhalten",
        "lane": "fachverfahren",
        "beschreibung": "Das Fachverfahren hält fest, dass die Einkommensgrenze überschritten ist.",
        "weiter": [
          "it_weiterleiten"
        ]
      },
      {
        "id": "it_weiterleiten",
        "typ": "aufgabe",
        "name": "Ergebnis an Wohngeldstelle übergeben",
        "lane": "fachverfahren",
        "beschreibung": "Das Fachverfahren übergibt den Antrag mit dem Ergebnis der Vorprüfung an die Wohngeldstelle.",
        "weiter": [
          "it_ende"
        ]
      },
      {
        "id": "it_ende",
        "typ": "ende",
        "name": "Ergebnis übergeben",
        "lane": "fachverfahren"
      },
      {
        "id": "ko_start",
        "typ": "start",
        "name": "Vorprüfung eingegangen",
        "lane": "sachbearbeitung",
        "weiter": [
          "ko_pruefen"
        ]
      },
      {
        "id": "ko_pruefen",
        "typ": "aufgabe",
        "name": "Antrag und Unterlagen prüfen",
        "lane": "sachbearbeitung",
        "beschreibung": "Die Wohngeldstelle übernimmt das Ergebnis der Einkommensprüfung des Fachverfahrens ohne erneute Prüfung von Hand und prüft die Vollständigkeit des Antrags.",
        "weiter": [
          "ko_anspruch"
        ]
      },
      {
        "id": "ko_anspruch",
        "typ": "entscheidung",
        "name": "Anspruch gegeben?",
        "lane": "sachbearbeitung",
        "weiter": [
          {
            "zu": "ko_bewilligen",
            "bedingung": "ja"
          },
          {
            "zu": "ko_ablehnen",
            "bedingung": "nein"
          }
        ]
      },
      {
        "id": "ko_bewilligen",
        "typ": "aufgabe",
        "name": "Wohngeld bewilligen",
        "lane": "sachbearbeitung",
        "beschreibung": "Die Wohngeldstelle bewilligt den Anspruch auf Wohngeld.",
        "weiter": [
          "ko_bescheid"
        ]
      },
      {
        "id": "ko_ablehnen",
        "typ": "aufgabe",
        "name": "Wohngeld ablehnen",
        "lane": "sachbearbeitung",
        "beschreibung": "Die Wohngeldstelle lehnt den Antrag ab.",
        "weiter": [
          "ko_bescheid"
        ]
      },
      {
        "id": "ko_bescheid",
        "typ": "aufgabe",
        "name": "Bescheid versenden",
        "lane": "sachbearbeitung",
        "beschreibung": "Die Wohngeldstelle versendet den Wohngeldbescheid an den Antragsteller.",
        "weiter": [
          "ko_ende"
        ]
      },
      {
        "id": "ko_ende",
        "typ": "ende",
        "name": "Bescheid versendet",
        "lane": "sachbearbeitung"
      }
    ],
    "nachrichten": [
      {
        "von": "k_einreichen",
        "nach": "it_start",
        "name": "Antrag"
      },
      {
        "von": "it_weiterleiten",
        "nach": "ko_start",
        "name": "Vorprüfungsergebnis"
      },
      {
        "von": "ko_bescheid",
        "nach": "k_bescheid_start",
        "name": "Wohngeldbescheid"
      },
      {
        "von": "it_bestaetigung",
        "nach": "k_bestaetigung_start",
        "name": "Eingangsbestätigung"
      }
    ]
  }
}
```
