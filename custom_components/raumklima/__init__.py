"""Raumklima: Lüftungsempfehlung und Schimmelwarnung aus absoluter Feuchte."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import DOMAIN, PANEL_URL, STATIC_URL, VERSION
from .coordinator import RaumklimaConfigEntry, RaumklimaCoordinator
from .websocket_api import async_register

PLATFORMS: list[Platform] = [Platform.BINARY_SENSOR, Platform.BUTTON, Platform.SENSOR]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Stellt Panel-Dateien und WebSocket-Befehle bereit."""
    async_register(hass)
    await hass.http.async_register_static_paths(
        [StaticPathConfig(STATIC_URL, str(Path(__file__).parent / "frontend"), True)]
    )
    # Karte für Dashboards, lädt auf jeder Seite
    frontend.add_extra_js_url(hass, f"{STATIC_URL}/raumklima-karte.js?v={VERSION}")
    return True


async def async_setup_entry(hass: HomeAssistant, entry: RaumklimaConfigEntry) -> bool:
    """Startet die Bewertung und zeigt das Panel in der Seitenleiste."""
    # Neue oder geänderte Räume und Optionen: neu laden. Schon vor dem Start anmelden, sonst geht
    # ein Raum verloren, der währenddessen dazukommt.
    entry.async_on_unload(entry.add_update_listener(_async_neu_laden))
    coordinator = RaumklimaCoordinator(hass, entry)
    await coordinator.async_config_entry_first_refresh()
    entry.runtime_data = coordinator
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL,
        webcomponent_name="raumklima-panel",
        sidebar_title="Raumklima",
        sidebar_icon="mdi:home-thermometer-outline",
        module_url=f"{STATIC_URL}/raumklima-panel.js?v={VERSION}",
        require_admin=False,
    )
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def _async_neu_laden(hass: HomeAssistant, entry: RaumklimaConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: RaumklimaConfigEntry) -> bool:
    """Nimmt Panel und Entitäten weg und speichert das Gedächtnis."""
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        frontend.async_remove_panel(hass, PANEL_URL)
        await entry.runtime_data.store.async_save(entry.runtime_data.speicherbar())
    return unloaded


async def async_remove_entry(hass: HomeAssistant, entry: RaumklimaConfigEntry) -> None:
    """Löscht das Gedächtnis mit der Integration."""
    await RaumklimaCoordinator(hass, entry).store.async_remove()
