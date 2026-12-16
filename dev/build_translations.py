#!/usr/bin/env python3
"""Erzeugt strings.json, translations/de.json und translations/en.json aus einer Quelle.

Aufruf (im Hauptordner):  python dev/build_translations.py
Texte nur hier ändern; die JSON-Dateien sind generiert. Jeder Text ist (deutsch, englisch).
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

DOMAIN = "raumklima"
ROOT = Path(__file__).parents[1] / "custom_components" / DOMAIN

T = tuple[str, str]

Feld = tuple[T, T]  # (Beschriftung, Hilfetext)

AUSSEN: dict[str, Feld] = {
    "aussen_temperatur": (("Temperatur draußen", "Outdoor temperature"), ("Am besten ein Sensor im Schatten.", "Ideally a sensor in the shade.")),
    "aussen_feuchte": (("Luftfeuchtigkeit draußen", "Outdoor humidity"), ("Vom selben Gerät wie die Temperatur.", "From the same device as the temperature.")),
}
EMPFAENGER = ("Meldungen an", "Send notifications to")
RAUM: dict[str, Feld] = {
    "name": (("Name des Raums", "Room name"), ("So heißt der Raum im Dashboard und in Meldungen.", "Used in the dashboard and in notifications.")),
    "temperatur": (("Temperatur", "Temperature"), ("Sensor in diesem Raum.", "Sensor in this room.")),
    "feuchte": (("Luftfeuchtigkeit", "Humidity"), ("Vom selben Gerät wie die Temperatur.", "From the same device as the temperature.")),
    "daemmung": (("Außenwand", "Outside wall"), ("Entscheidet, wie kalt die kälteste Ecke geschätzt wird. Hat der Raum verschiedene Wände, zählt die schlechteste.", "Determines how cold the coldest corner is assumed to be. If walls differ, choose the worst one.")),
    "korrektur": (("Korrektur der Feuchte", "Humidity correction"), ("Nur nötig, wenn der Sensor bekanntermaßen falsch misst. Zeigt er 3 % zu viel, hier -3 eintragen.", "Only needed if the sensor is known to be off. If it reads 3 % too high, enter -3.")),
    "empfaenger": (EMPFAENGER, ("Nur ausfüllen, wenn dieser Raum an andere melden soll als eingestellt.", "Only if this room should notify someone else than configured.")),
}
OPTIONEN: dict[str, Feld] = {
    "empfaenger": (EMPFAENGER, ("Handys mit der Home-Assistant-App oder andere Benachrichtigungsdienste.", "Phones with the Home Assistant app or other notification services.")),
    "personen": (("Nur melden, wenn zu Hause", "Only notify when home"), ("Mindestens eine dieser Personen muss da sein. Leer: immer melden.", "At least one of these people must be home. Empty: always notify.")),
    "ruhe_ab": (("Ruhezeit ab", "Quiet hours from"), ("Meldungen warten bis zum Ende der Ruhezeit.", "Notifications wait until quiet hours end.")),
    "ruhe_bis": (("Ruhezeit bis", "Quiet hours until"), ("Gleiche Uhrzeit wie „ab“: keine Ruhezeit.", "Same time as “from”: no quiet hours.")),
    "abstand": (("Abstand zwischen Meldungen", "Time between notifications"), ("So lange wird derselbe Raum nicht erneut gemeldet. Wird es dringender, kommt die Meldung trotzdem.", "The same room is not reported again for this long, unless it becomes more urgent.")),
    "grenze_ecke": (("Lüften ab Feuchte in der Ecke", "Ventilate from corner humidity"), ("Geschätzte Feuchte an der kältesten Stelle. Schimmel kann ab 80 % wachsen.", "Estimated humidity at the coldest spot. Mold can grow from 80 %.")),
    "grenze_raum": (("Lüften ab Raumfeuchte", "Ventilate from room humidity"), ("Gemessene relative Feuchte im Raum.", "Measured relative humidity in the room.")),
    "grenze_trockener": (("Draußen mindestens trockener", "Outdoor air at least drier by"), ("Ist der Unterschied kleiner, bringt Lüften zu wenig.", "Below this difference, ventilating has little effect.")),
}
KEIN_WERT: T = ("Dieser Sensor liefert gerade keinen Wert.", "This sensor currently has no value.")


def formular(titel: T, felder: dict[str, Feld], text: T | None = None) -> dict[str, Any]:
    """Ein Schritt mit Beschriftungen und Hilfetexten."""
    schritt: dict[str, Any] = {"title": titel}
    if text:
        schritt["description"] = text
    return schritt | {
        "data": {k: v[0] for k, v in felder.items()},
        "data_description": {k: v[1] for k, v in felder.items()},
    }


TEXTE: dict[str, Any] = {
    "config": {
        "step": {
            "user": formular(("Außensensor", "Outdoor sensor"), AUSSEN, ("Danach fügst du deine Räume einzeln hinzu.", "Afterwards, add your rooms one by one.")),
            "reconfigure": formular(("Außensensor ändern", "Change outdoor sensor"), AUSSEN),
        },
        "error": {"kein_wert": KEIN_WERT},
        "abort": {
            "reconfigure_successful": ("Der Außensensor wurde geändert.", "The outdoor sensor was changed."),
            "single_instance_allowed": ("Raumklima ist schon eingerichtet. Neue Räume fügst du dort hinzu.", "Raumklima is already set up. Add new rooms there."),
        },
    },
    "config_subentries": {
        "raum": {
            "entry_type": ("Raum", "Room"),
            "initiate_flow": {"user": ("Raum hinzufügen", "Add room"), "reconfigure": ("Raum ändern", "Change room")},
            "step": {
                "user": formular(("Raum hinzufügen", "Add room"), RAUM),
                "reconfigure": formular(("Raum ändern", "Change room"), RAUM),
            },
            "error": {"kein_wert": KEIN_WERT, "name_vergeben": ("Diesen Raum gibt es schon.", "This room already exists.")},
            "abort": {"reconfigure_successful": ("Der Raum wurde geändert.", "The room was changed.")},
        }
    },
    "options": {"step": {"init": formular(("Meldungen und Grenzwerte", "Notifications and limits"), OPTIONEN)}},
    "selector": {
        "daemmung": {
            "options": {
                "ungedaemmt": ("Nicht gedämmt oder unsicher", "Not insulated or unsure"),
                "gedaemmt": ("Nachträglich gedämmt", "Insulated later"),
                "neubau": ("Neubau ab etwa 2010", "Built after about 2010"),
            }
        }
    },
    "device": {"zentrale": {"name": ("Raumklima", "Raumklima")}, "raum": {"name": ("Raumklima {name}", "Raumklima {name}")}},
    "entity": {
        "binary_sensor": {"lueften": {"name": ("Lüften", "Ventilate")}, "schimmel": {"name": ("Schimmelgefahr", "Mold risk")}},
        "button": {"testmeldung": {"name": ("Testmeldung senden", "Send test notification")}},
        "sensor": {
            "status": {
                "name": ("Status", "Status"),
                "state": {
                    "keine_daten": ("Keine Daten", "No data"),
                    "gut": ("Alles gut", "All good"),
                    "trocken": ("Zu trocken", "Too dry"),
                    "zulassen": ("Fenster zulassen", "Keep windows closed"),
                    "lueften": ("Lüften", "Ventilate"),
                    "feucht": ("Zu feucht", "Too humid"),
                    "schimmel_droht": ("Schimmel droht", "Mold imminent"),
                    "schimmelgefahr": ("Schimmelgefahr", "Mold risk"),
                },
            },
            "absolute_feuchte": {"name": ("Absolute Feuchte", "Absolute humidity")},
            "feuchte_ecke": {"name": ("Feuchte kälteste Ecke", "Coldest corner humidity")},
            "temperatur_ecke": {"name": ("Temperatur kälteste Ecke", "Coldest corner temperature")},
            "lueftungsdauer": {"name": ("Empfohlene Lüftungsdauer", "Recommended ventilation time")},
            "kritische_stunden": {"name": ("Kritische Stunden heute", "Critical hours today")},
            "kritische_tage": {"name": ("Kritische Tage in Folge", "Critical days in a row")},
            "aussen_absolut": {"name": ("Absolute Feuchte draußen", "Outdoor absolute humidity")},
        },
    },
    "exceptions": {
        "kein_empfaenger": {"message": ("Es ist kein Empfänger eingestellt.", "No recipient is configured.")},
        "nicht_zugestellt": {"message": ("Mindestens ein Empfänger war nicht erreichbar.", "At least one recipient could not be reached.")},
    },
}


def pick(value: Any, lang: int) -> Any:
    """Wählt aus (deutsch, englisch) rekursiv eine Sprache."""
    if isinstance(value, tuple):
        return value[lang]
    if isinstance(value, dict):
        return {k: pick(v, lang) for k, v in value.items()}
    return value


def build(lang: int) -> dict[str, Any]:
    """Alle Texte einer Sprache (0 deutsch, 1 englisch)."""
    texte: dict[str, Any] = pick(TEXTE, lang)
    return texte


def main() -> None:
    dump = lambda d: json.dumps(d, ensure_ascii=False, indent=2) + "\n"
    (ROOT / "translations").mkdir(exist_ok=True)
    (ROOT / "strings.json").write_text(dump(build(1)))
    (ROOT / "translations" / "en.json").write_text(dump(build(1)))
    (ROOT / "translations" / "de.json").write_text(dump(build(0)))


if __name__ == "__main__":
    main()
