"""Einrichtung, Räume und Optionen."""

from __future__ import annotations

import asyncio

from homeassistant.config_entries import SOURCE_USER
from homeassistant.core import HomeAssistant
from homeassistant.data_entry_flow import FlowResultType
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.raumklima.const import DOMAIN, STANDARD

from .conftest import AUSSEN, stelle

KUECHE = {"name": "Küche", "temperatur": "sensor.flur_t", "feuchte": "sensor.flur_rf", "daemmung": "ungedaemmt", "korrektur": 0}


async def test_einrichten_mit_fehler(hass: HomeAssistant, sensoren: None) -> None:
    stelle(hass, "aussen", "unavailable", 80)
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    result = await hass.config_entries.flow.async_configure(result["flow_id"], AUSSEN)
    assert result["errors"] == {"aussen_temperatur": "kein_wert"}
    stelle(hass, "aussen", 4, 80)
    result = await hass.config_entries.flow.async_configure(result["flow_id"], AUSSEN)
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert result["data"] == AUSSEN
    assert result["options"] == STANDARD


async def test_nur_einmal(hass: HomeAssistant, loaded: MockConfigEntry) -> None:
    result = await hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_USER})
    assert result["reason"] == "single_instance_allowed"


async def test_aussensensor_aendern(hass: HomeAssistant, loaded: MockConfigEntry) -> None:
    result = await loaded.start_reconfigure_flow(hass)
    neu = {"aussen_temperatur": "sensor.flur_t", "aussen_feuchte": "sensor.flur_rf"}
    result = await hass.config_entries.flow.async_configure(result["flow_id"], neu)
    await hass.async_block_till_done()
    assert result["reason"] == "reconfigure_successful"
    assert loaded.runtime_data.aussen.temperatur == 21


async def test_raum_hinzufuegen_und_aendern(hass: HomeAssistant, loaded: MockConfigEntry) -> None:
    flow = hass.config_entries.subentries
    result = await flow.async_init((loaded.entry_id, "raum"), context={"source": SOURCE_USER})
    result = await flow.async_configure(result["flow_id"], {**KUECHE, "name": "bad"})
    assert result["errors"] == {"name": "name_vergeben"}
    result = await flow.async_configure(result["flow_id"], KUECHE)
    assert result["type"] is FlowResultType.CREATE_ENTRY
    await hass.async_block_till_done()
    assert hass.states.get("sensor.raumklima_kuche_status").state == "gut"

    raum_id = next(s.subentry_id for s in loaded.subentries.values() if s.title == "Küche")
    result = await loaded.start_subentry_reconfigure_flow(hass, raum_id)
    result = await flow.async_configure(result["flow_id"], {**KUECHE, "korrektur": 15})
    await hass.async_block_till_done()
    assert result["reason"] == "reconfigure_successful"
    assert hass.states.get("sensor.raumklima_kuche_status").state == "lueften"


async def test_optionen(hass: HomeAssistant, loaded: MockConfigEntry) -> None:
    result = await hass.config_entries.options.async_init(loaded.entry_id)
    neu = {**STANDARD, "grenze_raum": 45, "empfaenger": ["notify.handy"]}
    result = await hass.config_entries.options.async_configure(result["flow_id"], neu)
    await hass.async_block_till_done()
    assert result["type"] is FlowResultType.CREATE_ENTRY
    assert hass.states.get("sensor.raumklima_flur_status").state == "lueften"


async def test_raeume_schnell_nacheinander(hass: HomeAssistant, loaded: MockConfigEntry) -> None:
    """Auch ein Raum, der während des Neuladens dazukommt, erscheint."""
    flow = hass.config_entries.subentries
    for name in ("Eins", "Zwei", "Drei", "Vier"):
        result = await flow.async_init((loaded.entry_id, "raum"), context={"source": SOURCE_USER})
        await flow.async_configure(result["flow_id"], {**KUECHE, "name": name})
        for _ in range(20):  # mitten ins Neuladen; die Uhr steht, deshalb kein echtes Warten
            await asyncio.sleep(0)
    await hass.async_block_till_done()
    assert len(loaded.runtime_data.raeume) == 6
    assert hass.states.get("sensor.raumklima_vier_status")
