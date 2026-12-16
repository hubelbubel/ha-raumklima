"""Rechenkern ohne Home Assistant."""

from __future__ import annotations

from datetime import UTC, date, timedelta

import pytest

from custom_components.raumklima.klima import (
    DAEMMUNG,
    Grenzwerte,
    Punkt,
    Stufe,
    absolut,
    bewerten,
    dauer,
    feuchte_ecke,
    kritische_stunden,
    lueftungen,
    tage_in_folge,
    traege,
    verlauf,
    wandtemperatur,
)
from custom_components.raumklima.klima.texte import empfehlung, meldung

HEUTE = date(2026, 12, 16)
G = Grenzwerte()


def punkt(*, t: float = 21, rf: float = 50, at: float = 3, arf: float = 85, zeit: float = 0, f: float = 0.8) -> Punkt:
    return Punkt(zeit, t, rf, at, arf, wandtemperatur(t, at, f))


def tage(*stunden: float) -> dict[date, float]:
    """Stunden der letzten Tage, der letzte Wert ist heute."""
    return {HEUTE - timedelta(days=len(stunden) - 1 - i): h for i, h in enumerate(stunden)}


def test_absolute_feuchte_gegen_tabelle() -> None:
    # Sättigung laut Verbraucherzentrale: 20 °C 17,3 g/m³, 10 °C 9,4 g/m³
    assert absolut(20, 100) == pytest.approx(17.3, abs=0.1)
    assert absolut(10, 100) == pytest.approx(9.4, abs=0.1)


def test_normfall_din_4108() -> None:
    # 20 °C, 50 %, -5 °C außen, fRsi 0,7: Oberfläche 12,5 °C und 80 %
    wand = wandtemperatur(20, -5, DAEMMUNG["ungedaemmt"])
    assert wand == pytest.approx(12.5)
    assert feuchte_ecke(20, 50, wand) == pytest.approx(80, abs=1)


@pytest.mark.parametrize(
    ("at", "diff", "minuten"), [(-5, 6, 5), (4.9, 2, 5), (7, 5, 5), (7, 2, 10), (12, 2, 15), (20, 4, 20), (20, 2, 30)]
)
def test_dauer(at: float, diff: float, minuten: int) -> None:
    assert dauer(at, diff) == minuten


def test_stufen() -> None:
    assert bewerten(None, {}, HEUTE, G).stufe is Stufe.KEINE_DATEN
    assert bewerten(punkt(rf=45), {}, HEUTE, G).stufe is Stufe.GUT
    assert bewerten(punkt(rf=30), {}, HEUTE, G).stufe is Stufe.TROCKEN
    lage = bewerten(punkt(rf=62), {}, HEUTE, G)
    assert (lage.stufe, lage.minuten) == (Stufe.LUEFTEN, 5)
    nass = punkt(t=17, rf=75)
    assert bewerten(nass, tage(4), HEUTE, G).stufe is Stufe.FEUCHT
    assert bewerten(nass, tage(24, 24, 2), HEUTE, G).stufe is Stufe.SCHIMMEL_DROHT
    assert bewerten(nass, tage(13, 13, 13, 13, 12), HEUTE, G).stufe is Stufe.SCHIMMELGEFAHR


def test_sommer_im_keller_fenster_zulassen() -> None:
    lage = bewerten(punkt(t=16, rf=70, at=27, arf=60), {}, HEUTE, G)
    assert lage.stufe is Stufe.ZULASSEN
    assert lage.minuten == 0


def test_feucht_aber_lueften_hilft_nicht() -> None:
    lage = bewerten(punkt(t=17, rf=80, at=15, arf=95), tage(20, 20, 5), HEUTE, G)
    assert lage.stufe is Stufe.SCHIMMEL_DROHT
    assert not lage.lueften_hilft
    assert "heizen oder entfeuchten" in empfehlung(lage)


def test_spiel_verhindert_flattern() -> None:
    knapp = punkt(rf=58)
    assert bewerten(knapp, {}, HEUTE, G).stufe is Stufe.GUT
    assert bewerten(knapp, {}, HEUTE, G, Stufe.LUEFTEN).stufe is Stufe.LUEFTEN
    assert bewerten(punkt(rf=55), {}, HEUTE, G, Stufe.LUEFTEN).stufe is Stufe.GUT


def test_tage_in_folge() -> None:
    assert tage_in_folge(tage(14, 14, 3), HEUTE) == 2
    assert tage_in_folge(tage(14, 14, 12), HEUTE) == 3
    assert tage_in_folge(tage(14, 11, 14, 0), HEUTE) == 1
    assert tage_in_folge({}, HEUTE) == 0


def test_kritische_stunden() -> None:
    punkte = [punkt(t=17, rf=80 if i < 5 else 40, zeit=i * 3600) for i in range(10)]
    assert kritische_stunden(punkte, 3600, UTC) == {date(1970, 1, 1): 5}


def test_wand_folgt_verzoegert() -> None:
    assert traege(None, 5, 0) == 5
    assert traege(10, 0, 12) == pytest.approx(3.68, abs=0.01)


def test_verlauf_haelt_letzten_wert_und_korrigiert() -> None:
    zeiten = {0.0: 5.0, 300.0: 5.0, 600.0: 5.0}
    punkte = verlauf({0.0: 20, 600.0: 20}, {0.0: 50, 600.0: 99}, zeiten, dict.fromkeys(zeiten, 80.0), faktor=0.8, korrektur=3)
    assert [p.zeit for p in punkte] == [0, 300, 600]
    assert [p.innen_rf for p in punkte] == [53, 53, 100]


def test_lueftung_erkennen() -> None:
    ruhe = [punkt(rf=60, zeit=i * 300) for i in range(6)]
    offen = [punkt(t=20, rf=45, zeit=1800), punkt(t=20, rf=47, zeit=2100)]
    assert lueftungen(ruhe) == []
    assert len(lueftungen([*ruhe, *offen])) == 1


def test_meldung_buendelt() -> None:
    a = bewerten(punkt(rf=62), {}, HEUTE, G)
    b = bewerten(punkt(t=17, rf=75), tage(24, 24, 2), HEUTE, G)
    assert meldung([("Bad", a)]) == ("Bad lüften", "Etwa 5 Minuten lüften. Draußen ist es 6,3 g/m³ trockener.")
    titel, text = meldung([("Schlafzimmer", b), ("Bad", a)])
    assert titel == "Schimmel droht: Schlafzimmer"
    assert "kann in 3 Tagen Schimmel entstehen" in text
    assert text.count("\n") == 1
