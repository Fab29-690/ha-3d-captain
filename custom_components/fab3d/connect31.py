"""Captain Connect 3.1 for 3D Captain: what this plugin shares and what it reads.

The format itself lives in captain_contract.py. A 3.0 grant is withdrawn as soon as a bound device
moves, which would hide exactly the difference that 3.1 is meant to show. Here a grant covers one
room of one plan. Everything else comes from the plan itself.
"""
from homeassistant.helpers import area_registry, device_registry, entity_registry, floor_registry

from . import captain_contract as contract, captain_exchange
from .twin import geometry

DOMAIN = "fab3d"
PLACED = ("cover.", "climate.", "light.")


class House:
    """The active plan next to the Home Assistant registries."""

    def __init__(self, hass, doc):
        self.hass = hass
        self.areas, self.floors, self.entities, self.devices = (
            r.async_get(hass) for r in (area_registry, floor_registry, entity_registry, device_registry))
        doc = doc or {}
        self.overrides = {
            eid: item["area"] for eid, item in ((doc.get("captainDisplay") or {}).get("items") or {}).items()
            if isinstance(item, dict) and isinstance(item.get("area"), str) and item["area"]}
        self.plan = next((p for p in doc.get("plans") or []
                          if isinstance(p, dict) and p.get("id") == doc.get("activePlan")), {})
        self.model = geometry(self.plan) if self.plan else {}
        self.rooms, self.ambiguous = {}, set()
        for room in self.plan.get("rooms") or []:
            if not isinstance(room, dict) or room.get("outdoor") or not isinstance(room.get("id"), str):
                continue
            area = room.get("area")
            if not isinstance(area, str) or not contract.AREA.fullmatch(area) or not self.areas.async_get_area(area):
                continue
            if area in self.rooms:
                self.ambiguous.add(area)
            self.rooms[area] = room
        for area in self.ambiguous:
            del self.rooms[area]
        # A window belongs to a room only if it lies in an outer wall of exactly this room.
        owners = {}
        for rid, info in self.model.items():
            for window in info["windows"]:
                owners.setdefault(window["key"], []).append(rid)
        self.owner = {key: rids[0] for key, rids in owners.items() if len(rids) == 1}

    def floor(self, area):
        """The floor chosen in the plan, otherwise the floor of the Home Assistant area."""
        room = self.rooms[area]
        chosen = (self.model.get(room["id"]) or {}).get("haFloor")
        floor = chosen or self.areas.async_get_area(area).floor_id
        return floor if floor and self.floors.async_get_floor(floor) else None

    def binding(self, area):
        return [self.plan.get("id"), self.rooms[area]["id"], self.floor(area)]

    def identity(self, eid):
        """(source, area in Home Assistant), or None for an unknown or disabled entity."""
        entry = self.entities.async_get(eid) if isinstance(eid, str) and contract.ENTITY.fullmatch(eid) else None
        if not entry or entry.disabled_by or entry.hidden_by:
            return None
        device = self.devices.async_get(entry.device_id) if entry.device_id else None
        return (dict(entity_id=eid, entity_registry_id=entry.id, device_id=entry.device_id),
                entry.area_id or (device.area_id if device else None))


def granted(house, grants):
    """Released rooms that still are the same room in the same plan: area to detail flag."""
    result = {}
    for area, grant in grants.items():
        binding = grant.get("binding")
        if area in house.rooms and isinstance(binding, list) and binding[:2] == house.binding(area)[:2]:
            result[area] = grant.get("detail") is True
    return result


def _temperature(state):
    """The reported temperature in °C with its report time."""
    if not state or state.state in ("unknown", "unavailable") or state.attributes.get("restored"):
        return None, None
    when = getattr(state, "last_reported", None) or state.last_updated
    try:
        return contract.celsius(float(state.state), state.attributes.get("unit_of_measurement")), contract.utc(when)
    except ValueError:
        return None, None


def _contact(state):
    return {"on": "open", "off": "closed"}.get(state.state) if state else None


