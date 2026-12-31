# Raumklima

> [!WARNING]
> **Nutzung auf eigene Gefahr.** Privates, inoffizielles Projekt. Für Probleme, Fehlfunktionen oder Schäden an Geräten, Anlagen, Gebäuden oder anderen Dingen, die durch die Nutzung entstehen, wird keine Haftung und keine Verantwortung übernommen. Es gilt die MIT-Lizenz ohne jede Gewährleistung (siehe `LICENSE`).

Integration für Home Assistant. Sie vergleicht die absolute Luftfeuchtigkeit in jedem Raum mit der draußen, empfiehlt, wann und wie lange du lüften sollst, und warnt, bevor Schimmel entstehen kann.

![Übersicht](docs/uebersicht.png)

## Was du brauchst

- Home Assistant ab 2026.10
- draußen einen Sensor für Temperatur und Luftfeuchtigkeit
- je Raum einen Sensor für Temperatur und Luftfeuchtigkeit (jeder Hersteller)

Fensterkontakte sind nicht nötig.

## Installieren

1. HACS → ⋮ → Benutzerdefinierte Repositories → `https://github.com/hubelbubel/ha-raumklima`, Typ „Integration“.
2. „Raumklima“ herunterladen. Für Beta-Versionen beim Repository „Beta-Versionen anzeigen“ einschalten.
3. Home Assistant neu starten.
4. Einstellungen → Geräte & Dienste → Integration hinzufügen → „Raumklima“ und den Außensensor wählen.
5. Dort für jeden Raum „Raum hinzufügen“.
6. Über das Zahnrad die Empfänger der Meldungen eintragen, dann mit dem Knopf „Testmeldung senden“ prüfen.

**Entfernen:** Integration unter Geräte & Dienste löschen, danach in HACS entfernen.

## Wann wird gelüftet?

Beides muss stimmen: Es ist nötig, und es hilft.

| Frage | Bedingung | einstellbar |
|---|---|---|
| Nötig? | Feuchte an der kältesten Ecke ab 75 % **oder** Raumfeuchte ab 60 % | 60–80 %, 45–75 % |
| Hilft es? | draußen mindestens 1,5 g/m³ trockener | 0,5–5 g/m³ |

Eine Empfehlung endet erst, wenn die Werte 3 Punkte unter die Schwelle fallen.

| Draußen | Empfohlene Dauer, Fenster ganz offen |
|---|---|
| unter 5 °C | 5 Minuten |
| 5–10 °C | 5 Minuten, bei weniger als 4 g/m³ Unterschied 10 |
| 10–15 °C | 10 Minuten, bei weniger als 4 g/m³ Unterschied 15 |
| ab 15 °C | 20 Minuten, bei weniger als 3 g/m³ Unterschied 30 |

## Schimmelwarnung

Schimmel kann entstehen, wenn die Oberfläche an fünf Tagen in Folge je mindestens 12 Stunden über 80 % Feuchte hat (DIN-Fachbericht 4108-8).

| Stufe | Bedingung | Meldung |
|---|---|---|
| Zu feucht | heute schon 3 Stunden über 80 % und noch immer | nach dem eingestellten Abstand |
| Schimmel droht | 2 bis 4 kritische Tage in Folge, Ecke noch über 77 % | höchstens einmal am Tag |
| Schimmelgefahr | 5 kritische Tage in Folge | höchstens einmal am Tag |

Die Temperatur der kältesten Ecke wird geschätzt: `außen + Faktor × (innen − außen)`, mit einer über etwa 12 Stunden geglätteten Außentemperatur.

| Außenwand | Faktor |
|---|---|
| Nicht gedämmt oder unsicher | 0,70 (Mindestwert nach DIN 4108-2) |
| Nachträglich gedämmt | 0,80 |
| Neubau ab etwa 2010 | 0,87 |

Hat ein Raum verschiedene Wände, zählt die schlechteste.

## Meldungen

Möglich ist alles, was in Home Assistant eine Benachrichtigungs-Entität (`notify.…`) hat, etwa Handys mit der App. Gemeldet wird erst, wenn die Lage 10 Minuten besteht. Mehrere Räume kommen in einer Meldung. Standard: Ruhezeit 22–7 Uhr, 4 Stunden Abstand je Raum.

## Karte fürs Dashboard

Dashboard bearbeiten → Karte hinzufügen → „Raumklima: Räume“. Je Raum zeigt sie zwei Kacheln (Temperatur, Feuchte) im Design des Dashboards. Ein Tipp öffnet den Sensor mit seinem Verlauf. In der Ansicht „Abschnitte“ füllt sie einen Abschnitt in voller Breite.

| Einstellung | YAML | Standard |
|---|---|---|
| Räume und ihre Reihenfolge | `raeume` (Liste, auch Namen) | alle |
| Räume zum Lüften nach oben | `lueften_oben` | an |
| Draußen anzeigen | `draussen` | an |

