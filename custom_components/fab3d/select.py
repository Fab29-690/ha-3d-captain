"""Selectors for automations, voice and dashboards: the 3D Captain style and the house mode."""
from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .access import async_require_admin
from .const import DOMAIN, SIGNAL_HOUSE, SIGNAL_UPDATED, STYLE_KEYS

AUTO = "auto"


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    async_add_entities([Fab3DStyleSelect(hass, entry), HouseModeSelect(hass.data[DOMAIN].house)])


class Fab3DStyleSelect(SelectEntity):
    _attr_has_entity_name = True
    _attr_translation_key = "style"
    _attr_icon = "mdi:palette"

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self._attr_unique_id = f"{entry.entry_id}_style"
        self._attr_name = "Style"

    @property
    def _settings(self) -> dict:
        data = self.hass.data.get(DOMAIN)
        return ((data.doc or {}).get("settings") or {}) if data else {}

    @property
    def options(self) -> list[str]:
        custom = list((self._settings.get("customStyles") or {}).keys())
        return [AUTO, *STYLE_KEYS, *custom]

    @property
    def current_option(self) -> str | None:
        s = self._settings
        if s.get("autoStyle"):
            return AUTO
        return s.get("style") or "neon"

    async def async_select_option(self, option: str) -> None:
        await async_require_admin(self.hass, self._context)
        data = self.hass.data[DOMAIN]
        if option == AUTO:
            data.async_patch_settings({"autoStyle": True})
        else:
            data.async_patch_settings({"style": option, "autoStyle": False})

    async def async_added_to_hass(self) -> None:
        @callback
        def updated(_payload):
            self.async_write_ha_state()

        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_UPDATED, updated))


class HouseModeSelect(SelectEntity):
    """The house mode. Unlike the style, everyone who lives here may choose it."""

    _attr_has_entity_name = True
    _attr_should_poll = False
    _attr_translation_key = "house_mode"

    def __init__(self, house) -> None:
        self.house = house
        self._attr_unique_id = f"{house.entry_id}_house_mode"

    @staticmethod
    def _option(mode: dict) -> str:
        """Built-in modes are translated by Home Assistant, added ones show their own name."""
        return mode["name"] or mode["id"]

    @property
    def options(self) -> list[str]:
        return [self._option(m) for m in self.house.modes() if not m["off"]]

    @property
    def current_option(self) -> str | None:
        mode = self.house.find(self.house.active)
        return self._option(mode) if mode else None

    @property
    def icon(self) -> str:
        mode = self.house.find(self.house.active)
        return mode["icon"] if mode else "mdi:home-switch-outline"

    @property
    def extra_state_attributes(self) -> dict:
        """The type lets an automation treat every added mode like the one it is based on."""
        mode = self.house.find(self.house.active)
        return {"mode_type": mode["base"] if mode else None, "return_time": self.house.until}

    async def async_select_option(self, option: str) -> None:
        await self.house.select(next(m["id"] for m in self.house.modes() if self._option(m) == option))

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_HOUSE, self.async_write_ha_state))
