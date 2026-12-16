"""Knopf für eine Testmeldung."""

from __future__ import annotations

from homeassistant.components.button import ButtonEntity
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .coordinator import RaumklimaConfigEntry, RaumklimaCoordinator
from .entity import ZentraleEntity

PARALLEL_UPDATES = 1


async def async_setup_entry(
    hass: HomeAssistant,
    entry: RaumklimaConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Legt den Knopf an."""
    async_add_entities([TestmeldungButton(entry.runtime_data)])


class TestmeldungButton(ZentraleEntity, ButtonEntity):
    """Schickt allen Empfängern eine Probe."""

    _attr_entity_category = EntityCategory.DIAGNOSTIC

    def __init__(self, coordinator: RaumklimaCoordinator) -> None:
        super().__init__(coordinator, "testmeldung")

    async def async_press(self) -> None:
        """Verschickt die Testmeldung."""
        await self.coordinator.async_testmeldung()