| Lage | Farbe | Hinweis |
|---|---|---|
| Lüften | gelb | „5 Min. lüften“ |
| Zu feucht | orange | „Zu feucht“, dazu die Dauer, wenn Lüften gerade hilft |
| Schimmel droht, Schimmelgefahr | rot | Stufe, dazu die Dauer, wenn Lüften gerade hilft |
| alles andere | wie die übrigen Karten | „Alter Wert“ nach über 12 Stunden ohne Meldung, „Keine Daten“, wenn es noch nie einen Wert gab |

Den letzten Wert zeigt die Karte immer, egal wie alt er ist, auch für „Draußen“. Die Feuchte enthält die Korrektur, die beim Raum eingestellt ist.

## Entitäten je Raum

| Entität | Zweck |
|---|---|
| Lüften (an/aus) | an, wenn Lüften nötig ist und hilft |
| Schimmelgefahr (an/aus) | an ab „Schimmel droht“ |
| Status, Empfohlene Lüftungsdauer | für eigene Anzeigen |
| Absolute Feuchte, Feuchte kälteste Ecke | für eigene Diagramme |
| Kritische Stunden heute, Kritische Tage in Folge | für eigene Warnungen |
| Temperatur kälteste Ecke | zunächst ausgeschaltet |

Beispiel: Ansage, wenn das Bad gelüftet werden soll.

```yaml
triggers:
  - trigger: state
    entity_id: binary_sensor.raumklima_bad_luften
    to: "on"
    for: "00:10:00"
actions:
  - action: tts.speak
    target:
      entity_id: tts.home_assistant_cloud
    data:
      media_player_entity_id: media_player.kueche
      message: "Bitte das Bad lüften."
```

## Grenzen

- Die Werte an der Ecke sind geschätzt. Hinter Schränken und an Wärmebrücken kann es kälter sein. Schimmel selbst erkennt die Integration nicht.
- „Zuletzt gelüftet“ ist aus dem Abfall der Feuchte geschätzt. Träge Sensoren übersehen kurze Lüftungen.
- Meldet ein Raumsensor nichts Neues oder ist er nicht verfügbar, bleibt sein letzter Wert sichtbar. Bewertet wird damit höchstens 24 Stunden lang. Es zählt der ältere der beiden Werte (Temperatur, Feuchte):

  | Letzte Meldung des Sensors | Was der Raum zeigt |
  |---|---|
  | bis 12 Stunden | Bewertung mit dem letzten Wert |
  | 12 bis 24 Stunden | dasselbe, dazu, von wann der Wert ist |
  | über 24 Stunden | letzter Wert mit Zeitangabe, Status „Keine Daten“, keine Warnung und keine Meldung, bis der Sensor wieder meldet |

  Als Meldung zählt auch ein unveränderter Wert, sofern der Sensor ihn erneut an Home Assistant schickt. Tage ohne Werte unterbrechen die Folge kritischer Tage.
- Fehlen dem Außensensor 12 Stunden lang Werte, gibt es keine Empfehlungen. Die letzten Werte bleiben sichtbar.
- Panel und Meldungen gibt es nur auf Deutsch.

## Fehlersuche

| Problem | Lösung |
|---|---|
| Keine Meldungen | Empfänger eintragen, „Testmeldung senden“ drücken, Ruhezeit prüfen |
| Verlauf leer | Der Sensor braucht eine Statistik (`state_class`) oder darf nicht vom Recorder ausgeschlossen sein |
| Werte wirken falsch | Gerät → Diagnose herunterladen und mitschicken |

## Diagnose

Die Diagnose-Datei (Einstellungen → Geräte & Dienste → Raumklima → ⋮ → Diagnose herunterladen) reicht für eine Fehlersuche ohne weitere Angaben:

| Inhalt | Umfang |
|---|---|
| Raumklima | Lage und Einstellungen aller Räume, Gedächtnis |
| Entitäten | eigene und gewählte mit Zustand, Attributen und Gerät; fehlende mit ähnlichen Namen |
| Verlauf | 48 Stunden, Zahlen als Viertelstunden-Mittel, höchstens 80 Entitäten |
| Statistik | Tageswerte der letzten 14 Tage |
| Automationen, Skripte | die eine dieser Entitäten benutzen, mit Konfiguration |
| Protokoll | Warnungen und Fehler seit dem Start von Home Assistant, höchstens 30 |

Geschwärzt sind IP- und MAC-Adressen, Zugangsdaten, E-Mail-Adressen und Standort; Handys und Personen ebenso. Vor dem Veröffentlichen, etwa in einem Issue, trotzdem durchsehen: Der Verlauf zeigt, wann jemand zu Hause war.

## Stand

Version 0.2.2. Bewertet wird jede Minute. Das Dashboard folgt dem gemeinsamen Design „Anthrazit & Gold“ der Integrationen: dunkel als Normalfall, hell, wenn Home Assistant hell eingestellt ist.
