"""Gemeinsame Basis der Entitäten."""

from __future__ import annotations

from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN, VERSION
from .coordinator import Raum, RaumklimaCoordinator
from .klima import Lage


class ZentraleEntity(CoordinatorEntity[RaumklimaCoordinator]):
    """Entität am Gerät „Raumklima“ (Außenwerte, Testmeldung)."""

    _attr_has_entity_name = True

    def __init__(self, coordinator: RaumklimaCoordinator, key: str) -> None:
        super().__init__(coordinator)
        entry_id = coordinator.config_entry.entry_id
        self._attr_translation_key = key
        self._attr_unique_id = f"{entry_id}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry_id)},
            translation_key="zentrale",
            entry_type=DeviceEntryType.SERVICE,
            sw_version=VERSION,
        )


class RaumEntity(CoordinatorEntity[RaumklimaCoordinator]):
    """Entität eines Raums. Das Gerät heißt wie der Raum."""

    _attr_has_entity_name = True

    def __init__(self, coordinator: RaumklimaCoordinator, raum: Raum, key: str) -> None:
        super().__init__(coordinator)
        self.raum = raum
        self._attr_translation_key = key
        self._attr_unique_id = f"{raum.id}_{key}"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, raum.id)},
            translation_key="raum",
            translation_placeholders={"name": raum.name},
            entry_type=DeviceEntryType.SERVICE,
        )

    @property
    def lage(self) -> Lage:
        return self.coordinator.data[self.raum.id]

    @property
    def available(self) -> bool:
        return super().available and self.lage.punkt is not None
