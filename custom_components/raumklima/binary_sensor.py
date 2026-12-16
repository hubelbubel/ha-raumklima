"""Ja/Nein-Werte für Automationen: lüften, Schimmelgefahr."""

from __future__ import annotations

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .coordinator import Raum, RaumklimaConfigEntry, RaumklimaCoordinator
from .entity import RaumEntity
from .klima import HANDELN, RANG, Stufe

PARALLEL_UPDATES = 0


async def async_setup_entry(
    hass: HomeAssistant,
    entry: RaumklimaConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Legt je Raum beide Sensoren an."""
    coordinator = entry.runtime_data
    for raum in coordinator.raeume.values():
        async_add_entities(
            [LueftenSensor(coordinator, raum), SchimmelSensor(coordinator, raum)],
            config_subentry_id=raum.id,
        )


class LueftenSensor(RaumEntity, BinarySensorEntity):
    """An, wenn Lüften nötig ist und gerade hilft."""

    def __init__(self, coordinator: RaumklimaCoordinator, raum: Raum) -> None:
        super().__init__(coordinator, raum, "lueften")

    @property
    def is_on(self) -> bool:
        return RANG[self.lage.stufe] >= HANDELN and self.lage.lueften_hilft


class SchimmelSensor(RaumEntity, BinarySensorEntity):
    """An ab der Stufe „Schimmel droht“."""

    _attr_device_class = BinarySensorDeviceClass.PROBLEM

    def __init__(self, coordinator: RaumklimaCoordinator, raum: Raum) -> None:
        super().__init__(coordinator, raum, "schimmel")

    @property
    def is_on(self) -> bool:
        return RANG[self.lage.stufe] >= RANG[Stufe.SCHIMMEL_DROHT]
