"""Admin-owned, independent of the shared 3D plan and connected browsers."""
import asyncio
import logging
import time
from datetime import timedelta
from uuid import uuid4

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.core import callback
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
from homeassistant.helpers.storage import Store

from .const import DOMAIN
from .rules import GROUPS, Gate, decide, validate

_LOGGER = logging.getLogger(__name__)
HISTORY_LIMIT = 120


class Coordinator:
    def __init__(self, hass):
        self.hass = hass
        self.store = Store(hass, 1, DOMAIN + ".coordination")
        self.journal = Store(hass, 1, DOMAIN + ".decisions")
        self.history_available = True
        self.config = {}
        self.status = {}
        self.history = []
        self.gates = {g: Gate() for g in GROUPS}
        self.revision = uuid4().hex
        self.lock = asyncio.Lock()
        self.stopped = False
        self.cancel_watch = None
        # Set by Captain Connect: rules that stop joint automation for these entities.
        self.paused = lambda *entities: []

    async def start(self):
        self.config = await self.store.async_load() or {}
        # The journal is display-only. Never restore commands, gates or current status.
        try:
            saved = await self.journal.async_load() or {}
            for group in GROUPS:
                entries = [item for item in saved.get("history", [])
                           if isinstance(item, dict) and item.get("group") == group
                           and isinstance(item.get("text"), str)
                           and isinstance(item.get("at"), int)]
                self.history.extend(entries[:HISTORY_LIMIT])
            self.history.sort(key=lambda item: item["at"], reverse=True)
        except Exception:
            _LOGGER.exception("Captain decision history could not be loaded")
            self.history_available = False
        for group, data in self.config.items():
            if group in GROUPS and data["rule"]["mode"] in ("live", "test"):
                self._append(group, "Steuerung neu gestartet", restart=True)
            if data["rule"]["mode"] == "live":
                self.gates[group].pause(time.monotonic())
        self.watch()
        self.cancel = async_track_time_interval(self.hass, self.tick, timedelta(seconds=30))

    @callback
    def watch(self):
        if self.cancel_watch:
            self.cancel_watch()
            self.cancel_watch = None
        ids = {i for data in self.config.values() for i in data["rule"]["covers"]}
        if ids:
            self.cancel_watch = async_track_state_change_event(self.hass, list(ids), self.moved)

    @callback
    def moved(self, event):
        old, new = event.data.get("old_state"), event.data.get("new_state")
        if old and new and old.state == new.state and old.attributes.get("current_position") == new.attributes.get("current_position"):
            return
        for group, data in self.config.items():
            if event.data["entity_id"] in data["rule"]["covers"]:
                self.gates[group].pause(time.monotonic())

    def stop(self):
        self.stopped = True
        self.cancel()
        if self.cancel_watch:
            self.cancel_watch()

    def inventory(self):
        result = {}
        for domain in ("shutter_captain", "heating_captain"):
            entries = self.hass.config_entries.async_entries(domain)
            if len(entries) != 1 or entries[0].state.value != "loaded":
                raise ValueError(domain)
            entry = entries[0]
            result[domain] = [entry.entry_id, str(entry.modified_at)]
        return result

    def thermostats(self, rule):
        plans = (self.hass.states.get(key) for key in rule["plans"])
        return [plan.attributes.get("climate_entity") for plan in plans if plan]

    def _append(self, group, text, restart=False):
        mode = self.config.get(group, {}).get("rule", {}).get("mode", "off")
        item = {"at": int(time.time()), "group": group, "text": text,
                "mode": mode, "restart": restart}
        self.history.insert(0, item)
        count = 0
        for i, row in enumerate(self.history):
            if row["group"] == group:
                count += 1
                if count > HISTORY_LIMIT:
                    self.history.pop(i)
                    break
        if self.history_available:
            self.journal.async_delay_save(lambda: {"history": self.history.copy()}, 1)

    def record(self, group, text):
        previous = self.status.get(group)
        if previous == text:
            return
        self.status[group] = text
        # Keep the live countdown accurate without evicting earlier decisions.
        if previous and previous.startswith("Fahrpause · ") and text.startswith("Fahrpause · "):
            try:
                if int(text.split()[2]) < int(previous.split()[2]):
                    return
            except (ValueError, IndexError):
                pass
        self._append(group, text)

    async def save(self, msg):
        group, rule = msg["group"], msg["rule"]
        validate(rule)
        async with self.lock:
            if self.stopped or msg["revision"] != self.revision:
                raise ValueError("Stand geändert. Dialog neu öffnen.")
            inventory = {}
            if rule["mode"] != "off":
                inventory = self.inventory()
                if rule["mode"] == "live" and msg.get("confirm") is not True:
                    raise ValueError("Freigabe fehlt")
                for other, item in self.config.items():
                    if other != group and item["rule"]["mode"] != "off" and set(rule["covers"]).intersection(item["rule"]["covers"]):
                        raise ValueError("Rollladen bereits einer anderen Gruppe zugeordnet")
            updated = {**self.config, group: {"rule": rule, "inventory": inventory}}
            await self.store.async_save(updated)
            self.config = updated
            self.revision = uuid4().hex
            # A user editing thresholds must not erase a movement hold.
            gate = self.gates[group]
            gate.sent = gate.pending = None
            if not self.stopped:
                self.watch()
            self.record(group, {"off":"Aus", "test":"Testlauf gestartet", "live":"Automatik freigegeben"}[rule["mode"]])

    async def tick(self, _now):
        if self.lock.locked() or self.stopped:
            return
        async with self.lock:
            for group, data in self.config.items():
                rule = data["rule"]
                if self.stopped:
                    return
                if rule["mode"] == "off":
                    self.record(group, "Aus")
                    continue
                try:
                    validate(rule)
                    if group not in GROUPS:
                        continue
                    if self.inventory() != data["inventory"]:
                        action, reason = None, "Captain-Konfiguration geändert · erneut freigeben"
                    else:
                        action, reason = decide(self.hass.states.get, group, rule, time.time())
                        if action and self.paused(*rule["covers"], *self.thermostats(rule)):
                            # The group service moves all covers at once, so the whole group waits.
                            action, reason = None, "Pausiert · Angaben der Captains weichen ab"
                except (KeyError, AttributeError, TypeError, ValueError, OverflowError):
                    action, reason = None, "Daten fehlen oder Captain nicht geladen"
                action, reason = self.gates[group].step(action, reason, time.monotonic())
                if not action:
                    self.record(group, reason)
                    continue
                if rule["mode"] == "test":
                    self.record(group, "Simulation · " + reason)
                    continue
                try:
                    async with asyncio.timeout(15):
                        await self.hass.services.async_call("shutter_captain", "command", {
                            "area": group, "device_type": "shutter", "action": action,
                        }, blocking=True)
                    self.record(group, "Gesendet · " + reason)
                except Exception:
                    self.record(group, "Befehl nicht bestätigt · Gruppe prüfen")
                    _LOGGER.exception("Captain group command failed for %s", group)


@websocket_api.websocket_command({
    vol.Required("type"): "fab3d/coordination",
    vol.Optional("save"): {
        vol.Required("group"): vol.In(GROUPS), vol.Required("rule"): dict,
        vol.Required("revision"): str, vol.Optional("confirm"): bool,
    },
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_coordination(hass, connection, msg):
    data = hass.data.get(DOMAIN)
    if not data or not hasattr(data, "coordinator"):
        connection.send_error(msg["id"], "not_loaded", "3D Captain nicht geladen")
        return
    engine = data.coordinator
    if "save" in msg:
        try:
            await engine.save(msg["save"])
        except (ValueError, KeyError) as err:
            connection.send_error(msg["id"], "invalid_rule", str(err))
            return
    connection.send_result(msg["id"], {
        "rules": {g: d["rule"] for g, d in engine.config.items()},
        "revision": engine.revision, "status": engine.status, "history": engine.history,
        "history_available": engine.history_available,
    })
