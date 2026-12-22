"""Diagnose-Download: Einstellungen, Lage aller Räume und das Gedächtnis."""

from __future__ import annotations

from typing import Any

from homeassistant.core import HomeAssistant

from .const import CONF_EMPFAENGER, CONF_PERSONEN, VERSION
from .coordinator import RaumklimaConfigEntry
from .diagnose import async_diagnose


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: RaumklimaConfigEntry
) -> dict[str, Any]:
    """Stellt die Diagnose zusammen. Handys und Personen sind geschwärzt."""
    return await async_diagnose(
        hass,
        entry,
        VERSION,
        {
            "panel": lambda: entry.runtime_data.panel(),  # noqa: PLW0108
            "memory": lambda: entry.runtime_data.speicherbar(),  # noqa: PLW0108
        },
        quellen=lambda: entry.runtime_data.sensoren(),  # noqa: PLW0108
        geheim=(CONF_EMPFAENGER, CONF_PERSONEN),
    )
