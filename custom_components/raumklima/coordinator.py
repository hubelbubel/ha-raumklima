"""Bewertet jede Minute alle Räume, merkt sich kritische Stunden und verschickt Meldungen."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
import logging
import math
from typing import Any

from homeassistant.config_entries import ConfigEntry, ConfigSubentry
from homeassistant.const import ATTR_ENTITY_ID, STATE_HOME
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.storage import Store
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator
from homeassistant.util import dt as dt_util

from .const import (
    AUFHEBEN_TAGE,
    AUSGEFALLEN,
    CONF_ABSTAND,
    CONF_AUSSEN_RF,
    CONF_AUSSEN_T,
    CONF_DAEMMUNG,
    CONF_EMPFAENGER,
    CONF_GRENZE_ECKE,
    CONF_GRENZE_RAUM,
    CONF_GRENZE_TROCKENER,
    CONF_INNEN_RF,
    CONF_INNEN_T,
    CONF_KORREKTUR,
    CONF_PERSONEN,
    CONF_RUHE_AB,
    CONF_RUHE_BIS,
    DOMAIN,
    KALENDER_TAGE,
    SCAN_INTERVAL,
    STANDARD,
    SUBENTRY_RAUM,
    VERALTET,
    WARTEN,
)
from .klima import (
    DAEMMUNG,
    HANDELN,
    RANG,
    SCHIMMEL_FEUCHTE,
    Grenzwerte,
    Lage,
    Punkt,
    Stufe,
    absolut,
    bewerten,
    ist_lueftung,
    korrigiert,
    kritische_stunden,
    lueftungen,
    traege,
    verlauf,
    wandtemperatur,
)
from .klima.texte import begruendung, empfehlung, meldung, schlagzeile
from .messwerte import LetzteWerte, Schritt, async_reihen, vor

_LOGGER = logging.getLogger(__name__)
LOG_LAENGE = 50

type RaumklimaConfigEntry = ConfigEntry[RaumklimaCoordinator]


@dataclass
class Raum:
    """Ein Raum mit seinem Gedächtnis."""

    id: str
    name: str
    temperatur: str
    feuchte: str
    faktor: float
    korrektur: float
    empfaenger: list[str]
    lage: Lage = field(default_factory=Lage)
    stunden: dict[date, float] = field(default_factory=dict)
    lueftungen: list[float] = field(default_factory=list)
    letzte: list[Punkt] = field(default_factory=list)  # Punkte der letzten 20 Minuten
    innen_t: float | None = None  # letzter Wert zum Anzeigen, egal wie alt
    innen_rf: float | None = None  # ebenso, mit Korrektur
    wert_von: float | None = None  # von wann der ältere der beiden ist
    seit: datetime | None = None  # seit wann etwas zu tun ist
    gemeldet: dict[str, float] = field(default_factory=dict)  # Stufe → Zeit der letzten Meldung

    @property
    def kennung(self) -> str:
        """Alles, wovon die berechneten Werte abhängen."""
        return f"{self.temperatur}|{self.feuchte}|{self.faktor}|{self.korrektur}"

    @classmethod
    def aus(cls, subentry: ConfigSubentry) -> Raum:
        d = subentry.data
        return cls(
            id=subentry.subentry_id,
            name=subentry.title,
            temperatur=d[CONF_INNEN_T],
            feuchte=d[CONF_INNEN_RF],
            faktor=DAEMMUNG[d[CONF_DAEMMUNG]],
            korrektur=float(d.get(CONF_KORREKTUR, 0)),
            empfaenger=list(d.get(CONF_EMPFAENGER, [])),
        )


def _absolut(t: float | None, rf: float | None) -> float | None:
    return None if t is None or rf is None else absolut(t, rf)


def _alt_seit(zeit: float | None) -> float | None:
    """Zeit eines Werts in ms fürs Panel, nur wenn er schon länger alt ist."""
    if zeit is None or dt_util.utcnow().timestamp() - zeit <= VERALTET.total_seconds():
        return None
    return zeit * 1000


@dataclass
class Aussen:
    """Werte des Außensensors."""

    temperatur: float | None = None
    feuchte: float | None = None
    traege: float | None = None

    @property
    def absolut(self) -> float | None:
        return _absolut(self.temperatur, self.feuchte)


class RaumklimaCoordinator(DataUpdateCoordinator[dict[str, Lage]]):
    """Hält die Lage aller Räume."""

    config_entry: RaumklimaConfigEntry

    def __init__(self, hass: HomeAssistant, entry: RaumklimaConfigEntry) -> None:
        super().__init__(
            hass, _LOGGER, config_entry=entry, name=DOMAIN, update_interval=SCAN_INTERVAL
        )
        self.optionen: dict[str, Any] = {**STANDARD, **entry.options}
        self.grenzen = Grenzwerte(
            ecke=float(self.optionen[CONF_GRENZE_ECKE]),
            raum=float(self.optionen[CONF_GRENZE_RAUM]),
            trockener=float(self.optionen[CONF_GRENZE_TROCKENER]),
        )
        self.aussen = Aussen()
        self.letzte_werte = LetzteWerte()
        self.raeume: dict[str, Raum] = {
            s.subentry_id: Raum.aus(s)
            for s in entry.subentries.values()
            if s.subentry_type == SUBENTRY_RAUM
        }
        self.log: list[dict[str, Any]] = []
        self._zuletzt: datetime | None = None
        self._nicht_zugestellt: set[str] = set()
        self._speichern_steht_an = False
        self.store: Store[dict[str, Any]] = Store(hass, 1, f"{DOMAIN}.{entry.entry_id}")

    # ---- Gedächtnis ----

    async def _async_setup(self) -> None:
        """Lädt Gemerktes und rechnet die letzten Wochen aus der Statistik nach."""
        gemerkt = await self.store.async_load() or {}
        self.log = list(gemerkt.get("log", []))
        self.aussen.traege = gemerkt.get("aussen_traege")
        self.letzte_werte.laden(gemerkt.get("letzte_werte", {}))
        for raum in self.raeume.values():
            alt = gemerkt.get("raeume", {}).get(raum.id, {})
            raum.gemeldet = dict(alt.get("gemeldet", {}))
            if alt.get("kennung") != raum.kennung:
                continue  # andere Sensoren oder Wand: Altes passt nicht mehr
            raum.stunden = {
                date.fromisoformat(tag): float(h) for tag, h in alt.get("stunden", {}).items()
            }
            raum.lueftungen = list(alt.get("lueftungen", []))
        await self._async_nachrechnen()

    async def _async_nachrechnen(self) -> None:
        zone = dt_util.get_default_time_zone()
        gerechnet: dict[str, dict[date, float]] = {}
        schritte: tuple[tuple[Schritt, int, int], ...] = (
            ("hour", AUFHEBEN_TAGE, 3600),
            ("5minute", 10, 300),
        )
        for schritt, tage, sekunden in schritte:
            reihen = await async_reihen(
                self.hass, *self._quellen(*self.raeume.values()), vor(tage), schritt
            )
            for entity_id, reihe in reihen.items():
                self.letzte_werte.merken(entity_id, reihe)
            aussen_t = reihen[self.config_entry.data[CONF_AUSSEN_T]]
            if schritt == "hour" and aussen_t:
                wand, vorher = None, 0.0
                for zeit in sorted(aussen_t):
                    wand = traege(wand, aussen_t[zeit], (zeit - vorher) / 3600)
                    vorher = zeit
                self.aussen.traege = wand
            for raum in self.raeume.values():
                # Die Statistik schreibt den Wert eines stummen Sensors fort
                bis = self._gilt_bis(raum)
                punkte = [p for p in self._verlauf(raum, reihen) if bis is None or p.zeit <= bis]
                if not punkte:
                    continue
                neu = kritische_stunden(punkte, sekunden, zone)
                if schritt == "5minute":
                    raum.lueftungen = sorted(
                        {*lueftungen(punkte), *(z for z in raum.lueftungen if z < punkte[0].zeit)}
                    )
                    # Der erste Tag ist angeschnitten, den kennt die Stundenstatistik besser
                    erster = min(neu)
                    if erster in gerechnet.get(raum.id, {}):
                        del neu[erster]
                gerechnet.setdefault(raum.id, {}).update(neu)
        for raum in self.raeume.values():
            # Die Statistik hinkt einige Minuten nach, deshalb gilt der größere Wert
            for tag, stunden in gerechnet.get(raum.id, {}).items():
                raum.stunden[tag] = max(stunden, raum.stunden.get(tag, 0.0))

    def _gilt_bis(self, raum: Raum) -> float | None:
        """Bis wann die letzten Werte eines Raums gelten (Sekunden seit 1970)."""
        t = self.letzte_werte.lesen(self.hass, raum.temperatur, temperatur=True)
        rf = self.letzte_werte.lesen(self.hass, raum.feuchte, temperatur=False)
        return min(t.zeit, rf.zeit) + AUSGEFALLEN.total_seconds() if t and rf else None

    def _quellen(self, *raeume: Raum) -> tuple[list[str], list[str]]:
        d = self.config_entry.data
        return (
            [d[CONF_AUSSEN_T], *(r.temperatur for r in raeume)],
            [d[CONF_AUSSEN_RF], *(r.feuchte for r in raeume)],
        )

    def sensoren(self) -> list[str]:
        """Alle verwendeten Sensoren."""
        temperaturen, feuchten = self._quellen(*self.raeume.values())
        return [*temperaturen, *feuchten]

    def _verlauf(self, raum: Raum, reihen: Mapping[str, dict[float, float]]) -> list[Punkt]:
        d = self.config_entry.data
        return verlauf(
            reihen[raum.temperatur],
            reihen[raum.feuchte],
            reihen[d[CONF_AUSSEN_T]],
            reihen[d[CONF_AUSSEN_RF]],
            faktor=raum.faktor,
            korrektur=raum.korrektur,
        )

    def _speichern(self) -> None:
        """Schreibt spätestens nach 5 Minuten.

        Jeder weitere Aufruf von `async_delay_save` schöbe das Schreiben hinaus. Bei einem je
        Minute stünde bis zum Beenden nichts auf der Platte.
        """
        if not self._speichern_steht_an:
            self._speichern_steht_an = True
            self.store.async_delay_save(self._inhalt, 300)

    def _inhalt(self) -> dict[str, Any]:
        self._speichern_steht_an = False
        return self.speicherbar()

    def speicherbar(self) -> dict[str, Any]:
        """Inhalt der Speicherdatei."""
        return {
            "aussen_traege": self.aussen.traege,
            "log": self.log,
            "letzte_werte": self.letzte_werte.speicherbar(),
            "raeume": {
                r.id: {
                    "kennung": r.kennung,
                    "stunden": {t.isoformat(): round(h, 3) for t, h in r.stunden.items()},
                    "lueftungen": r.lueftungen,
                    "gemeldet": r.gemeldet,
                }
                for r in self.raeume.values()
            },
        }

    # ---- Bewertung ----

    async def _async_update_data(self) -> dict[str, Lage]:
        jetzt = dt_util.utcnow()
        # Nach einer Pause (Neustart) nicht die ganze Lücke anrechnen
        schritt = min(jetzt - self._zuletzt, timedelta(minutes=5)) if self._zuletzt else timedelta()
        self._zuletzt = jetzt
        stunden = max(0.0, schritt.total_seconds() / 3600)
        d = self.config_entry.data
        self.aussen.temperatur = self._aussenwert(d[CONF_AUSSEN_T], jetzt, temperatur=True)
        self.aussen.feuchte = self._aussenwert(d[CONF_AUSSEN_RF], jetzt, temperatur=False)
        if self.aussen.temperatur is not None:
            self.aussen.traege = traege(self.aussen.traege, self.aussen.temperatur, stunden)
        for raum in self.raeume.values():
            self._bewerten(raum, jetzt, stunden)
        await self._async_melden(jetzt)
        self._speichern()
        return {r.id: r.lage for r in self.raeume.values()}

    def _aussenwert(self, entity_id: str, jetzt: datetime, *, temperatur: bool) -> float | None:
        wert = self.letzte_werte.lesen(self.hass, entity_id, temperatur=temperatur)
        if wert is None or jetzt.timestamp() - wert.zeit > VERALTET.total_seconds():
            return None
        return wert.wert

    def _punkt(self, raum: Raum, jetzt: datetime) -> Punkt | None:
        t = self.letzte_werte.lesen(self.hass, raum.temperatur, temperatur=True)
        rf = self.letzte_werte.lesen(self.hass, raum.feuchte, temperatur=False)
        raum.innen_t = t.wert if t else None
        raum.innen_rf = korrigiert(rf.wert, raum.korrektur) if rf else None
        raum.wert_von = min((w.zeit for w in (t, rf) if w), default=None)
        a = self.aussen
        if t is None or rf is None or a.temperatur is None or a.feuchte is None:
            return None
        if self._ausgefallen(raum, jetzt):
            return None
        assert a.traege is not None
        return Punkt(
            zeit=jetzt.timestamp(),
            innen_t=t.wert,
            innen_rf=korrigiert(rf.wert, raum.korrektur),
            aussen_t=a.temperatur,
            aussen_rf=a.feuchte,
            wand_t=wandtemperatur(t.wert, a.traege, raum.faktor),
        )

    @staticmethod
    def _ausgefallen(raum: Raum, jetzt: datetime) -> bool:
        """Der ältere der beiden Raumwerte ist zu alt, um noch etwas zu sagen."""
        return (
            raum.wert_von is not None
            and jetzt.timestamp() - raum.wert_von > AUSGEFALLEN.total_seconds()
        )

    def _bewerten(self, raum: Raum, jetzt: datetime, stunden: float) -> None:
        heute = dt_util.as_local(jetzt).date()
        punkt = self._punkt(raum, jetzt)
        if punkt is not None:
            # Auch 0 Stunden eintragen: Der Kalender unterscheidet das von „keine Werte“
            kritisch = stunden if punkt.ecke > SCHIMMEL_FEUCHTE else 0.0
            raum.stunden[heute] = raum.stunden.get(heute, 0.0) + kritisch
            raum.letzte = [p for p in raum.letzte if punkt.zeit - p.zeit <= 1200]
            if (not raum.lueftungen or punkt.zeit - raum.lueftungen[-1] > 3600) and any(
                ist_lueftung(p, punkt) for p in raum.letzte
            ):
                raum.lueftungen.append(punkt.zeit)
            raum.letzte.append(punkt)
        grenze = heute - timedelta(days=AUFHEBEN_TAGE)
        raum.stunden = {t: h for t, h in raum.stunden.items() if t >= grenze}
        alt = jetzt.timestamp() - AUFHEBEN_TAGE * 86400
        raum.lueftungen = [z for z in raum.lueftungen if z >= alt]
        raum.lage = bewerten(punkt, raum.stunden, heute, self.grenzen, raum.lage.stufe)
        raum.lage.aussen_fehlt = self.aussen.absolut is None
        raum.lage.raum_veraltet = self._ausgefallen(raum, jetzt)
        if RANG[raum.lage.stufe] < HANDELN:
            raum.seit = None
        elif raum.seit is None:
            raum.seit = jetzt

    # ---- Meldungen ----

    def _still(self, jetzt: datetime) -> bool:
        """Ruhezeit, oder niemand ist zu Hause."""
        ab = time.fromisoformat(self.optionen[CONF_RUHE_AB])
        bis = time.fromisoformat(self.optionen[CONF_RUHE_BIS])
        uhr = dt_util.as_local(jetzt).time()
        ruhe = ab <= uhr < bis if ab <= bis else uhr >= ab or uhr < bis
        personen = self.optionen[CONF_PERSONEN]
        weg = bool(personen) and not any(self.hass.states.is_state(p, STATE_HOME) for p in personen)
        return ruhe or weg

    def _faellig(self, raum: Raum, jetzt: datetime) -> bool:
        """Neue, dringendere Stufe sofort; dieselbe Stufe erst nach dem Abstand wieder."""
        if raum.seit is None or jetzt - raum.seit < WARTEN:
            return False
        abstand = float(self.optionen[CONF_ABSTAND]) * 3600
        stufe = raum.lage.stufe
        if RANG[stufe] >= RANG[Stufe.SCHIMMEL_DROHT]:
            abstand = max(abstand, 20 * 3600)  # Schimmelwarnungen einmal am Tag
        # Auch eine dringendere Stufe, die schon gemeldet wurde, hält leisere zurück
        zeiten = [z for s, z in raum.gemeldet.items() if RANG[Stufe(s)] >= RANG[stufe]]
        return not zeiten or jetzt.timestamp() - max(zeiten) >= abstand

    async def _async_melden(self, jetzt: datetime) -> None:
        if self._still(jetzt):
            return
        je_empfaenger: dict[tuple[str, ...], list[Raum]] = {}
        for raum in self.raeume.values():
            ziele = raum.empfaenger or self.optionen[CONF_EMPFAENGER]
            if ziele and self._faellig(raum, jetzt):
                je_empfaenger.setdefault(tuple(sorted(ziele)), []).append(raum)
        for ziele, raeume in je_empfaenger.items():
            raeume.sort(key=lambda r: -RANG[r.lage.stufe])
            titel, text = meldung([(r.name, r.lage) for r in raeume])
            ok = await self._async_senden(list(ziele), titel, text)
            self.log.insert(
                0, {"zeit": jetzt.timestamp(), "titel": titel, "text": text, "zugestellt": ok}
            )
            del self.log[LOG_LAENGE:]
            # Auch bei Fehlschlag merken, sonst versucht es jede Minute neu
            for raum in raeume:
                raum.gemeldet[raum.lage.stufe] = jetzt.timestamp()

    async def _async_senden(self, ziele: list[str], titel: str, text: str) -> bool:
        ok = True
        for ziel in ziele:
            try:
                if self.hass.states.get(ziel) is None:
                    raise HomeAssistantError(f"{ziel} gibt es nicht mehr")
                await self.hass.services.async_call(
                    "notify",
                    "send_message",
                    {ATTR_ENTITY_ID: ziel, "title": titel, "message": text},
                    blocking=True,
                )
                self._nicht_zugestellt.discard(ziel)
            except HomeAssistantError as err:
                ok = False
                if ziel not in self._nicht_zugestellt:
                    _LOGGER.warning("Meldung an %s fehlgeschlagen: %s", ziel, err)
                    self._nicht_zugestellt.add(ziel)
        return ok

    async def async_testmeldung(self) -> None:
        """Schickt allen Empfängern eine Probe."""
        ziele = {z for r in self.raeume.values() for z in r.empfaenger}
        ziele.update(self.optionen[CONF_EMPFAENGER])
        if not ziele:
            raise HomeAssistantError(translation_domain=DOMAIN, translation_key="kein_empfaenger")
        text = "Die Meldungen von Raumklima kommen an."
        if not await self._async_senden(sorted(ziele), "Testmeldung", text):
            raise HomeAssistantError(translation_domain=DOMAIN, translation_key="nicht_zugestellt")

    # ---- Panel ----

    def panel(self) -> dict[str, Any]:
        """Alles für die Übersicht und die Raumseiten."""
        heute = dt_util.now().date()
        tage = [heute - timedelta(days=k) for k in range(KALENDER_TAGE - 1, -1, -1)]
        return {
            "rooms": [self._panel_raum(r, tage) for r in self.raeume.values()],
            "outdoor": {
                **self._panel_aussen(),
                "entities": {
                    "t": self.config_entry.data[CONF_AUSSEN_T],
                    "rh": self.config_entry.data[CONF_AUSSEN_RF],
                },
            },
            "limits": {
                "wallAir": self.grenzen.ecke,
                "rhAir": self.grenzen.raum,
                "diff": self.grenzen.trockener,
                "wallMold": SCHIMMEL_FEUCHTE,
            },
            "receivers": bool(
                self.optionen[CONF_EMPFAENGER] or any(r.empfaenger for r in self.raeume.values())
            ),
            "log": [
                {
                    "t": e["zeit"] * 1000,
                    "title": e["titel"],
                    "text": e["text"],
                    "failed": not e["zugestellt"],
                }
                for e in self.log[:10]
            ],
        }

    def _panel_aussen(self) -> dict[str, float | None]:
        """Letzte Außenwerte zum Anzeigen, auch wenn sie für eine Empfehlung zu alt sind."""
        d = self.config_entry.data
        t = self.letzte_werte.lesen(self.hass, d[CONF_AUSSEN_T], temperatur=True)
        rf = self.letzte_werte.lesen(self.hass, d[CONF_AUSSEN_RF], temperatur=False)
        temperatur, feuchte = t.wert if t else None, rf.wert if rf else None
        return {
            "t": temperatur,
            "rh": feuchte,
            "ah": _absolut(temperatur, feuchte),
            "valueFrom": _alt_seit(min((w.zeit for w in (t, rf) if w), default=None)),
        }

    @staticmethod
    def _panel_raum(raum: Raum, tage: list[date]) -> dict[str, Any]:
        lage, p = raum.lage, raum.lage.punkt
        return {
            "id": raum.id,
            "name": raum.name,
            "entities": {"t": raum.temperatur, "rh": raum.feuchte},
            "level": lage.stufe,
            # Der letzte Wert bleibt sichtbar, auch wenn er für eine Bewertung zu alt ist
            "t": raum.innen_t,
            "rh": raum.innen_rf,
            "ah": _absolut(raum.innen_t, raum.innen_rf),
            "wall": p and p.ecke,
            "tWall": p and p.wand_t,
            # Nur wenn der Sensor länger schweigt
            "valueFrom": _alt_seit(raum.wert_von),
            "minutes": lage.minuten,
            "headline": schlagzeile(lage),
            "advice": empfehlung(lage),
            "why": begruendung(lage),
            "streak": lage.tage_in_folge,
            "lastAiring": raum.lueftungen[-1] * 1000 if raum.lueftungen else None,
            # None: an diesem Tag gab es keine Werte
            "days": [
                {
                    "t": dt_util.start_of_local_day(tag).timestamp() * 1000,
                    "h": raum.stunden.get(tag),
                }
                for tag in tage
            ],
        }

    async def async_verlauf(self, raum_id: str, stunden: int) -> dict[str, Any]:
        """Verlauf eines Raums fürs Panel, aus der Statistik der Sensoren gerechnet."""
        raum = self.raeume[raum_id]
        tage = stunden / 24
        quellen = self._quellen(raum)
        # Drei Tage Vorlauf, damit die träge Wandtemperatur eingeschwungen ist
        reihen = await async_reihen(self.hass, *quellen, vor(tage + 3), "hour")
        if tage <= 7:
            # Fein, soweit vorhanden; davor (kurz nach dem Einrichten) die Stundenwerte
            fein = await async_reihen(self.hass, *quellen, vor(tage + 3), "5minute")
            ab_fein = max((min(r, default=math.inf) for r in fein.values()), default=math.inf)
            reihen = {
                k: {z: w for z, w in r.items() if z < ab_fein}
                | {z: w for z, w in fein[k].items() if z >= ab_fein}
                for k, r in reihen.items()
            }
        ab = vor(tage).timestamp()
        punkte = [p for p in self._verlauf(raum, reihen) if p.zeit >= ab]
        buendel = 6 if 1 < tage <= 7 else 1
        return {
            "start": ab * 1000,
            "points": [_mittel(punkte[i : i + buendel]) for i in range(0, len(punkte), buendel)],
            "airings": [z * 1000 for z in raum.lueftungen if z >= ab],
        }


def _mittel(punkte: list[Punkt]) -> dict[str, float]:
    def m(name: str) -> float:
        return round(sum(float(getattr(p, name)) for p in punkte) / len(punkte), 2)

    return {
        "t": punkte[0].zeit * 1000,
        "ah": m("innen_g"),
        "ahOut": m("aussen_g"),
        "wall": m("ecke"),
        "t_in": m("innen_t"),
        "tOut": m("aussen_t"),
        "tWall": m("wand_t"),
    }
