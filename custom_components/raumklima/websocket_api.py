"""WebSocket-Schnittstelle für das Panel."""

from __future__ import annotations

from typing import Any

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
import probatio

from .const import DOMAIN
from .coordinator import RaumklimaCoordinator


def _coordinator(hass: HomeAssistant) -> RaumklimaCoordinator | None:
    entries = hass.config_entries.async_loaded_entries(DOMAIN)
    return entries[0].runtime_data if entries else None


@callback
def async_register(hass: HomeAssistant) -> None:
    """Meldet die Befehle an."""
    websocket_api.async_register_command(hass, ws_subscribe)
    websocket_api.async_register_command(hass, ws_history)


@websocket_api.websocket_command({probatio.Required("type"): f"{DOMAIN}/subscribe"})
@callback
def ws_subscribe(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Schickt die Lage sofort und nach jeder Bewertung."""
    coordinator = _coordinator(hass)
    if coordinator is None:
        connection.send_error(msg["id"], "not_loaded", "Raumklima ist nicht geladen.")
        return

    @callback
    def senden() -> None:
        connection.send_message(websocket_api.event_message(msg["id"], coordinator.panel()))

    connection.subscriptions[msg["id"]] = coordinator.async_add_listener(senden)
    connection.send_result(msg["id"])
    senden()


@websocket_api.websocket_command(
    {
        probatio.Required("type"): f"{DOMAIN}/history",
        probatio.Required("room"): str,
        probatio.Required("hours"): probatio.In([24, 168, 720]),
    }
)
@websocket_api.async_response
async def ws_history(
    hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict[str, Any]
) -> None:
    """Verlauf eines Raums."""
    coordinator = _coordinator(hass)
    if coordinator is None or msg["room"] not in coordinator.raeume:
        connection.send_error(msg["id"], "not_found", "Diesen Raum gibt es nicht.")
        return
    connection.send_result(msg["id"], await coordinator.async_verlauf(msg["room"], msg["hours"]))
