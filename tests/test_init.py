"""Entitäten, Meldungen, Gedächtnis und Panel in einem echten Home Assistant."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

from homeassistant.components.recorder.models import StatisticMeanType
from homeassistant.components.recorder.statistics import async_import_statistics
from homeassistant.config_entries import ConfigEntryState
from homeassistant.const import STATE_UNAVAILABLE
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_fire_time_changed
from pytest_homeassistant_custom_component.components.diagnostics import (
    get_diagnostics_for_config_entry,
)
from pytest_homeassistant_custom_component.components.recorder.common import (
    async_wait_recording_done,
)

from custom_components.raumklima.const import VERSION

from .conftest import stelle


async def weiter(hass: HomeAssistant, freezer: Any, minuten: int = 1, **werte: tuple[float, float]) -> None:
    """Lässt Minuten vergehen, die Sensoren melden dabei weiter."""
    for _ in range(minuten):
        freezer.tick(timedelta(seconds=61))
        for name, (t, rf) in ({"aussen": (3, 85), "bad": (22, 65), "flur": (21, 45)} | werte).items():
            stelle(hass, name, t, rf)
        async_fire_time_changed(hass)
        await hass.async_block_till_done()


async def test_entitaeten(hass: HomeAssistant, loaded: MockConfigEntry) -> None:
    assert loaded.state is ConfigEntryState.LOADED
    assert hass.states.get("sensor.raumklima_bad_status").state == "lueften"
    assert hass.states.get("binary_sensor.raumklima_bad_luften").state == "on"
    assert hass.states.get("binary_sensor.raumklima_flur_luften").state == "off"
    assert float(hass.states.get("sensor.raumklima_bad_absolute_feuchte").state) == pytest.approx(12.6, abs=0.1)
    assert hass.states.get("sensor.raumklima_bad_empfohlene_luftungsdauer").state == "5"
    assert float(hass.states.get("sensor.raumklima_absolute_feuchte_draussen").state) == pytest.approx(5.1, abs=0.1)


async def test_meldung_erst_nach_wartezeit_und_mit_abstand(
    hass: HomeAssistant, loaded: MockConfigEntry, freezer: Any, gesendet: list[Any]
) -> None:
    await weiter(hass, freezer, 8)
    assert not gesendet
    await weiter(hass, freezer, 4)
    assert len(gesendet) == 1
    assert gesendet[0].data["title"] == "Bad lüften"
    assert gesendet[0].data["entity_id"] == "notify.handy"
    await weiter(hass, freezer, 60)
    assert len(gesendet) == 1
    freezer.tick(timedelta(hours=3))
    await weiter(hass, freezer, 2)
    assert len(gesendet) == 2


async def test_laufend_gespeichert_nicht_erst_beim_beenden(
    hass: HomeAssistant, loaded: MockConfigEntry, freezer: Any, gesendet: list[Any], hass_storage: dict[str, Any]
) -> None:
    """Nach einem Stromausfall fehlen höchstens die letzten Minuten."""
    key = f"raumklima.{loaded.entry_id}"
    for _ in range(2):  # auch nach dem ersten Mal wieder
        hass_storage.pop(key, None)
        await weiter(hass, freezer, 7)
        assert key in hass_storage
    await weiter(hass, freezer, 6)
    assert hass_storage[key]["data"]["raeume"]["id_bad"]["gemeldet"]


async def test_ruhezeit(
    hass: HomeAssistant, loaded: MockConfigEntry, freezer: Any, gesendet: list[Any]
) -> None:
    freezer.move_to("2026-12-16 21:30:00+00:00")  # 22:30 Uhr
    await weiter(hass, freezer, 15)
    assert not gesendet
    freezer.move_to("2026-12-17 06:01:00+00:00")  # 7:01 Uhr
    await weiter(hass, freezer, 1)
    assert len(gesendet) == 1


async def test_nur_wenn_jemand_da_ist(
    hass: HomeAssistant, loaded: MockConfigEntry, freezer: Any, gesendet: list[Any]
) -> None:
    hass.states.async_set("person.a", "not_home")
    hass.config_entries.async_update_entry(loaded, options={**loaded.options, "personen": ["person.a"]})
    await hass.async_block_till_done()
    await weiter(hass, freezer, 15)
    assert not gesendet
    hass.states.async_set("person.a", "home")
    await weiter(hass, freezer, 1)
    assert len(gesendet) == 1


async def test_empfaenger_fehlt(
    hass: HomeAssistant, loaded: MockConfigEntry, freezer: Any, gesendet: list[Any], caplog: Any
) -> None:
    hass.states.async_remove("notify.handy")
    await weiter(hass, freezer, 15)
    assert not gesendet
    assert caplog.text.count("fehlgeschlagen") == 1
    assert loaded.runtime_data.panel()["log"][0]["failed"]
    with pytest.raises(HomeAssistantError):
        await loaded.runtime_data.async_testmeldung()


async def test_testmeldung(hass: HomeAssistant, loaded: MockConfigEntry, gesendet: list[Any]) -> None:
    await hass.services.async_call(
        "button", "press", {"entity_id": "button.raumklima_testmeldung_senden"}, blocking=True
    )
    assert gesendet[0].data["title"] == "Testmeldung"


async def test_letzter_wert_gilt_weiter(hass: HomeAssistant, loaded: MockConfigEntry, freezer: Any) -> None:
    """Nicht verfügbar, lange still, neu geladen: Der letzte Wert zählt, mit Zeitangabe."""
    await weiter(hass, freezer, 1)
    for _ in range(14):
        freezer.tick(timedelta(hours=1))
        await weiter(hass, freezer, 1, bad=("unavailable", "unavailable"))
    bad, flur = loaded.runtime_data.panel()["rooms"]
    assert (bad["level"], bad["t"], bad["rh"]) == ("lueften", 22, 65)
    assert bad["valueFrom"] == pytest.approx((dt_util.utcnow() - timedelta(hours=14)).timestamp() * 1000, abs=2e6)
    assert flur["valueFrom"] is None
    assert await hass.config_entries.async_reload(loaded.entry_id)
    await hass.async_block_till_done()
    bad = loaded.runtime_data.panel()["rooms"][0]
    assert bad["t"] == 22
    assert bad["valueFrom"]
    await weiter(hass, freezer, 1)
    assert loaded.runtime_data.panel()["rooms"][0]["valueFrom"] is None


async def test_raumsensor_schweigt_mit_zahlenwert(hass: HomeAssistant, loaded: MockConfigEntry, freezer: Any) -> None:
    """Bis 24 Stunden gilt der letzte Wert, danach gibt es keine Bewertung mehr."""
    for stunden, stufe in ((23, "lueften"), (2, "keine_daten")):
        freezer.tick(timedelta(hours=stunden))
        stelle(hass, "aussen", 3, 85)
        async_fire_time_changed(hass)
        await hass.async_block_till_done()
        bad = loaded.runtime_data.panel()["rooms"][0]
        assert bad["level"] == stufe
        assert bad["valueFrom"]
        assert (bad["t"], bad["rh"]) == (22, 65)  # sichtbar bleibt der Wert immer
        assert bad["ah"] == pytest.approx(12.6, abs=0.1)
    assert bad["wall"] is None
    assert "seit über 24 Stunden" in bad["why"]
    assert hass.states.get("sensor.raumklima_bad_feuchte_kalteste_ecke").state == STATE_UNAVAILABLE
    assert hass.states.get("binary_sensor.raumklima_bad_schimmelgefahr").state != "on"
    await weiter(hass, freezer, 1)
    assert loaded.runtime_data.panel()["rooms"][0]["level"] == "lueften"


async def test_keine_schimmelwarnung_aus_fortgeschriebener_statistik(
    hass: HomeAssistant, entry: MockConfigEntry, mittag: None
) -> None:
    """Der Sensor schweigt seit 6 Tagen, die Statistik schreibt seinen feuchten Wert fort."""
    start = dt_util.utcnow() - timedelta(days=6)
    for name, unit, klasse, wert in (
        ("aussen_t", "°C", "temperature", 3), ("aussen_rf", "%", None, 85),
        ("bad_t", "°C", "temperature", 17), ("bad_rf", "%", None, 78),
    ):
        async_import_statistics(
            hass,
            {"source": "recorder", "statistic_id": f"sensor.{name}", "name": None, "unit_of_measurement": unit,
             "unit_class": klasse, "has_sum": False, "mean_type": StatisticMeanType.ARITHMETIC},
            [{"start": start + timedelta(hours=i), "mean": wert, "min": wert, "max": wert} for i in range(6 * 24)],
        )
    await async_wait_recording_done(hass)
    stelle(hass, "aussen", 3, 85)
    stelle(hass, "bad", "unavailable", "unavailable")
    entry.add_to_hass(hass)
    zeit = start.timestamp()
    await Store(hass, 1, f"raumklima.{entry.entry_id}").async_save(
        {"letzte_werte": {"sensor.bad_t": [17, zeit], "sensor.bad_rf": [78, zeit]}}
    )
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    raum = entry.runtime_data.raeume["id_bad"]
    assert raum.lage.stufe == "keine_daten"
    assert raum.lage.tage_in_folge == 0
    assert len(raum.stunden) == 2  # nur der erste Tag nach der letzten Meldung


async def test_aussensensor_faellt_aus(hass: HomeAssistant, loaded: MockConfigEntry, freezer: Any) -> None:
    await weiter(hass, freezer, 1, aussen=("unavailable", "unavailable"))
    assert hass.states.get("sensor.raumklima_bad_status").state == "lueften"
    freezer.tick(timedelta(hours=13))
    await weiter(hass, freezer, 1, aussen=("unavailable", "unavailable"))
    assert hass.states.get("sensor.raumklima_bad_status").state == "keine_daten"
    assert hass.states.get("sensor.raumklima_bad_absolute_feuchte").state == STATE_UNAVAILABLE
    panel = loaded.runtime_data.panel()
    bad, draussen = panel["rooms"][0], panel["outdoor"]
    assert "Außensensor" in bad["why"]
    assert (bad["t"], bad["rh"], bad["valueFrom"]) == (22, 65, None)
    assert (draussen["t"], draussen["rh"]) == (3, 85)
    assert draussen["valueFrom"]


async def test_kritische_zeit_und_neustart(hass: HomeAssistant, loaded: MockConfigEntry, freezer: Any) -> None:
    await weiter(hass, freezer, 60, flur=(17, 80))
    stunden = float(hass.states.get("sensor.raumklima_flur_kritische_stunden_heute").state)
    assert stunden == pytest.approx(1.0, abs=0.05)
    assert await hass.config_entries.async_reload(loaded.entry_id)
    await hass.async_block_till_done()
    assert float(hass.states.get("sensor.raumklima_flur_kritische_stunden_heute").state) == pytest.approx(stunden, abs=0.05)


async def test_vorgeschichte_aus_statistik(
    hass: HomeAssistant, entry: MockConfigEntry, mittag: None, hass_ws_client: Any
) -> None:
    """Nach dem Einrichten sind Kalender, Schimmelstufe und Verlauf sofort gefüllt."""
    stelle(hass, "aussen", 3, 85)
    stelle(hass, "bad", 17, 78)
    stelle(hass, "flur", 21, 45)
    start = dt_util.utcnow() - timedelta(days=6)
    for name, unit, klasse, wert in (
        ("aussen_t", "°C", "temperature", 3), ("aussen_rf", "%", None, 85),
        ("bad_t", "°C", "temperature", 17), ("bad_rf", "%", None, 78),
    ):
        async_import_statistics(
            hass,
            {"source": "recorder", "statistic_id": f"sensor.{name}", "name": None, "unit_of_measurement": unit,
             "unit_class": klasse, "has_sum": False, "mean_type": StatisticMeanType.ARITHMETIC},
            [{"start": start + timedelta(hours=i), "mean": wert, "min": wert, "max": wert} for i in range(6 * 24)],
        )
    await async_wait_recording_done(hass)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert hass.states.get("sensor.raumklima_bad_status").state == "schimmelgefahr"
    assert hass.states.get("binary_sensor.raumklima_bad_schimmelgefahr").state == "on"
    stelle(hass, "bad", "unavailable", "unavailable")
    loaded_store = entry.runtime_data.store
    assert await hass.config_entries.async_unload(entry.entry_id)
    await loaded_store.async_remove()  # kein Gedächtnis: Der Wert kommt aus der Statistik
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    assert entry.runtime_data.panel()["rooms"][0]["t"] == 17

    ws = await hass_ws_client(hass)
    for stunden in (24, 168, 720):
        await ws.send_json_auto_id({"type": "raumklima/history", "room": "id_bad", "hours": stunden})
        antwort = await ws.receive_json()
        assert antwort["success"]
        punkte = antwort["result"]["points"]
        assert len(punkte) >= 20
        assert punkte[0]["wall"] > 80


async def test_panel(hass: HomeAssistant, loaded: MockConfigEntry, freezer: Any, hass_ws_client: Any) -> None:
    assert "raumklima" in hass.data["frontend_panels"]
    ws = await hass_ws_client(hass)
    await ws.send_json_auto_id({"type": "raumklima/subscribe"})
    assert (await ws.receive_json())["success"]
    snap = (await ws.receive_json())["event"]
    assert [r["name"] for r in snap["rooms"]] == ["Bad", "Flur"]
    assert len(snap["rooms"][0]["days"]) == 14
    assert snap["rooms"][0]["entities"] == {"t": "sensor.bad_t", "rh": "sensor.bad_rf"}
    assert snap["outdoor"]["entities"] == {"t": "sensor.aussen_t", "rh": "sensor.aussen_rf"}
    assert snap["rooms"][1]["days"][-1]["h"] == 0  # Werte da, nichts kritisch
    assert snap["rooms"][1]["days"][0]["h"] is None  # vor der Einrichtung
    await ws.send_json_auto_id({"type": "raumklima/history", "room": "weg", "hours": 24})
    assert not (await ws.receive_json())["success"]


async def test_karte_wird_im_frontend_geladen(
    hass: HomeAssistant, loaded: MockConfigEntry, hass_client: Any
) -> None:
    """Die Karte fürs Dashboard kommt mit der Version in der Adresse und ist abrufbar."""
    url = f"/raumklima_static/raumklima-karte.js?v={VERSION}"
    assert url in hass.data["frontend_extra_module_url"].urls
    assert (await (await hass_client()).get(url)).status == 200


async def test_raum_entfernen_und_entladen(hass: HomeAssistant, loaded: MockConfigEntry) -> None:
    hass.config_entries.async_remove_subentry(loaded, "id_flur")
    await hass.async_block_till_done()
    assert hass.states.get("sensor.raumklima_flur_status") is None
    assert dr.async_get(hass).async_get_device_by_identifier(("raumklima", "id_flur"), loaded.entry_id) is None
    assert await hass.config_entries.async_unload(loaded.entry_id)
    assert "raumklima" not in hass.data["frontend_panels"]
    assert await hass.config_entries.async_remove(loaded.entry_id)


async def test_diagnose(hass: HomeAssistant, loaded: MockConfigEntry, hass_client: Any) -> None:
    result = await get_diagnostics_for_config_entry(hass, hass_client, loaded)
    assert not [k for k, v in result.items() if isinstance(v, dict) and "fehler" in v]
    assert result["options"]["empfaenger"] == "**REDACTED**"
    assert result["panel"]["rooms"][0]["name"] == "Bad"
    gewaehlt = {e["entity_id"]: e for e in result["gewaehlte_entitaeten"]}
    assert gewaehlt["sensor.bad_t"]["zustand"] == "22"
    assert "sensor.bad_t" in result["verlauf"]
