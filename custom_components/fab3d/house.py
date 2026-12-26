"""House mode: the list of modes, the chosen one and who may see it.

Choosing a mode switches nothing here. It is stored, offered as a select entity and, once released,
sent to the other Captain plugins. They show whether their own mode suits it, and each of them adopts
the choice by itself only if somebody switched that on there. If its mode was changed by hand it asks
first: "adopt" is passed on here, the plugin itself decides and changes.

A mode with an empty house can carry the time of the return. It is sent along, so that every plugin can
prepare for it, and at that time the house mode goes back to "home" by itself.
"""
from __future__ import annotations

from datetime import datetime, timedelta
import re
from uuid import uuid4

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import entity_registry
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_point_in_utc_time
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from . import captain_contract as contract, captain_exchange
from .const import DOMAIN, SIGNAL_HOUSE

ICON = re.compile(r"mdi:[a-z0-9-]{1,60}")
FALLBACK_ICON = "mdi:home-outline"
MAX_MODES = 30
MAX_NAME = 40
WALL_CLOCK = re.compile(r"\d{4}-\d\d-\d\dT\d\d:\d\d")
SAME = object()
# Modes everybody has. The key is the type, the names only keep somebody from adding a double.
BUILT_IN = {
    "home": ("mdi:home-account", "Anwesend", "Home"),
    "away": ("mdi:home-export-outline", "Abwesend", "Away"),
    "vacation_home": ("mdi:palm-tree", "Urlaub zu Hause", "Holiday at home"),
    "vacation_away": ("mdi:airplane", "Verreist", "Travelling"),
    "guests": ("mdi:account-group", "Gäste", "Guests"),
    "homeoffice": ("mdi:laptop", "Homeoffice", "Home office"),
}
RESERVED = {"unknown", "unavailable", "none"}.union(
    *({key, german.casefold(), english.casefold()} for key, (_, german, english) in BUILT_IN.items()))


def clean(item, others=()):
    """A mode somebody added. Raises ValueError with a word the panel can explain."""
    if not isinstance(item, dict) or not isinstance(item.get("name"), str):
        raise ValueError("name")
    name = " ".join(item["name"].split())
    if not name or len(name) > MAX_NAME or not name.isprintable():
        raise ValueError("name")
    if name.casefold() in RESERVED | {o["name"].casefold() for o in others}:
        raise ValueError("double")
    if item.get("base") not in contract.BASES:
        raise ValueError("base")
    icon = item.get("icon") or FALLBACK_ICON
    if not isinstance(icon, str) or not ICON.fullmatch(icon):
        raise ValueError("icon")
    return dict(name=name, icon=icon, base=item["base"])


def clean_return(value):
    """The return as UTC text. It is entered in the time of the home, also by somebody still travelling."""
    if value is None:
        return None
    try:
        if not isinstance(value, str) or not WALL_CLOCK.fullmatch(value):
            raise ValueError
        now = dt_util.now()
        back = datetime.fromisoformat(value).replace(tzinfo=now.tzinfo)
        if not now < back <= now + timedelta(seconds=contract.MAX_RETURN):
            raise ValueError
    except (ValueError, OverflowError):
        raise ValueError("until") from None
    return contract.utc(back)