def snapshot(adapter, area_id=None):
    house_mode = getattr(adapter.data, "house", None)
    out = contract.Builder(DOMAIN, adapter.entry.entry_id, adapter.exchange.accepted if adapter.exchange else (),
                           house_mode.shared() if house_mode and not adapter.closed else None)
    if adapter.closed or not adapter.grants:
        return out.result()
    house = House(adapter.hass, adapter.data.doc)
    states = adapter.hass.states
    for area, detail in granted(house, adapter.grants).items():
        if area_id is not None and area != area_id:
            continue
        room, floor = house.rooms[area], house.floor(area)
        info = house.model.get(room["id"]) or {}
        placed = {}

        def add(field, value, kind, source=None, at=None, **extra):
            out.add(area, floor, contract.make(field, value, kind, at, **(source or {}), **extra))

        def place(eid, value=area):
            """The room stored in the plan. A room chosen in the device list wins."""
            if found := house.identity(eid):
                placed.setdefault(eid, (found[0], house.overrides.get(eid, value)))

        if info:
            add("room.floor_area", round(info["surface"], 3), "calculated")
            if detail and info["values"]["room.height"][0]:
                add("room.height", info["values"]["room.height"][0], "configured")
        sensor = room.get("temperatureEntity")
        if isinstance(sensor, str) and sensor.startswith("sensor.") and (found := house.identity(sensor)):
            place(sensor)
            # A sensor of another room must not pass as the temperature of this one.
            if found[1] == placed[sensor][1] == area:
                value, at = _temperature(states.get(sensor))
                add("room.temperature", value, "measured", found[0], at)
        for window in info.get("windows", ()):
            if house.owner.get(window["key"]) != room["id"]:
                continue
            cover = house.identity(window["cover"])
            source = cover[0] if cover else {}
            extra = {"object_id": window["id"]} if contract.OBJECT.fullmatch(str(window["id"])) else {}
            if cover:
                place(window["cover"])
            if not source and not extra:
                continue
            if window["area"]:
                add("window.area", round(window["area"], 3), "calculated", source, **extra)
            if not detail:
                continue
            if window["azimuth"] is not None:
                add("window.azimuth", round(window["azimuth"], 1), "configured", source, **extra)
            contact = house.identity(window["entity"])
            if contact and window["entity"].startswith("binary_sensor."):
                # A contact keeps its state until it reports, so it does not age.
                add("window.contact", _contact(states.get(window["entity"])), "measured", contact[0], contract.utc())
        if detail:
            for eid, *_ in info.get("devices", ()):
                if eid.startswith(PLACED):
                    place(eid)
            for eid, chosen in house.overrides.items():
                if chosen == area and eid.startswith(PLACED):
                    place(eid)
        for source, chosen in placed.values():
            add("device.area", chosen, "configured", source)
    return out.result()


# 3.1 field to the names used by the building twin. Stored settings are not live readings.
LIVE = {"window.contact": "window.state"}


def describe(entry, row, live=False):
    """Fill the partner row. A single bad value is left out, all others stay usable."""
    values, issues, _ = captain_exchange.read_partner(entry)
    usable = [v for v in values if contract.usable(v)]
    invalid = any(problem != "unknown_field" for problem, _ in issues)
    row.update(
        connect_version=contract.VERSION, capabilities=sorted({v["field"] for v in values}),
        status="connected" if values else "permission",
        error="partial" if invalid or len(usable) < len(values) else None,
        areas=sorted({v["area_id"] for v in values}),
        devices=sorted({v["source"]["device_id"] for v in usable if v["source"]["device_id"]}),
        entities=sorted({v["source"]["entity_id"] for v in usable if v["source"]["entity_id"]}))
    if live:
        row["readings"] = [
            dict(area=v["area_id"], key=LIVE.get(v["field"], v["field"]), value=v["value"], unit=v["unit"],
                 entity=v["source"]["entity_id"], at=v["at"],
                 # The twin treats "requested" as not yet applied. A thermostat setpoint is applied.
                 kind="calculated" if v["field"] == "heating.target" else v["kind"])
            for v in usable if v["kind"] != "configured"]
    return row
