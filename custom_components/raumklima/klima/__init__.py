"""Rechenkern: Feuchte, Wandtemperatur, Lüftungsbedarf, Schimmelstufen. Ohne Home Assistant."""

from __future__ import annotations

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, tzinfo
from enum import StrEnum
import math

# Anteil des Temperaturunterschieds, der an der kältesten Ecke noch als Wärme ankommt (fRsi).
# 0,70 ist der Mindestwert nach DIN 4108-2, darunter fallen nur Wände mit echten Mängeln.
DAEMMUNG: dict[str, float] = {"ungedaemmt": 0.70, "gedaemmt": 0.80, "neubau": 0.87}

SCHIMMEL_FEUCHTE = 80.0  # % an der Oberfläche
SCHIMMEL_STUNDEN = 12.0  # so lange am Tag, damit der Tag zählt
SCHIMMEL_TAGE = 5  # so viele Tage in Folge
TRAEGHEIT_H = 12.0  # Wände folgen der Außentemperatur verzögert
TROCKEN = 40.0  # % Raumfeuchte
MAX_ALTER = timedelta(hours=24)  # länger gilt der letzte Wert eines Raumsensors nicht weiter


class Stufe(StrEnum):
    """Lage eines Raums, von harmlos bis dringend."""

    KEINE_DATEN = "keine_daten"
    GUT = "gut"
    TROCKEN = "trocken"
    ZULASSEN = "zulassen"
    LUEFTEN = "lueften"
    FEUCHT = "feucht"
    SCHIMMEL_DROHT = "schimmel_droht"
    SCHIMMELGEFAHR = "schimmelgefahr"


RANG: dict[Stufe, int] = {stufe: i for i, stufe in enumerate(Stufe)}
HANDELN = RANG[Stufe.LUEFTEN]  # ab hier soll jemand etwas tun


@dataclass(frozen=True)
class Grenzwerte:
    """Einstellbare Schwellen."""

    ecke: float = 75.0  # % in der kältesten Ecke
    raum: float = 60.0  # % Raumfeuchte
    trockener: float = 1.5  # g/m³, um die es draußen trockener sein muss


@dataclass(frozen=True)
class Punkt:
    """Ein Zeitpunkt im Verlauf eines Raums (Zeit in Sekunden seit 1970)."""

    zeit: float
    innen_t: float
    innen_rf: float
    aussen_t: float
    aussen_rf: float
    wand_t: float

    @property
    def innen_g(self) -> float:
        return absolut(self.innen_t, self.innen_rf)

    @property
    def aussen_g(self) -> float:
        return absolut(self.aussen_t, self.aussen_rf)

    @property
    def ecke(self) -> float:
        return feuchte_ecke(self.innen_t, self.innen_rf, self.wand_t)


@dataclass
class Lage:
    """Ergebnis für einen Raum."""

    stufe: Stufe = Stufe.KEINE_DATEN
    punkt: Punkt | None = None
    tage_in_folge: int = 0
    stunden_heute: float = 0.0
    minuten: int = 0
    lueften_hilft: bool = False
    stunden: dict[date, float] = field(default_factory=dict)
    aussen_fehlt: bool = False  # ohne Punkt: Liegt es am Außensensor?
    raum_veraltet: bool = False  # ohne Punkt: Schweigt der Raumsensor schon zu lange?


def _dampfdruck(t: float) -> float:
    """Sättigungsdampfdruck in hPa (Magnus-Formel)."""
    return 6.112 * math.exp(17.62 * t / (243.12 + t))


def absolut(t: float, rf: float) -> float:
    """Wasser in der Luft in g/m³."""
    return 216.7 * rf / 100 * _dampfdruck(t) / (273.15 + t)


def wandtemperatur(innen: float, aussen_traege: float, faktor: float) -> float:
    """Geschätzte Temperatur der kältesten Ecke."""
    return aussen_traege + faktor * (innen - aussen_traege)


def feuchte_ecke(innen: float, rf: float, wand: float) -> float:
    """Relative Feuchte direkt an der kältesten Ecke in %."""
    return min(100.0, rf * _dampfdruck(innen) / _dampfdruck(wand))


def traege(alt: float | None, neu: float, stunden: float) -> float:
    """Gleitendes Mittel der Außentemperatur, wie es die Wand spürt."""
    if alt is None:
        return neu
    return alt + (neu - alt) * (1 - math.exp(-stunden / TRAEGHEIT_H))


def dauer(aussen_t: float, unterschied: float) -> int:
    """Empfohlene Stoßlüftung in Minuten: je kälter und trockener es draußen ist, desto kürzer."""
    if aussen_t < 5:
        return 5
    if aussen_t < 10:
        return 5 if unterschied >= 4 else 10
    if aussen_t < 15:
        return 10 if unterschied >= 4 else 15
    return 20 if unterschied >= 3 else 30


