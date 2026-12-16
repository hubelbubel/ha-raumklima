"""Einrichtung: Außensensor, dann Räume als Untereinträge; Meldungen und Grenzwerte als Optionen."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    ConfigSubentryFlow,
    OptionsFlow,
    SubentryFlowResult,
)
from homeassistant.const import CONF_NAME
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.selector import (
    EntitySelector,
    EntitySelectorConfig,
    NumberSelector,
    NumberSelectorConfig,
    NumberSelectorMode,
    SelectSelector,
    SelectSelectorConfig,
    TextSelector,
    TimeSelector,
)
import probatio

from .const import (
    CONF_ABSTAND,
    CONF_AUSSEN_RF,
    CONF_AUSSEN_T,
    CONF_DAEMMUNG,
    CONF_EMPFAENGER,
    CONF_GRENZE_ECKE,
    CONF_GRENZE_RAUM,
    CONF_GRENZE_TROCKENER,
    CONF_INNEN_RF,
    CONF_INNEN_T,
    CONF_KORREKTUR,
    CONF_PERSONEN,
    CONF_RUHE_AB,
    CONF_RUHE_BIS,
    DOMAIN,
    STANDARD,
    SUBENTRY_RAUM,
)
from .klima import DAEMMUNG
from .messwerte import messwert

TITLE = "Raumklima"


def _sensor(device_class: str) -> EntitySelector:
    return EntitySelector(
        EntitySelectorConfig(filter={"domain": "sensor", "device_class": device_class})
    )


def _entities(domain: str) -> EntitySelector:
    return EntitySelector(EntitySelectorConfig(filter={"domain": domain}, multiple=True))


def _zahl(low: float, high: float, step: float, unit: str) -> NumberSelector:
    return NumberSelector(
        NumberSelectorConfig(
            min=low, max=high, step=step, unit_of_measurement=unit, mode=NumberSelectorMode.BOX
        )
    )


def _pruefen(hass: HomeAssistant, user_input: Mapping[str, Any], *keys: str) -> dict[str, str]:
    """Jeder gewählte Sensor muss gerade einen Zahlenwert liefern."""
    return {
        key: "kein_wert"
        for key in keys
        if messwert(hass.states.get(user_input[key]), temperatur="temperatur" in key) is None
    }


AUSSEN_SCHEMA = probatio.Schema(
    {
        probatio.Required(CONF_AUSSEN_T): _sensor("temperature"),
        probatio.Required(CONF_AUSSEN_RF): _sensor("humidity"),
    }
)
RAUM_SCHEMA = probatio.Schema(
    {
        probatio.Required(CONF_NAME): TextSelector(),
        probatio.Required(CONF_INNEN_T): _sensor("temperature"),
        probatio.Required(CONF_INNEN_RF): _sensor("humidity"),
        probatio.Required(CONF_DAEMMUNG, default="ungedaemmt"): SelectSelector(
            SelectSelectorConfig(options=list(DAEMMUNG), translation_key=CONF_DAEMMUNG)
        ),
        probatio.Required(CONF_KORREKTUR, default=0): _zahl(-15, 15, 0.5, "%"),
        probatio.Optional(CONF_EMPFAENGER, default=list): _entities("notify"),
    }
)
OPTIONEN_SCHEMA = probatio.Schema(
    {
        probatio.Optional(CONF_EMPFAENGER, default=list): _entities("notify"),
        probatio.Optional(CONF_PERSONEN, default=list): _entities("person"),
        probatio.Required(CONF_RUHE_AB): TimeSelector(),
        probatio.Required(CONF_RUHE_BIS): TimeSelector(),
        probatio.Required(CONF_ABSTAND): _zahl(1, 24, 1, "h"),
        probatio.Required(CONF_GRENZE_ECKE): _zahl(60, 80, 1, "%"),
        probatio.Required(CONF_GRENZE_RAUM): _zahl(45, 75, 1, "%"),
        probatio.Required(CONF_GRENZE_TROCKENER): _zahl(0.5, 5, 0.1, "g/m³"),
    }
)


class RaumklimaConfigFlow(ConfigFlow, domain=DOMAIN):
    """Legt den Außensensor fest."""

    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> RaumklimaOptionsFlow:
        return RaumklimaOptionsFlow()

    @classmethod
    @callback
    def async_get_supported_subentry_types(
        cls, config_entry: ConfigEntry
    ) -> dict[str, type[ConfigSubentryFlow]]:
        return {SUBENTRY_RAUM: RaumSubentryFlow}

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = _pruefen(self.hass, user_input, CONF_AUSSEN_T, CONF_AUSSEN_RF)
            if not errors:
                return self.async_create_entry(title=TITLE, data=user_input, options=dict(STANDARD))
        return self.async_show_form(
            step_id="user",
            data_schema=self.add_suggested_values_to_schema(AUSSEN_SCHEMA, user_input),
            errors=errors,
        )

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        entry = self._get_reconfigure_entry()
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = _pruefen(self.hass, user_input, CONF_AUSSEN_T, CONF_AUSSEN_RF)
            if not errors:
                return self.async_update_and_abort(entry, data=user_input)
        return self.async_show_form(
            step_id="reconfigure",
            data_schema=self.add_suggested_values_to_schema(
                AUSSEN_SCHEMA, user_input or entry.data
            ),
            errors=errors,
        )


class RaumklimaOptionsFlow(OptionsFlow):
    """Meldungen und Grenzwerte."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        return self.async_show_form(
            step_id="init",
            data_schema=self.add_suggested_values_to_schema(
                OPTIONEN_SCHEMA, {**STANDARD, **self.config_entry.options}
            ),
        )


class RaumSubentryFlow(ConfigSubentryFlow):
    """Fügt einen Raum hinzu oder ändert ihn."""

    def _fehler(self, user_input: dict[str, Any], eigene_id: str | None) -> dict[str, str]:
        errors = _pruefen(self.hass, user_input, CONF_INNEN_T, CONF_INNEN_RF)
        for subentry_id, subentry in self._get_entry().subentries.items():
            if subentry_id == eigene_id:
                continue
            if subentry.title.casefold() == user_input[CONF_NAME].strip().casefold():
                errors[CONF_NAME] = "name_vergeben"
        return errors

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> SubentryFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = self._fehler(user_input, None)
            if not errors:
                name = user_input.pop(CONF_NAME).strip()
                return self.async_create_entry(title=name, data=user_input)
        return self.async_show_form(
            step_id="user",
            data_schema=self.add_suggested_values_to_schema(RAUM_SCHEMA, user_input),
            errors=errors,
        )

    async def async_step_reconfigure(
        self, user_input: dict[str, Any] | None = None
    ) -> SubentryFlowResult:
        subentry = self._get_reconfigure_subentry()
        errors: dict[str, str] = {}
        if user_input is not None:
            errors = self._fehler(user_input, subentry.subentry_id)
            if not errors:
                name = user_input.pop(CONF_NAME).strip()
                return self.async_update_and_abort(
                    self._get_entry(), subentry, title=name, data=user_input
                )
        return self.async_show_form(
            step_id="reconfigure",
            data_schema=self.add_suggested_values_to_schema(
                RAUM_SCHEMA, user_input or {CONF_NAME: subentry.title, **subentry.data}
            ),
            errors=errors,
        )