class HouseMode:
    """One per installation, stored apart from the plan so that restoring a plan never changes the mode."""

    def __init__(self, hass: HomeAssistant, entry_id: str) -> None:
        self.hass = hass
        self.entry_id = entry_id
        self.store = Store(hass, 1, f"{DOMAIN}.house.{entry_id}")
        self.active = None
        self.since = None
        # When the residents are back, in UTC. Only for a mode with an empty house.
        self.until = None
        self.timer = None
        self.running = False
        self.share = False
        self.off: list[str] = []
        self.custom: list[dict] = []
        # "Adopt", per plugin. Not stored: after a restart nobody expects an old answer to act.
        self.apply: dict[str, dict] = {}

    async def async_load(self) -> None:
        saved = await self.store.async_load()
        if not isinstance(saved, dict):
            return
        self.share = saved.get("share") is True
        self.off = [k for k in saved.get("off") or () if k in BUILT_IN]
        for item in saved.get("custom") or ():
            try:
                if contract.MODE.fullmatch(item["id"]) and item["id"] not in BUILT_IN:
                    self.custom.append(dict(clean(item, self.custom), id=item["id"]))
            except (KeyError, TypeError, ValueError):
                continue
        try:
            contract.age(saved.get("since"))
        except ValueError:
            return
        if self.find(saved.get("active")):
            self.active, self.since = saved["active"], saved["since"]
            try:
                contract.age(saved.get("until"))
                self.until = saved["until"] if self.leaves() else None
            except ValueError:
                pass

    async def _changed(self) -> None:
        if not self.leaves():
            self.until = None
        self._plan()
        await self.store.async_save(dict(
            active=self.active, since=self.since, until=self.until, share=self.share, off=self.off, custom=self.custom))
        adapter = getattr(self.hass.data.get(DOMAIN), "captain_connect", None)
        if adapter and adapter.exchange:
            adapter.exchange.refresh()
        # Without this hint the others would notice the choice within a minute. It carries no data.
        self.hass.bus.async_fire(captain_exchange.HOUSE_EVENT, {})
        async_dispatcher_send(self.hass, SIGNAL_HOUSE)

    # --- Return

    def start(self) -> None:
        """Begin to wait for the return. One that passed while Home Assistant was off counts at once."""
        self.running = True
        self._plan()

    def close(self) -> None:
        self.running = False
        self._plan()

    @callback
    def _plan(self) -> None:
        if self.timer:
            self.timer()
        self.timer = async_track_point_in_utc_time(
            self.hass, self._returned, dt_util.parse_datetime(self.until)) if self.running and self.until else None

    async def _returned(self, _now) -> None:
        """Back to normal. Without a visible mode for it the vacation stays until somebody chooses."""
        self.timer = None
        if home := contract.back_home([m for m in self.modes() if not m["off"]]):
            await self.select(home["id"])

    def leaves(self) -> bool:
        """Whether the house is empty in the chosen mode, so that a return makes sense."""
        mode = self.find(self.active)
        return bool(mode and mode["base"] in contract.RETURNS)

    # --- Modes

    def modes(self) -> list[dict]:
        return [*(dict(id=key, name=None, icon=icon, base=key, off=key in self.off)
                  for key, (icon, *_) in BUILT_IN.items()),
                *(dict(item, off=False) for item in self.custom)]

    def find(self, mode) -> dict | None:
        return next((m for m in self.modes() if m["id"] == mode and not m["off"]), None)

    async def select(self, mode, until=SAME) -> None:
        """until: wall clock time of the return, None for an open end. A moved return is no new choice."""
        chosen = self.find(mode)
        if not chosen:
            raise ValueError("missing")
        back = (self.until if mode == self.active else None) if until is SAME else clean_return(until)
        if back and chosen["base"] not in contract.RETURNS:
            raise ValueError("until")
        if mode == self.active and back == self.until:
            return
        if mode != self.active:
            self.active, self.since, self.apply = mode, contract.utc(), {}
        self.until = back
        await self._changed()

    async def edit(self, *, share=None, off=None, mode=None, remove=None) -> None:
        """Check everything first, then store. The chosen mode can neither be hidden nor removed."""
        custom = [dict(m) for m in self.custom]
        if off is not None and (not set(off) <= set(BUILT_IN) or self.active in off or len(set(off)) == len(BUILT_IN)):
            raise ValueError("active")
        if remove is not None:
            if remove == self.active:
                raise ValueError("active")
            custom = [m for m in custom if m["id"] != remove]
            if len(custom) == len(self.custom):
                raise ValueError("missing")
        if mode is not None:
            key = mode.get("id")
            old = next((m for m in custom if m["id"] == key), None)
            if key is not None and old is None:
                raise ValueError("missing")
            item = clean(mode, [m for m in custom if m is not old])
            if old is not None:
                old.update(item)
            elif len(custom) >= MAX_MODES:
                raise ValueError("many")
            else:
                custom.append(dict(item, id="mode_" + uuid4().hex[:12]))
        self.custom = custom
        if off is not None:
            self.off = sorted(set(off))
        if share is not None:
            self.share = share
        await self._changed()

    # --- Captain Connect

    def shared(self) -> dict | None:
        """The block for the other plugins, or None while nothing is chosen or released."""
        mode = self.find(self.active) if self.share else None
        if not mode:
            return None
        self.apply = {p: a for p, a in self.apply.items() if contract.age(a["at"]) < contract.SETTLE}
        return contract.house(mode["id"], name=mode["name"], base=mode["base"], since=self.since,
                              modes=[m for m in self.modes() if not m["off"]], apply=dict(self.apply),
                              until=self.until)

    async def adopt(self, signature) -> None:
        """Ask one plugin to change to the house mode, only for this difference and only if it follows."""
        row = next((p for p in self.partners() if p.get("signature") == signature and p["follows"]), None)
        if row is None:
            raise ValueError("missing")
        self.apply[row["plugin_id"]] = dict(signature=signature, at=contract.utc())
        await self._changed()

    def prune(self, deviations) -> None:
        """An answer ends with its difference. The same difference later is a new question."""
        known = {d["signature"] for d in deviations}
        self.apply = {p: a for p, a in self.apply.items() if a["signature"] in known}

    def partners(self) -> list[dict]:
        """What the other plugins report and whether it suits the chosen mode.

        Before a mode is chosen and released there is nothing to compare: "reported" only shows what they released."""
        adapter = getattr(self.hass.data.get(DOMAIN), "captain_connect", None)
        exchange = adapter.exchange if adapter and not adapter.closed else None
        if exchange is None:
            return []
        compare = self.shared() is not None
        exchange.refresh()
        if not compare and not exchange.partners:
            return []
        houses = {h["plugin_id"]: h for h in exchange.houses}
        chosen = houses.get(DOMAIN)
        differences = {d["subject"]: d for d in exchange.deviations if d["rule"] == "house.mode"}
        rows = []
        for domain in contract.PLUGINS:
            if domain == DOMAIN:
                continue
            entries = self.hass.config_entries.async_entries(domain)
            row = dict(plugin_id=domain, mode=None, name=None, follows=None)
            if house := houses.get(domain):
                row.update(mode=house["mode"], name=house["name"], follows=house["follows"],
                           status="reported" if not compare else "unknown" if house["fits"] is None else "ok")
                if self.until and house["until"] == self.until:
                    row.update(returns=True, start=captain_exchange.local(house["start"]),
                               started=house["start"] is not None and contract.age(house["start"]) >= 0)
                if difference := differences.get(domain):
                    row.update(status="kept" if difference["accepted"] else "different",
                               signature=difference["signature"], accepted_by=difference["accepted_by"])
                    if self.apply.get(domain, {}).get("signature") == difference["signature"]:
                        row["status"] = "changing"
                elif chosen and contract.settling(chosen, house):
                    row["status"] = "changing"
            elif not entries:
                row["status"] = "missing"
            elif not any(captain_exchange.adapter_of(e) for e in entries):
                row["status"] = "unloaded"
            else:
                row["status"] = "error" if exchange.partners.get(domain, {}).get("status") == "error" else "silent"
            rows.append(row)
        return rows

    def state(self) -> dict:
        entity = entity_registry.async_get(self.hass).async_get_entity_id(
            "select", DOMAIN, f"{self.entry_id}_house_mode")
        # "back" is the return in the time of the home, ready to be shown and edited.
        return dict(modes=self.modes(), active=self.active, since=self.since, share=self.share,
                    back=captain_exchange.local(self.until), entity_id=entity, partners=self.partners())


