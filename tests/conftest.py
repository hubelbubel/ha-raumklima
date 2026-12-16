"""Gemeinsame Fixtures: echtes Home Assistant mit Recorder und gestellten Sensoren."""

from __future__ import annotations

from types import MappingProxyType
from typing import Any

from homeassistant.config_entries import ConfigSubentry
from homeassistant.core import HomeAssistant
from homeassistant.setup import async_setup_component
import pytest
from pytest_homeassistant_custom_component.common import MockConfigEntry, async_mock_service

from custom_components.raumklima.const import DOMAIN, STANDARD

AUSSEN = {"aussen_temperatur": "sensor.aussen_t", "aussen_feuchte": "sensor.aussen_rf"}


@pytest.fixture(autouse=True)
def umgebung(recorder_mock: Any, enable_custom_integrations: Any) -> None:
    """Recorder läuft, die Integration kommt aus custom_components."""


def stelle(hass: HomeAssistant, name: str, t: float | str, rf: float | str) -> None:
    """Setzt Temperatur und Feuchte eines Sensors."""
    hass.states.async_set(
        f"sensor.{name}_t", str(t), {"unit_of_measurement": "°C", "device_class": "temperature", "state_class": "measurement"}, force_update=True
    )
    hass.states.async_set(
        f"sensor.{name}_rf", str(rf), {"unit_of_measurement": "%", "device_class": "humidity", "state_class": "measurement"}, force_update=True
    )


def raum(name: str, daemmung: str = "gedaemmt", **extra: Any) -> ConfigSubentry:
    key = name.lower()
    return ConfigSubentry(
        data=MappingProxyType(
            {"temperatur": f"sensor.{key}_t", "feuchte": f"sensor.{key}_rf", "daemmung": daemmung, "korrektur": 0, "empfaenger": [], **extra}
        ),
        subentry_id=f"id_{key}",
        subentry_type="raum",
        title=name,
        unique_id=None,
    )


@pytest.fixture
async def sensoren(hass: HomeAssistant) -> None:
    await hass.config.async_update(language="de", time_zone="Europe/Berlin")
    assert await async_setup_component(hass, "http", {})
    stelle(hass, "aussen", 3, 85)
    stelle(hass, "bad", 22, 65)
    stelle(hass, "flur", 21, 45)
    hass.states.async_set("notify.handy", "unknown")


@pytest.fixture
def gesendet(hass: HomeAssistant) -> list[Any]:
    return async_mock_service(hass, "notify", "send_message")


@pytest.fixture
def entry(sensoren: None) -> MockConfigEntry:
    return MockConfigEntry(
        domain=DOMAIN,
        title="Raumklima",
        data=AUSSEN,
        options={**STANDARD, "empfaenger": ["notify.handy"], "ruhe_ab": "22:00:00", "ruhe_bis": "07:00:00"},
        subentries_data=[raum("Bad").as_dict(), raum("Flur").as_dict()],
    )


@pytest.fixture
def mittag(freezer: Any) -> None:
    """12 Uhr Ortszeit, außerhalb der Ruhezeit."""
    freezer.move_to("2026-12-16 11:00:00+00:00")


@pytest.fixture
async def loaded(hass: HomeAssistant, entry: MockConfigEntry, mittag: None) -> MockConfigEntry:
    """Eingerichtet und gestartet."""
    stelle(hass, "aussen", 3, 85)
    stelle(hass, "bad", 22, 65)
    stelle(hass, "flur", 21, 45)
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    return entry
