"""Diagnose-Download: Einstellungen, Lage aller Räume und das Gedächtnis."""

from __future__ import annotations

from typing import Any

from homeassistant.components.diagnostics import async_redact_data
from homeassistant.core import HomeAssistant

from .const import CONF_EMPFAENGER, CONF_PERSONEN, VERSION
from .coordinator import RaumklimaConfigEntry

SCHWAERZEN = {CONF_EMPFAENGER, CONF_PERSONEN}


async def async_get_config_entry_diagnostics(
    hass: HomeAssistant, entry: RaumklimaConfigEntry
) -> dict[str, Any]:
    """Stellt die Diagnose zusammen. Handys und Personen sind geschwärzt."""
    coordinator = entry.runtime_data
    return {
        "version": VERSION,
        "entry": dict(entry.data),
        "options": async_redact_data(dict(entry.options), SCHWAERZEN),
        "rooms": [
            {"title": s.title, **async_redact_data(dict(s.data), SCHWAERZEN)}
            for s in entry.subentries.values()
        ],
        "sensors": {
            entity_id: {
                "state": state.state,
                "last_changed": state.last_changed.isoformat(),
                "last_reported": state.last_reported.isoformat(),
            }
            if (state := hass.states.get(entity_id))
            else None
            for entity_id in coordinator.sensoren()
        },
        "panel": coordinator.panel(),
        "memory": coordinator.speicherbar(),
    }
