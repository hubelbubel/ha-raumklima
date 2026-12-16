"""Liest Werte und Verläufe der Sensoren aus Home Assistant."""

from __future__ import annotations

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
import math
from typing import Literal

from homeassistant.components.recorder import get_instance, history
from homeassistant.components.recorder.statistics import statistics_during_period
from homeassistant.const import ATTR_UNIT_OF_MEASUREMENT, UnitOfTemperature
from homeassistant.core import HomeAssistant, State
from homeassistant.util import dt as dt_util
from homeassistant.util.unit_conversion import TemperatureConverter

type Reihe = dict[float, float]
type Schritt = Literal["5minute", "hour"]


def messwert(state: State | None, *, temperatur: bool) -> float | None:
    """Zahlenwert eines Zustands, Temperaturen in °C."""
    if state is None:
        return None
    try:
        wert = float(state.state)
    except ValueError:
        return None
    if not math.isfinite(wert):
        return None
    if temperatur:
        einheit = state.attributes.get(ATTR_UNIT_OF_MEASUREMENT, UnitOfTemperature.CELSIUS)
        if einheit in TemperatureConverter.VALID_UNITS:
            wert = TemperatureConverter.convert(wert, einheit, UnitOfTemperature.CELSIUS)
        return wert if -60 <= wert <= 70 else None
    return wert if 0 < wert <= 100 else None


@dataclass(frozen=True)
class Wert:
    """Ein Messwert und wann der Sensor ihn zuletzt gemeldet hat (Sekunden seit 1970)."""

    wert: float
    zeit: float


class LetzteWerte:
    """Merkt sich je Sensor den letzten brauchbaren Wert.

    Viele Batteriesensoren melden nur Änderungen oder gelten zwischendurch als nicht verfügbar.
    """

    def __init__(self) -> None:
        self._werte: dict[str, Wert] = {}

    def laden(self, gemerkt: Mapping[str, Sequence[float]]) -> None:
        self._werte = {k: Wert(float(v[0]), float(v[1])) for k, v in gemerkt.items()}

    def speicherbar(self) -> dict[str, list[float]]:
        return {k: [w.wert, w.zeit] for k, w in self._werte.items()}

    def merken(self, entity_id: str, reihe: Reihe) -> None:
        """Übernimmt das Ende einer Messreihe, wenn noch nichts gemerkt ist.

        Die Statistik schreibt alte Werte fort, ihre Zeit ist deshalb ungenauer als die gemerkte.
        """
        if reihe and entity_id not in self._werte:
            zeit = max(reihe)
            self._werte[entity_id] = Wert(reihe[zeit], zeit)

    def lesen(self, hass: HomeAssistant, entity_id: str, *, temperatur: bool) -> Wert | None:
        """Der jetzige Wert, sonst der letzte bekannte."""
        state = hass.states.get(entity_id)
        wert = messwert(state, temperatur=temperatur)
        if state is not None and wert is not None:
            self._werte[entity_id] = Wert(wert, state.last_reported.timestamp())
        return self._werte.get(entity_id)


async def async_reihen(
    hass: HomeAssistant,
    temperaturen: Iterable[str],
    feuchten: Iterable[str],
    start: datetime,
    schritt: Schritt,
) -> dict[str, Reihe]:
    """Mittelwerte je 5 Minuten oder Stunde.

    Zuerst aus der Statistik. Sensoren ohne Statistik (kein state_class) werden aus dem
    Verlauf der Zustände abgetastet.
    """
    ist_temperatur = {**dict.fromkeys(feuchten, False), **dict.fromkeys(temperaturen, True)}
    sekunden = 300 if schritt == "5minute" else 3600

    def lesen() -> dict[str, Reihe]:
        rows = statistics_during_period(
            hass, start, None, set(ist_temperatur), schritt, {"temperature": "°C"}, {"mean"}
        )
        reihen: dict[str, Reihe] = {
            entity_id: {
                float(row["start"]): mean
                for row in rows.get(entity_id, [])
                if (mean := row.get("mean")) is not None
            }
            for entity_id in ist_temperatur
        }
        for entity_id, reihe in reihen.items():
            if not reihe:
                reihen[entity_id] = _abtasten(
                    hass, entity_id, start, sekunden, temperatur=ist_temperatur[entity_id]
                )
        return reihen

    return await get_instance(hass).async_add_executor_job(lesen)


def _abtasten(
    hass: HomeAssistant, entity_id: str, start: datetime, sekunden: int, *, temperatur: bool
) -> Reihe:
    states = history.state_changes_during_period(hass, start, None, entity_id).get(entity_id, [])
    reihe: Reihe = {}
    if not states:
        return reihe
    ende = dt_util.utcnow().timestamp()
    i = 0
    erste = max(start.timestamp(), states[0].last_updated_timestamp)
    zeit = math.ceil(erste / sekunden) * sekunden
    while zeit <= ende - sekunden:
        while i + 1 < len(states) and states[i + 1].last_updated_timestamp <= zeit:
            i += 1
        wert = messwert(states[i], temperatur=temperatur)
        if wert is not None:
            reihe[float(zeit)] = wert
        zeit += sekunden
    return reihe


def vor(tage: float) -> datetime:
    """Zeitpunkt vor so vielen Tagen."""
    return dt_util.utcnow() - timedelta(days=tage)
