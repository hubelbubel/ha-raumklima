"""Berechnete Werte je Raum und draußen."""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass

from homeassistant.components.sensor import (
    SensorDeviceClass,
    SensorEntity,
    SensorEntityDescription,
    SensorStateClass,
)
from homeassistant.const import (
    PERCENTAGE,
    UnitOfDensity,
    UnitOfTemperature,
    UnitOfTime,
)
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddConfigEntryEntitiesCallback

from .coordinator import Raum, RaumklimaConfigEntry, RaumklimaCoordinator
from .entity import RaumEntity, ZentraleEntity
from .klima import Lage, Stufe

PARALLEL_UPDATES = 0


@dataclass(frozen=True, kw_only=True)
class RaumSensorDescription(SensorEntityDescription):
    """Beschreibung mit Zugriff auf die Lage des Raums."""

    value_fn: Callable[[Lage], float | str | None]


SENSORS: tuple[RaumSensorDescription, ...] = (
    RaumSensorDescription(
        key="status",
        device_class=SensorDeviceClass.ENUM,
        options=[s.value for s in Stufe],
        value_fn=lambda x: x.stufe.value,
    ),
    RaumSensorDescription(
        key="absolute_feuchte",
        device_class=SensorDeviceClass.ABSOLUTE_HUMIDITY,
        native_unit_of_measurement=UnitOfDensity.GRAMS_PER_CUBIC_METER,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        value_fn=lambda x: round(x.punkt.innen_g, 2) if x.punkt else None,
    ),
    RaumSensorDescription(
        key="feuchte_ecke",
        device_class=SensorDeviceClass.HUMIDITY,
        native_unit_of_measurement=PERCENTAGE,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=0,
        value_fn=lambda x: round(x.punkt.ecke, 1) if x.punkt else None,
    ),
    RaumSensorDescription(
        key="temperatur_ecke",
        device_class=SensorDeviceClass.TEMPERATURE,
        native_unit_of_measurement=UnitOfTemperature.CELSIUS,
        state_class=SensorStateClass.MEASUREMENT,
        suggested_display_precision=1,
        entity_registry_enabled_default=False,
        value_fn=lambda x: round(x.punkt.wand_t, 1) if x.punkt else None,
    ),
    RaumSensorDescription(
        key="lueftungsdauer",
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.MINUTES,
        value_fn=lambda x: x.minuten,
    ),
    RaumSensorDescription(
        key="kritische_stunden",
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.HOURS,
        suggested_display_precision=1,
        value_fn=lambda x: round(x.stunden_heute, 2),
    ),
    RaumSensorDescription(
        key="kritische_tage",
        device_class=SensorDeviceClass.DURATION,
        native_unit_of_measurement=UnitOfTime.DAYS,
        value_fn=lambda x: x.tage_in_folge,
    ),
)


async def async_setup_entry(
    hass: HomeAssistant,
    entry: RaumklimaConfigEntry,
    async_add_entities: AddConfigEntryEntitiesCallback,
) -> None:
    """Legt die Sensoren an, je Raum am passenden Untereintrag."""
    coordinator = entry.runtime_data
    async_add_entities([AussenSensor(coordinator)])
    for raum in coordinator.raeume.values():
        async_add_entities(
            [RaumSensor(coordinator, raum, d) for d in SENSORS], config_subentry_id=raum.id
        )


class RaumSensor(RaumEntity, SensorEntity):
    """Ein berechneter Wert eines Raums."""

    entity_description: RaumSensorDescription

    def __init__(
        self, coordinator: RaumklimaCoordinator, raum: Raum, description: RaumSensorDescription
    ) -> None:
        super().__init__(coordinator, raum, description.key)
        self.entity_description = description

    @property
    def available(self) -> bool:
        # Der Status sagt selbst, dass Daten fehlen
        return self.entity_description.key == "status" or super().available

    @property
    def native_value(self) -> float | str | None:
        return self.entity_description.value_fn(self.lage)


class AussenSensor(ZentraleEntity, SensorEntity):
    """Absolute Feuchte draußen."""

    _attr_device_class = SensorDeviceClass.ABSOLUTE_HUMIDITY
    _attr_native_unit_of_measurement = UnitOfDensity.GRAMS_PER_CUBIC_METER
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_suggested_display_precision = 1

    def __init__(self, coordinator: RaumklimaCoordinator) -> None:
        super().__init__(coordinator, "aussen_absolut")

    @property
    def available(self) -> bool:
        return super().available and self.coordinator.aussen.absolut is not None

    @property
    def native_value(self) -> float | None:
        wert = self.coordinator.aussen.absolut
        return None if wert is None else round(wert, 2)
