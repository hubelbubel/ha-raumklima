"""Konstanten der Integration."""

from __future__ import annotations

from datetime import timedelta
from typing import Final

from .klima import MAX_ALTER

DOMAIN: Final = "raumklima"
VERSION: Final = "0.2.0"
SCAN_INTERVAL: Final = timedelta(minutes=1)

SUBENTRY_RAUM: Final = "raum"

CONF_AUSSEN_T: Final = "aussen_temperatur"
CONF_AUSSEN_RF: Final = "aussen_feuchte"
CONF_INNEN_T: Final = "temperatur"
CONF_INNEN_RF: Final = "feuchte"
CONF_DAEMMUNG: Final = "daemmung"
CONF_KORREKTUR: Final = "korrektur"
CONF_EMPFAENGER: Final = "empfaenger"
CONF_PERSONEN: Final = "personen"
CONF_RUHE_AB: Final = "ruhe_ab"
CONF_RUHE_BIS: Final = "ruhe_bis"
CONF_ABSTAND: Final = "abstand"
CONF_GRENZE_ECKE: Final = "grenze_ecke"
CONF_GRENZE_RAUM: Final = "grenze_raum"
CONF_GRENZE_TROCKENER: Final = "grenze_trockener"

STANDARD: Final[dict[str, object]] = {
    CONF_EMPFAENGER: [],
    CONF_PERSONEN: [],
    CONF_RUHE_AB: "22:00:00",
    CONF_RUHE_BIS: "07:00:00",
    CONF_ABSTAND: 4,
    CONF_GRENZE_ECKE: 75,
    CONF_GRENZE_RAUM: 60,
    CONF_GRENZE_TROCKENER: 1.5,
}

# Ab diesem Alter zeigt das Panel, von wann ein Raumwert ist. Außenwerte zählen dann nicht mehr,
# denn das Wetter ändert sich.
VERALTET: Final = timedelta(hours=12)
AUSGEFALLEN: Final = MAX_ALTER  # ab hier gilt ein Raumsensor als ausgefallen
WARTEN: Final = timedelta(minutes=10)  # so lange muss die Lage bestehen, bevor gemeldet wird
KALENDER_TAGE: Final = 14
AUFHEBEN_TAGE: Final = 35

PANEL_URL: Final = "raumklima"
STATIC_URL: Final = "/raumklima_static"