def _house(hass) -> HouseMode | None:
    return getattr(hass.data.get(DOMAIN), "house", None)


@websocket_api.websocket_command({
    vol.Required("type"): "fab3d/house",
    vol.Optional("select"): str,
    vol.Optional("until"): vol.Any(None, str),
    vol.Optional("adopt"): str,
    vol.Optional("accept"): {vol.Required("signature"): str, vol.Required("accepted"): bool},
})
@websocket_api.async_response
async def ws_house(hass, connection, msg):
    """Show and choose. Deliberately open to everyone who lives here, like a switch on the wall."""
    house = _house(hass)
    if house is None:
        connection.send_error(msg["id"], "not_loaded", "3D Captain is not set up")
        return
    try:
        if "select" in msg or "until" in msg:
            await house.select(msg.get("select", house.active), msg.get("until", SAME))
        if "adopt" in msg:
            await house.adopt(msg["adopt"])
        if "accept" in msg:
            signature = msg["accept"]["signature"]
            # Only the answer about a house mode. All other confirmations stay with administrators.
            if not any(p.get("signature") == signature for p in house.partners()):
                raise ValueError("missing")
            await hass.data[DOMAIN].captain_connect.accept(signature, msg["accept"]["accepted"])
    except ValueError as err:
        connection.send_error(msg["id"], str(err), "House mode")
        return
    connection.send_result(msg["id"], house.state())


@websocket_api.websocket_command({
    vol.Required("type"): "fab3d/house_edit",
    vol.Optional("share"): bool,
    vol.Optional("off"): [str],
    vol.Optional("remove"): str,
    vol.Optional("mode"): {vol.Optional("id"): str, vol.Required("name"): str, vol.Required("base"): str,
                           vol.Optional("icon"): str},
})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_house_edit(hass, connection, msg):
    house = _house(hass)
    if house is None:
        connection.send_error(msg["id"], "not_loaded", "3D Captain is not set up")
        return
    try:
        await house.edit(**{k: msg[k] for k in ("share", "off", "remove", "mode") if k in msg})
    except ValueError as err:
        connection.send_error(msg["id"], str(err), "House mode")
        return
    connection.send_result(msg["id"], house.state())