def verlauf(
    innen_t: Mapping[float, float],
    innen_rf: Mapping[float, float],
    aussen_t: Mapping[float, float],
    aussen_rf: Mapping[float, float],
    *,
    faktor: float,
    korrektur: float = 0.0,
) -> list[Punkt]:
    """Setzt vier Messreihen mit gemeinsamen Zeitstempeln zum Verlauf eines Raums zusammen.

    Schweigt der Raumsensor, gilt sein letzter Wert höchstens MAX_ALTER lang weiter.
    """
    letzte_t: tuple[float, float] | None = None  # Wert und Zeit
    letzte_rf: tuple[float, float] | None = None
    punkte: list[Punkt] = []
    wand_aussen: float | None = None
    vorher: float | None = None
    for zeit in sorted(aussen_t):
        stunden = 0.0 if vorher is None else (zeit - vorher) / 3600
        wand_aussen = traege(wand_aussen, aussen_t[zeit], stunden)
        vorher = zeit
        if zeit in innen_t:
            letzte_t = innen_t[zeit], zeit
        if zeit in innen_rf:
            letzte_rf = innen_rf[zeit], zeit
        if letzte_t is None or letzte_rf is None or zeit not in aussen_rf:
            continue
        if zeit - min(letzte_t[1], letzte_rf[1]) > MAX_ALTER.total_seconds():
            continue
        punkte.append(
            Punkt(
                zeit=zeit,
                innen_t=letzte_t[0],
                innen_rf=korrigiert(letzte_rf[0], korrektur),
                aussen_t=aussen_t[zeit],
                aussen_rf=aussen_rf[zeit],
                wand_t=wandtemperatur(letzte_t[0], wand_aussen, faktor),
            )
        )
    return punkte


def korrigiert(rf: float, korrektur: float) -> float:
    """Feuchte mit Korrekturwert, innerhalb 0–100 %."""
    return min(100.0, max(0.0, rf + korrektur))


def kritische_stunden(punkte: Iterable[Punkt], schritt_s: float, zone: tzinfo) -> dict[date, float]:
    """Stunden je Tag, in denen die Ecke über der Schimmelgrenze lag."""
    tage: dict[date, float] = {}
    for p in punkte:
        tag = datetime.fromtimestamp(p.zeit, zone).date()
        tage[tag] = tage.get(tag, 0.0) + (schritt_s / 3600 if p.ecke > SCHIMMEL_FEUCHTE else 0.0)
    return tage


def tage_in_folge(stunden: Mapping[date, float], heute: date) -> int:
    """Kritische Tage ohne Unterbrechung bis gestern; heute zählt mit, sobald der Tag zählt."""
    anzahl = 1 if stunden.get(heute, 0.0) >= SCHIMMEL_STUNDEN else 0
    tag = heute - timedelta(days=1)
    while stunden.get(tag, 0.0) >= SCHIMMEL_STUNDEN:
        anzahl += 1
        tag -= timedelta(days=1)
    return anzahl


def ist_lueftung(vorher: Punkt, jetzt: Punkt) -> bool:
    """Schätzt, ob zwischen zwei Punkten (höchstens 20 min) ein Fenster offen war.

    Die Feuchte muss deutlich Richtung Außenluft fallen; fällt auch die Temperatur, reicht weniger.
    """
    unterschied = vorher.innen_g - vorher.aussen_g
    if unterschied < 1.0 or not 0 < jetzt.zeit - vorher.zeit <= 1200:
        return False
    anteil = (vorher.innen_g - jetzt.innen_g) / unterschied
    kuehler = vorher.innen_t - jetzt.innen_t >= 0.3
    return anteil >= (0.12 if kuehler else 0.25)


def lueftungen(punkte: Sequence[Punkt]) -> list[float]:
    """Zeitpunkte geschätzter Lüftungen im Verlauf (eine je Stunde)."""
    gefunden: list[float] = []
    for i, p in enumerate(punkte):
        for vorher in punkte[max(0, i - 3) : i]:
            if ist_lueftung(vorher, p):
                if not gefunden or vorher.zeit - gefunden[-1] > 3600:
                    gefunden.append(vorher.zeit)
                break
    return gefunden


def bewerten(
    punkt: Punkt | None,
    stunden: Mapping[date, float],
    heute: date,
    grenzen: Grenzwerte,
    bisher: Stufe = Stufe.KEINE_DATEN,
) -> Lage:
    """Ordnet einen Raum ein. `bisher` gibt den Schwellen etwas Spiel, damit nichts flattert."""
    folge = tage_in_folge(stunden, heute)
    lage = Lage(
        punkt=punkt,
        tage_in_folge=folge,
        stunden_heute=stunden.get(heute, 0.0),
        stunden=dict(stunden),
    )
    if punkt is None:
        return lage
    spiel = 1.0 if RANG[bisher] >= HANDELN else 0.0
    unterschied = punkt.innen_g - punkt.aussen_g
    hilft = unterschied >= grenzen.trockener - 0.3 * spiel
    ecke, rf = punkt.ecke, punkt.innen_rf
    lage.lueften_hilft = hilft
    zu_feucht = ecke >= grenzen.ecke - 3 * spiel or rf >= grenzen.raum - 3 * spiel

    if folge >= SCHIMMEL_TAGE:
        lage.stufe = Stufe.SCHIMMELGEFAHR
    elif folge >= 2 and ecke >= SCHIMMEL_FEUCHTE - 3:
        lage.stufe = Stufe.SCHIMMEL_DROHT
    elif lage.stunden_heute >= 3 and ecke > SCHIMMEL_FEUCHTE - 2 * spiel:
        lage.stufe = Stufe.FEUCHT
    elif zu_feucht and hilft:
        lage.stufe = Stufe.LUEFTEN
    elif zu_feucht and unterschied < -0.5:
        lage.stufe = Stufe.ZULASSEN
    elif rf < TROCKEN:
        lage.stufe = Stufe.TROCKEN
    else:
        lage.stufe = Stufe.GUT
    if hilft and RANG[lage.stufe] >= HANDELN:
        lage.minuten = dauer(punkt.aussen_t, unterschied)
    return lage
