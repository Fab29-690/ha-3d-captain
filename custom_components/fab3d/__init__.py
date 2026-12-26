"""3D Captain – a live 3D floor plan for Home Assistant.

Registers a sidebar panel and the custom:fab3d-card, keeps the floor plans in Home Assistant's
storage (shared by every user and wall tablet) and offers services to steer open screens.
"""
from __future__ import annotations

import logging
import os
import time
from typing import Any

import voluptuous as vol

from homeassistant.components import frontend, panel_custom, websocket_api
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.dispatcher import async_dispatcher_connect, async_dispatcher_send
from homeassistant.helpers.storage import Store

from .access import async_require_admin
from .const import (
    DOMAIN, PANEL_URL, SIGNAL_COMMAND, SIGNAL_UPDATED, STORAGE_KEY, STORAGE_VERSION, URL_BASE,
)
from .coordinator import Coordinator, ws_coordination
from .connect3 import Connect, ws_connect3, ws_twin
from .house import HouseMode, ws_house, ws_house_edit
from .vendor import async_prepare_three

_LOGGER = logging.getLogger(__name__)
PLATFORMS = [Platform.SELECT]
FRONTEND_DIR = os.path.join(os.path.dirname(__file__), "frontend")
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


class Fab3DData:
    """Runtime data: the plan document, its revision and the open screens."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self.store: Store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.doc: dict[str, Any] | None = None
        self.rev = 0
        self.screens: dict[str, dict[str, Any]] = {}
        self.backups: list[dict[str, Any]] = []

    async def async_load(self) -> None:
        data = await self.store.async_load() or {}
        self.doc = data.get("doc")
        self.rev = data.get("rev", 0)
        self.backups = data.get("backups", [])

    def _data(self) -> dict[str, Any]:
        return {"doc": self.doc, "rev": self.rev, "backups": self.backups[-20:]}

    @callback
    def async_set_doc(self, doc: dict[str, Any], backup: bool = False) -> int:
        if backup and self.doc:
            self.backups.append({"at": time.time(), "doc": self.doc})
            self.backups = self.backups[-20:]
        self.doc = doc
        self.rev += 1
        self.store.async_delay_save(self._data, 1)
        if hasattr(self, "captain_connect"):
            self.captain_connect.changed()
        async_dispatcher_send(self.hass, SIGNAL_UPDATED, {"rev": self.rev})
        return self.rev

    @callback
    def async_patch_settings(self, patch: dict[str, Any]) -> None:
        doc = dict(self.doc or {})
        doc["settings"] = {**(doc.get("settings") or {}), **patch}
        self.async_set_doc(doc)

    @callback
    def async_command(self, command: dict[str, Any]) -> None:
        async_dispatcher_send(self.hass, SIGNAL_COMMAND, command)


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    """Register the websocket API once."""
    for cmd in (ws_house, ws_house_edit, ws_twin, ws_connect3, ws_coordination, ws_connect, ws_get, ws_save, ws_subscribe, ws_screens, ws_backups, ws_restore):
        websocket_api.async_register_command(hass, cmd)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if entry.title in {"Fab3D", "Fab 3D", "Farb 3D"}:
        hass.config_entries.async_update_entry(entry, title="3D Captain")

    data = Fab3DData(hass)
    await data.async_load()
    data.house = HouseMode(hass, entry.entry_id)
    await data.house.async_load()
    hass.data[DOMAIN] = data

    mode = await async_prepare_three(hass, FRONTEND_DIR)
    _LOGGER.debug("3D Captain three.js mode: %s", mode)

    version = await hass.async_add_executor_job(_bundle_version)
    module_url = f"{URL_BASE}/fab3d.js?v={version}"
    if not hass.data.get(f"{DOMAIN}_static"):
        await _register_static(hass)
        hass.data[f"{DOMAIN}_static"] = True
    await panel_custom.async_register_panel(
        hass,
        frontend_url_path=PANEL_URL,
        webcomponent_name="fab3d-panel",
        sidebar_title="3D Captain",
        sidebar_icon="mdi:floor-plan",
        module_url=module_url,
        require_admin=False,
        config={"version": version},
    )
    # makes custom:fab3d-card available on every dashboard without adding a resource
    frontend.add_extra_js_url(hass, module_url)
    hass.data[f"{DOMAIN}_module_url"] = module_url

    data.coordinator = Coordinator(hass)
    await data.coordinator.start()
    _register_services(hass, data)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    adapter = Connect(hass, data, entry)
    try:
        await adapter.start()
    except Exception:
        adapter.stop()
        _LOGGER.warning("Captain Connect 3.0 unavailable; sharing disabled")
    else:
        data.captain_connect = adapter
        data.coordinator.paused = adapter.exchange.paused
        entry.async_on_unload(adapter.stop)
    entry.runtime_data = data
    data.house.start()
    entry.async_on_unload(data.house.close)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if not ok:
        return False
    hass.data[DOMAIN].coordinator.stop()
    if hasattr(hass.data[DOMAIN], "captain_connect"):
        hass.data[DOMAIN].captain_connect.stop()
    frontend.async_remove_panel(hass, PANEL_URL)
    url = hass.data.pop(f"{DOMAIN}_module_url", None)
    if url:
        frontend.remove_extra_js_url(hass, url)
    for svc in ("set_style", "reload_screens", "ask", "show", "announce"):
        hass.services.async_remove(DOMAIN, svc)
    hass.data.pop(DOMAIN, None)
    return ok


def _bundle_version() -> str:
    path = os.path.join(FRONTEND_DIR, "fab3d.js")
    try:
        return str(int(os.path.getmtime(path)))
    except OSError:
        return "0"


async def _register_static(hass: HomeAssistant) -> None:
    try:
        from homeassistant.components.http import StaticPathConfig

        await hass.http.async_register_static_paths([StaticPathConfig(URL_BASE, FRONTEND_DIR, False)])
    except ImportError:  # Home Assistant before 2024.7
        hass.http.register_static_path(URL_BASE, FRONTEND_DIR, cache_headers=False)


# ---------------------------------------------------------------- services
def _register_services(hass: HomeAssistant, data: Fab3DData) -> None:
    screen = vol.Optional("screen")

    async def set_style(call: ServiceCall) -> None:
        style = call.data["style"]
        if call.data.get("screen"):
            data.async_command({"cmd": "style", "style": style, "screen": call.data["screen"]})
        else:
            await async_require_admin(hass, call.context)
            data.async_patch_settings({"style": style, "autoStyle": False})

    async def reload_screens(call: ServiceCall) -> None:
        data.async_command({"cmd": "reload", "screen": call.data.get("screen")})

    async def ask(call: ServiceCall) -> None:
        # Open screens carry the request out with the rights of whoever is signed in there.
        await async_require_admin(hass, call.context)
        data.async_command({"cmd": "ask", "text": call.data["text"], "screen": call.data.get("screen")})

    async def announce(call: ServiceCall) -> None:
        data.async_command({"cmd": "announce", "message": call.data["message"], "speak": call.data.get("speak", True), "screen": call.data.get("screen")})

    async def show(call: ServiceCall) -> None:
        data.async_command({"cmd": "show", **{k: v for k, v in call.data.items()}})

    hass.services.async_register(DOMAIN, "set_style", set_style, vol.Schema({vol.Required("style"): cv.string, screen: cv.string}))
    hass.services.async_register(DOMAIN, "reload_screens", reload_screens, vol.Schema({screen: cv.string}))
    hass.services.async_register(DOMAIN, "ask", ask, vol.Schema({vol.Required("text"): cv.string, screen: cv.string}))
    hass.services.async_register(DOMAIN, "announce", announce, vol.Schema({vol.Required("message"): cv.string, vol.Optional("speak", default=True): cv.boolean, screen: cv.string}))
    hass.services.async_register(DOMAIN, "show", show, vol.Schema({
        vol.Optional("plan"): cv.string, vol.Optional("floor"): cv.string, vol.Optional("room"): cv.string,
        vol.Optional("entity_id"): cv.string, vol.Optional("camera"): cv.string, screen: cv.string,
    }))


# ---------------------------------------------------------------- websocket API
def _data(hass: HomeAssistant) -> Fab3DData | None:
    return hass.data.get(DOMAIN)


@websocket_api.websocket_command({vol.Required("type"): "fab3d/connect"})
@callback
def ws_connect(hass, connection, msg):
    """Report only the load states of the Captain integrations."""
    states = {}
    for domain in (DOMAIN, "shutter_captain", "heating_captain", "light_captain"):
        entries = hass.config_entries.async_entries(domain)
        enabled = [entry.state.value for entry in entries if entry.disabled_by is None]
        if "loaded" in enabled:
            states[domain] = "loaded"
        elif enabled:
            states[domain] = enabled[0]
        else:
            states[domain] = "disabled" if entries else "missing"
    connection.send_result(msg["id"], states)


@websocket_api.websocket_command({vol.Required("type"): "fab3d/get"})
@websocket_api.async_response
async def ws_get(hass, connection, msg):
    data = _data(hass)
    if data is None:
        connection.send_error(msg["id"], "not_loaded", "3D Captain is not set up")
        return
    connection.send_result(msg["id"], {"doc": data.doc, "rev": data.rev})


@websocket_api.websocket_command({
    vol.Required("type"): "fab3d/save",
    vol.Required("doc"): dict,
    vol.Optional("base_rev"): int,
    vol.Optional("backup"): bool,
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_save(hass, connection, msg):
    data = _data(hass)
    if data is None:
        connection.send_error(msg["id"], "not_loaded", "3D Captain is not set up")
        return
    base = msg.get("base_rev")
    if base is not None and base != data.rev:
        # another screen saved in between: refuse instead of overwriting it silently
        connection.send_error(msg["id"], "conflict", f"Plan was changed by another screen (rev {data.rev}, yours {base})")
        return
    rev = data.async_set_doc(msg["doc"], backup=msg.get("backup", False))
    connection.send_result(msg["id"], {"rev": rev})


@websocket_api.websocket_command({
    vol.Required("type"): "fab3d/subscribe",
    vol.Optional("screen"): str,
    vol.Optional("name"): str,
    vol.Optional("kind"): str,
    vol.Optional("template"): str,
})
@callback
def ws_subscribe(hass, connection, msg):
    """Push plan changes and commands to an open screen; the subscription also lists the screen."""
    data = _data(hass)
    if data is None:
        connection.send_error(msg["id"], "not_loaded", "3D Captain is not set up")
        return
    screen_id = msg.get("screen") or f"s{msg['id']}"
    data.screens[screen_id] = {
        "screen": screen_id, "name": msg.get("name") or "Bildschirm", "kind": msg.get("kind", "panel"),
        "template": msg.get("template"), "user": connection.user.name if connection.user else None, "since": time.time(),
    }

    @callback
    def forward_update(payload):
        connection.send_message(websocket_api.event_message(msg["id"], {"event": "updated", **payload}))

    @callback
    def forward_command(payload):
        target = payload.get("screen")
        if target and target != screen_id:
            return
        connection.send_message(websocket_api.event_message(msg["id"], {"event": "command", **payload}))

    unsubs = [
        async_dispatcher_connect(hass, SIGNAL_UPDATED, forward_update),
        async_dispatcher_connect(hass, SIGNAL_COMMAND, forward_command),
    ]

    @callback
    def unsubscribe():
        for u in unsubs:
            u()
        data.screens.pop(screen_id, None)

    connection.subscriptions[msg["id"]] = unsubscribe
    connection.send_result(msg["id"])


@websocket_api.websocket_command({vol.Required("type"): "fab3d/screens"})
@websocket_api.require_admin
@callback
def ws_screens(hass, connection, msg):
    """Names of screens and signed-in users, for administrators only."""
    data = _data(hass)
    connection.send_result(msg["id"], {"screens": list(data.screens.values()) if data else []})


@websocket_api.websocket_command({vol.Required("type"): "fab3d/backups"})
@callback
def ws_backups(hass, connection, msg):
    data = _data(hass)
    connection.send_result(msg["id"], {"backups": [{"index": i, "at": b["at"]} for i, b in enumerate(data.backups)] if data else []})


@websocket_api.websocket_command({vol.Required("type"): "fab3d/restore", vol.Required("index"): int})
@websocket_api.require_admin
@callback
def ws_restore(hass, connection, msg):
    data = _data(hass)
    if data is None or not (0 <= msg["index"] < len(data.backups)):
        connection.send_error(msg["id"], "not_found", "No such backup")
        return
    rev = data.async_set_doc(data.backups[msg["index"]]["doc"], backup=True)
    connection.send_result(msg["id"], {"rev": rev})
