# Änderungen

## 0.2.3 – 02.01.2027

- Behoben: Die letzten Werte und die schon verschickten Meldungen wurden nur beim sauberen Beenden von Home Assistant gespeichert. Nach einem Stromausfall konnten Meldungen doppelt kommen. Jetzt fehlen höchstens die letzten 5 Minuten.

## 0.2.2 – 31.12.2026

- Karte und Dashboard zeigen immer den letzten Wert, auch wenn der Sensor lange nichts Neues gemeldet hat. Bisher stand nach 24 Stunden nur noch ein Strich da, bei „Draußen“ schon nach 12 Stunden.
- Fällt nur der Außensensor aus, bleiben die Werte der Räume stehen.
- Lüftungsempfehlung und Schimmelwarnung rechnen weiterhin nicht mit Raumwerten, die älter als 24 Stunden sind.

## 0.2.1 – 27.12.2026

- Behoben: In der iPhone-App verschwand der Kopf mit Titel und Menüknopf beim Scrollen hinter der Statusleiste. Er bleibt jetzt darunter stehen.

## 0.2.0 – 25.12.2026

- Neue Karte fürs Dashboard „Raumklima: Räume“: Temperatur und Feuchte je Raum als zwei Kacheln, im Aussehen der normalen Karten von Home Assistant.
- Räume, die gelüftet werden sollen oder zu feucht sind, stehen oben und sind farbig, mit der empfohlenen Dauer.
- Im Editor der Karte wählst du die Räume und ihre Reihenfolge, ob dringende Räume nach oben rücken und ob „Draußen“ dabei ist.

## 0.1.3 – 22.12.2026

- Meldet ein Raumsensor 24 Stunden lang nichts, zeigt der Raum „Keine Daten“ mit dem Hinweis auf Batterie und Verbindung. Bisher rechnete er unbegrenzt mit dem alten Wert und konnte so vor Schimmel warnen, obwohl nur der Sensor ausgefallen war. Kürzere Ausfälle überbrückt der letzte Wert wie bisher.

## 0.1.2 – 22.12.2026

- Die Diagnose-Datei reicht jetzt für eine Fehlersuche ohne Rückfragen.
- Dazu gehören jetzt: alle eigenen und gewählten Entitäten mit Werten, der Verlauf der letzten 48 Stunden, Tageswerte der letzten 14 Tage, Automationen, die diese Entitäten benutzen, und Warnungen und Fehler aus dem Protokoll von Home Assistant.
- Gewählte Entitäten, die es nicht mehr gibt, stehen mit ähnlich heißenden Vorschlägen darin.
- Die Datei lässt sich auch herunterladen, wenn die Einrichtung gerade scheitert. Adressen, Zugangsdaten und Standort sind geschwärzt.

## 0.1.1 – 22.12.2026

- Verlauf: Ein Tipp zeigt die Werte und lässt sie stehen, waagrecht wischen verschiebt, ein zweiter Tipp schließt. Bisher verschwanden sie beim Loslassen.
- Kritische Stunden pro Tag: Ein Tipp auf einen Tag zeigt die Stunden darunter. Den Raum öffnet jetzt der Tipp auf seinen Namen.

## 0.1.0 – 17.12.2026

- Neues Aussehen im Design „Anthrazit & Gold“, passend zu den anderen Integrationen: warmes Dunkelgrau mit Gold, runde Karten, Kopfzeile aus Glas. Ist Home Assistant hell eingestellt, wird auch das Dashboard hell.
- Ein plastisches Fenster zeigt oben und an jedem Raum, was zu tun ist: offen zum Lüften, zu, beschlagen bei zu viel Feuchte, mit Flecken in der Ecke, wenn Schimmel droht.
- Im Verlauf ist der Raum gold, die kälteste Ecke blau, draußen grau.

## 0.1.0b2 – 16.12.2026

- Meldet ein Raumsensor länger nichts Neues oder gilt er als nicht verfügbar, rechnet Raumklima mit seinem letzten Wert weiter, statt „Keine aktuellen Werte“ zu zeigen.
- Ist der letzte Wert älter als 12 Stunden, steht im Dashboard, von wann er ist.
- Fehlen Werte, steht dabei, ob es am Raum- oder am Außensensor liegt.
- Die Diagnose enthält den Zustand der verwendeten Sensoren.

## 0.1.0b1 – 16.12.2026

Erste Beta zum Ausprobieren.

- Vergleicht je Raum die absolute Feuchte drinnen und draußen und sagt, wann und wie lange Lüften hilft.
- Schätzt die Feuchte an der kältesten Ecke und warnt in drei Stufen, bevor Schimmel entstehen kann.
- Räume lassen sich jederzeit hinzufügen, je Raum mit eigener Außenwand.
- Dashboard in der Seitenleiste mit Raumkarten, Verlauf über 24 Stunden, 7 und 30 Tage und Kalender der kritischen Stunden. Es füllt sich sofort aus der vorhandenen Statistik deiner Sensoren.
- Gebündelte Meldungen mit Ruhezeit, Mindestabstand und auf Wunsch nur, wenn jemand zu Hause ist.
- Sensoren je Raum für eigene Automationen.
