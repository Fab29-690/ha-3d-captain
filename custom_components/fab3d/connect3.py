"""Captain Connect 3.0. Read-only data plane. No service calls."""
import asyncio
import inspect
import json
import math
import re
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

import voluptuous as vol
from .const import PANEL_URL
from .twin import geometry, version
from . import captain_contract, captain_exchange, connect31, connect_compat
from homeassistant.components import websocket_api
from homeassistant.core import callback
from homeassistant.helpers import area_registry, floor_registry, entity_registry, device_registry
from homeassistant.helpers.storage import Store

VERSION = "3.0"
SOURCE = "fab3d"
EVENT = "captain_connect_updated"
KNOWN = ("fab3d", "heating_captain", "shutter_captain", "light_captain")
CAP = "room.geometry"
TEMP = "room.temperature"
WINDOW = "window.geometry"


def now():
    return datetime.now(timezone.utc).isoformat()


def age(value):
    dt = datetime.fromisoformat(value)
    if dt.tzinfo is None or dt.utcoffset().total_seconds() != 0:
        raise ValueError
    return (datetime.now(timezone.utc) - dt).total_seconds()


def size(points):
    if not isinstance(points, list) or not 3 <= len(points) <= 10000:
        return None
    if not all(isinstance(p, list) and len(p) == 2 and all(
            type(x) in (float, int) and abs(x) < 1e6 for x in p) for p in points):
        return None
    result = abs(sum(x * points[i-1][1] - y * points[i-1][0]
                     for i, (x, y) in enumerate(points))) / 2
    return round(result, 3) or None


def metric(value, unit, kind, source, timestamp=None, quality=None):
    return dict(value=value, unit=unit, kind=kind, source=source,
                measured_at=timestamp, quality=quality or ("unavailable" if value is None else "ok"))


def temperature(state, ref):
    unit, stamp, val, quality = None, None, None, "unavailable"
    if state and not state.attributes.get("restored"):
        a = state.attributes
        unit = a.get("unit_of_measurement")
        if unit not in ("°C", "°F", "K"):
            unit = None
        if unit and a.get("device_class") == "temperature":
            try:
                stamp = (getattr(state, "last_reported", None) or state.last_updated).astimezone(timezone.utc).isoformat()
                number = float(state.state)
                if math.isfinite(number):
                    if -30 <= age(stamp) <= 1800:
                        val, quality = number, "ok"
                    else:
                        quality = "stale"
            except (TypeError, ValueError, AttributeError, OverflowError):
                pass
    return metric(val, unit, "measured", ref, stamp, quality)


def public_id(x):
    return isinstance(x, str) and bool(re.fullmatch(r"[a-z0-9_][a-z0-9_.-]{0,99}", x))


async def invoke(fn):
    result = fn()
    return await result if inspect.isawaitable(result) else result


def controls(manifest):
    return [k for k in manifest.get("controls",[]) if k in
            ("set_temperature","open_cover","close_cover","stop_cover","set_cover_position","set_cover_tilt_position")]


async def inspect_partner(entry,live=False):
    row = dict(plugin_id=entry.domain, config_entry_id=entry.entry_id,
               status="unloaded", capabilities=[], areas=[], devices=[], entities=[], last=None)
    if entry.state.value != "loaded" or entry.disabled_by:
        return row
    try:
        adapter = getattr(getattr(entry, "runtime_data", None), "captain_connect", None)
        if adapter is None:
            return dict(row, status="limited")
        if entry.domain in captain_contract.PLUGINS and captain_exchange.supported(adapter):
            m = adapter.get_manifest()
            row.update(plugin_version=m["plugin_version"], last=now())
            connect31.describe(entry, row, live)
            if live:
                row["controls"] = controls(m)
            return row
        async with asyncio.timeout(3):
            m = await invoke(adapter.get_manifest)
            if m["plugin_id"] != entry.domain:
                raise ValueError
            api = m["connect_version"]
            version = m["plugin_version"]
            if not all(isinstance(v, str) and re.fullmatch(r"[a-zA-Z0-9.+_-]{1,48}", v) for v in (api, version)):
                raise ValueError
            row.update(connect_version=api, plugin_version=version, last=now())
            if api != VERSION:
                return dict(row, status="incompatible" if api.split(".")[0] != "3" else "limited")
            caps = m["capabilities"]
            if not isinstance(caps, list) or len(caps)>2048 or not all(map(public_id,caps)):
                raise ValueError
            row["capabilities"] = caps
            if m["status"] in ("permission_required", "restricted"):
                return dict(row, status="permission")
            if m["status"] not in ("connected", "ready", "ok"):
                return dict(row, status="limited")
            if m.get("config_entry_id",entry.entry_id) != entry.entry_id:
                raise ValueError
            snap = await invoke(adapter.get_snapshot)
            if entry.domain in ("shutter_captain","heating_captain","light_captain"):
                snap = connect_compat.canonical(snap, entry.domain, entry.entry_id)
            if snap["schema_version"] != VERSION or snap["plugin_id"] != entry.domain:
                raise ValueError
            if not -30 <= age(snap["generated_at"]) <= 300:
                return dict(row, status="error", error="stale")
            rooms = snap["rooms"]
            if not isinstance(rooms, list) or len(rooms)>2000:
                raise ValueError
            areas, devices, entities = set(), set(), set()
            degraded = False
            readings=[]
            for room in rooms:
                if (not public_id(room["area_id"]) or not isinstance(room["capabilities"], dict)
                        or room["area_id"] in areas or (room["floor_id"] is not None and not public_id(room["floor_id"]))):
                    raise ValueError
                areas.add(room["area_id"])
                for key, items in room["capabilities"].items():
                    if key not in caps or not isinstance(items, list) or len(items)>1024:
                        raise ValueError
                    for item in items:
                        ref = item["source"]
                        if (not isinstance(ref, dict) or ref.get("plugin_id")!=entry.domain
                                or ref.get("config_entry_id")!=entry.entry_id
                                or item["kind"] not in ("measured","calculated","estimated","requested")):
                            raise ValueError
                        if not {"value","unit","measured_at"} <= item.keys():
                            raise ValueError
                        if item["quality"]=="ok" and (item["value"] is None or
                                (item["kind"]=="measured" and not item["measured_at"])):
                            raise ValueError
                        if item["quality"] not in ("ok","stale","unavailable","unknown"):
                            raise ValueError
                        if item["quality"] != "ok":
                            degraded = True
                            continue
                        if item.get("measured_at") and not -30 <= age(item["measured_at"]) <= 1800:
                            degraded = True
                            continue
                        if public_id(ref.get("device_id")):
                            devices.add(ref["device_id"])
                        if public_id(ref.get("entity_id")):
                            entities.add(ref["entity_id"])
                        if live and entry.domain in ("heating_captain","shutter_captain","light_captain"):
                            value=item["value"]
                            if not isinstance(value,(int,float,str,bool)) or len(str(value))>96:
                                continue
                            unit=item.get("unit")
                            if unit is not None and (not isinstance(unit,str) or len(unit)>16):
                                continue
                            field = item.get("field")
                            live_key = connect_compat.live_key(key,field)
                            if not live_key:
                                continue
                            readings.append(dict(area=room["area_id"],key=live_key,value=value,unit=unit,
                                entity=ref.get("entity_id") if public_id(ref.get("entity_id")) else None,
                                kind=item["kind"],at=item.get("measured_at")))
            if live:
                row["readings"]=readings
                row["controls"]=controls(m)
            return dict(row, status="connected", error="partial" if degraded else None, areas=sorted(areas),
                        devices=sorted(devices), entities=sorted(entities))
    except PermissionError:
        return dict(row, status="permission")
    except TimeoutError:
        return dict(row, status="error", error="timeout")
    except Exception:
        return dict(row, status="error", error="invalid")


class Connect:
    def __init__(self, hass, data, entry):
        self.hass, self.data, self.entry = hass, data, entry
        self.store = Store(hass, 1, SOURCE + ".connect3." + entry.entry_id)
        self.confirmed = Store(hass, 1, SOURCE + ".connect31." + entry.entry_id)
        self.exchange = None
        self.grants = {}
        self.lock = asyncio.Lock()
        self.pending = None
        self.expiry = None
        self.closed = False
        self.cancel = []
        self.previous = {}
        self.watched = set()
        self.contacts = {}
        self.plan_cache = None
        self.revision = uuid4().hex

    async def start(self):
        self.version = await self.hass.async_add_executor_job(
            lambda: json.loads(Path(__file__).with_name("manifest.json").read_text(encoding="utf-8-sig"))["version"])
        saved = await self.store.async_load()
        if isinstance(saved, dict):
            self.grants = {k:v for k,v in saved.items() if public_id(k) and isinstance(v,dict)}
        for name in ("state_changed","area_registry_updated","floor_registry_updated",
                     "device_registry_updated","entity_registry_updated"):
            self.cancel.append(self.hass.bus.async_listen(name,self.changed))
        self.cancel.append(self.hass.bus.async_listen(EVENT,self.received))
        self.last = {}
        self.flush()
        registries = tuple(r.async_get(self.hass) for r in (entity_registry,device_registry,area_registry,floor_registry))
        accepted = await self.confirmed.async_load()
        self.exchange = captain_exchange.Exchange(
            self.hass, SOURCE, self.entry.entry_id, self.own_snapshot, registries, "homeassistant://" + PANEL_URL,
            accepted=accepted if isinstance(accepted,list) else (), changed=self.compared)
        self.exchange.start()

    @callback
    def received(self, event):
        source = event.data.get("source")
        try:
            if not -30 <= age(event.data.get("timestamp")) <= 300:
                return
        except (ValueError,TypeError):
            return
        if (event.data.get("schema_version")==VERSION and source!=SOURCE and public_id(source)
                and len(self.last)<128 and isinstance(event.data.get("area_ids"),list)
                and isinstance(event.data.get("changed_capabilities"),list)):
            self.last[source]=now()

    @callback
    def changed(self,event=None):
        if not event or event.event_type!="state_changed":
            self.revision=uuid4().hex
        if event and event.event_type=="state_changed" and event.data.get("entity_id") not in self.watched:
            return
        if not self.closed and self.pending is None:
            self.pending=self.hass.loop.call_later(1,self.flush)

    def stop(self):
        if self.closed:
            return
        self.closed=True
        if self.exchange:
            self.exchange.close()
        if self.expiry:
            self.expiry.cancel()
        if self.pending:
            self.pending.cancel()
        for cancel in self.cancel:
            cancel()
        self.cancel.clear()

    def scan(self):
        ar,fr,er,dr=(registry.async_get(self.hass) for registry in
                     (area_registry,floor_registry,entity_registry,device_registry))
        doc=self.data.doc or {}
        overrides=(doc.get("captainDisplay") or {}).get("items") or {}
        found,issues={},set()
        for eid, override in overrides.items():
            if not isinstance(override,dict) or not override.get("area"):
                continue
            row=er.async_get(eid)
            device=dr.async_get(row.device_id) if row and row.device_id else None
            if not row or (row.area_id or getattr(device,"area_id",None))!=override["area"]:
                issues.add("conflict")
        for plan in doc.get("plans") or []:
            if not isinstance(plan,dict) or plan.get("id")!=doc.get("activePlan"):
                continue
            if self.plan_cache is None or self.plan_cache[0] is not plan or self.plan_cache[1]!=getattr(self.data,"rev",0):
                self.plan_cache=(plan,getattr(self.data,"rev",0),geometry(plan))
            model=self.plan_cache[2]
            for room in plan.get("rooms") or []:
                if not isinstance(room,dict) or room.get("outdoor"):
                    continue
                area=room.get("area")
                reg=ar.async_get_area(area) if public_id(area) else None
                if not reg or not isinstance(room.get("id"),str):
                    issues.add("unknown_area")
                    continue
                if area in found:
                    issues.add("duplicate_area")
                    found[area]=None
                    continue
                floor=reg.floor_id
                if floor and not fr.async_get_floor(floor):
                    issues.add("unknown_floor")
                    floor=None
                source=dict(plugin_id=SOURCE,config_entry_id=self.entry.entry_id)
                detail=model.get(room["id"])
                if detail and detail["haFloor"] and detail["haFloor"]!=floor:
                    issues.add("conflict")
                    continue
                values={CAP:[metric(size(room.get("points")),"m²","calculated",source)]}
                key=[plan.get("id"),room["id"],floor]
                entity=room.get("temperatureEntity")
                if isinstance(entity,str) and entity.startswith("sensor."):
                    row=er.async_get(entity)
                    device=dr.async_get(row.device_id) if row and row.device_id else None
                    actual=(row.area_id or getattr(device,"area_id",None)) if row else None
                    if not row or row.disabled_by or row.hidden_by or row.entity_category or (row.device_id and not device):
                        issues.add("missing_sensor")
                    elif actual!=area or (overrides.get(entity) or {}).get("area") not in (area,None,""):
                        issues.add("conflict")
                    else:
                        ref=dict(source,entity_id=entity,entity_registry_id=row.id,device_id=row.device_id)
                        key.extend([row.id,row.device_id])
                        values[TEMP]=[temperature(self.hass.states.get(entity),ref)]
                for win in plan.get("openings") or []:
                    if not isinstance(win,dict) or win.get("kind")!="window" or win.get("floorId")!=room.get("floorId"):
                        continue
                    cover=win.get("cover")
                    row=er.async_get(cover) if isinstance(cover,str) and cover.startswith("cover.") else None
                    if not row or row.disabled_by or row.hidden_by:
                        continue
                    device=dr.async_get(row.device_id) if row.device_id else None
                    if row.device_id and not device:
                        continue
                    if (row.area_id or getattr(device,"area_id",None))!=area:
                        continue
                    if (overrides.get(cover) or {}).get("area") not in (area,None,""):
                        issues.add("conflict")
                        continue
                    w,h=win.get("width"),win.get("height")
                    if all(type(x) in (float,int) and 0<x<100 for x in (w,h)):
                        ref=dict(source,entity_id=cover,entity_registry_id=row.id,device_id=row.device_id)
                        values.setdefault(WINDOW,[]).append(metric(round(w*h,3),"m²","calculated",ref))
                        key.extend([row.id,row.device_id])
                binding=dict(binding=key)
                if detail and self.grants.get(area,{}).get("detail"):
                    binding["detail"]=True
                    binding["devices"]=[]
                    for field,(v,unit) in detail["values"].items():
                        values[field]=[metric(v,unit,"calculated",source)]
                    for eid,x,y,z in detail["devices"]:
                        dev=er.async_get(eid)
                        if not dev or dev.disabled_by or dev.hidden_by or dev.entity_category:
                            continue
                        parent=dr.async_get(dev.device_id) if dev.device_id else None
                        if (dev.area_id or getattr(parent,"area_id",None))!=area or (overrides.get(eid) or {}).get("area") not in (area,None,""):
                            issues.add("conflict")
                            continue
                        binding["devices"].append([dev.id,dev.device_id])
                        ref=dict(source,entity_id=eid,entity_registry_id=dev.id,device_id=dev.device_id)
                        for axis,v in zip("xyz",(x,y,z)):
                            values.setdefault("device."+axis,[]).append(metric(v,"m","calculated",ref))
                    values["geometry.version"]=[metric(version([detail["outline"],detail["values"],[values.get("device."+axis) for axis in "xyz"]]),None,"calculated",source)]
                found[area]=(dict(area_id=area,floor_id=floor,capabilities=values),binding)
        valid={k:v for k,v in found.items() if v}
        for area,(record,binding) in valid.items():
            if binding.get("detail"):
                for other in sorted(model[binding["binding"][1]]["adjacent"]):
                    if other in valid and self.grants.get(other)==valid[other][1] and valid[other][1].get("detail"):
                        record["capabilities"].setdefault("room.adjacent",[]).append(metric(other,None,"calculated",source))
        if any(a not in valid or valid[a][1]!=g for a,g in self.grants.items()):
            issues.add("binding")
        return valid,sorted(issues)

    def shared(self):
        if self.closed or not self.grants:
            return []
        try:
            return [r for a,(r,g) in self.scan()[0].items() if self.grants.get(a)==g]
        except (TypeError, AttributeError, KeyError, ValueError):
            return []

    def get_manifest(self):
        rooms=self.shared()
        return dict(plugin_id=SOURCE,plugin_version=self.version,connect_version=VERSION,
                    capabilities=sorted({k for r in rooms for k in r["capabilities"]}),
                    status="connected" if rooms else "permission_required")

    def get_snapshot(self,area_id=None):
        return dict(schema_version=VERSION,plugin_id=SOURCE,generated_at=now(),
                    rooms=[r for r in self.shared() if area_id is None or area_id==r["area_id"]])

    def get_snapshot_v31(self,area_id=None):
        return connect31.snapshot(self,area_id)

    def own_snapshot(self):
        """None keeps the comparison off until a room or the house mode is released."""
        house=getattr(self.data,"house",None)
        return connect31.snapshot(self) if self.grants or house and house.shared() else None

    async def accept(self,signature,accepted):
        self.exchange.accept(signature,accepted)
        await self.confirmed.async_save(self.exchange.accepted)

    @callback
    def compared(self):
        if house:=getattr(self.data,"house",None):
            house.prune(self.exchange.deviations)

    @callback
    def flush(self):
        self.pending=None
        if self.closed:
            return
        rooms=self.shared()
        if self.expiry:
            self.expiry.cancel()
            self.expiry=None
        deadlines=[1801-age(m["measured_at"]) for r in rooms
                   for m in r["capabilities"].get(TEMP,[]) if m["quality"]=="ok"]
        if deadlines:
            self.expiry=self.hass.loop.call_later(max(1,min(deadlines)),self.changed)
        self.watched={m["source"]["entity_id"] for r in rooms for m in r["capabilities"].get(TEMP,[])}
        current={(r["area_id"],k):(r["floor_id"],v) for r in rooms for k,v in r["capabilities"].items()}
        changed=[k for k in current.keys()|self.previous.keys() if current.get(k)!=self.previous.get(k)]
        self.previous=current
        if changed:
            self.hass.bus.async_fire(EVENT,dict(schema_version=VERSION,source=SOURCE,timestamp=now(),
                area_ids=sorted({a for a,k in changed}),changed_capabilities=sorted({k for a,k in changed})))

    async def grant(self,area,enable,revision,detail=False):
        async with self.lock:
            if self.closed or revision!=self.revision:
                raise ValueError
            updated=dict(self.grants)
            if enable:
                previous=self.grants
                try:
                    self.grants={**previous,area:{"detail":detail}}
                    available=self.scan()[0]
                    if area in available:
                        updated[area]=available[area][1]
                    else:
                        # The plan contradicts Home Assistant. 3.0 stays closed, 3.1 can show the difference.
                        updated[area]=dict(binding=connect31.House(self.hass,self.data.doc).binding(area),
                                           **({"detail":True} if detail else {}))
                finally:
                    self.grants=previous
            else:
                updated.pop(area,None)
            await self.store.async_save(updated)
            self.grants=updated
            self.revision=uuid4().hex
            self.changed()
            self.exchange.refresh()

    async def diagnostics(self):
        entries=[e for e in self.hass.config_entries.async_entries()
                 if e.domain in KNOWN or e.domain.endswith("_captain") or
                 (e.state.value=="loaded" and
                  getattr(getattr(e,"runtime_data",None),"captain_connect",None) is not None)]
        rows=list(await asyncio.gather(*(inspect_partner(e) for e in entries)))
        self.contacts={row["config_entry_id"]:row["last"] or self.contacts.get(row["config_entry_id"])
                       for row in rows}
        for row in rows:
            row["last"]=self.contacts[row["config_entry_id"]]
            row["last_event"]=self.last.get(row["plugin_id"])
        rows.extend(dict(plugin_id=d,status="missing") for d in KNOWN if not any(e.domain==d for e in entries))
        available,issues=self.scan()
        house=connect31.House(self.hass,self.data.doc)
        others=[dict(area_id=a,detail=bool(self.grants.get(a,{}).get("detail")),capabilities=[],
                     enabled=a in connect31.granted(house,self.grants)) for a in house.rooms if a not in available]
        self.exchange.refresh()
        return dict(deviations=self.exchange.deviations,schema_version=VERSION,revision=self.revision,partners=rows,issues=issues,
            areas=[dict(area_id=a,detail=bool(g.get("detail")),capabilities=list(r["capabilities"]),enabled=self.grants.get(a)==g)
                   for a,(r,g) in available.items()]+others,grants=list(self.grants))


@websocket_api.websocket_command({vol.Required("type"):"fab3d/connect3",
    vol.Optional("grant"):{vol.Required("area_id"):str,vol.Required("enabled"):bool,vol.Required("revision"):str,vol.Optional("detail"):bool},
    vol.Optional("accept"):{vol.Required("signature"):str,vol.Required("accepted"):bool}})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_connect3(hass,connection,msg):
    api=getattr(hass.data.get(SOURCE),"captain_connect",None)
    if not api or api.closed:
        connection.send_error(msg["id"],"not_loaded","3D Captain")
        return
    try:
        if "grant" in msg:
            change=msg["grant"]
            await api.grant(change["area_id"],change["enabled"],change["revision"],change.get("detail",False))
        if "accept" in msg:
            await api.accept(msg["accept"]["signature"],msg["accept"]["accepted"])
        result=await api.diagnostics()
    except Exception:
        connection.send_error(msg["id"],"connect_failed","Refresh Captain Connect")
        return
    connection.send_result(msg["id"],result)


@websocket_api.websocket_command({vol.Required("type"):"fab3d/twin"})
@websocket_api.require_admin
@websocket_api.async_response
async def ws_twin(hass,connection,msg):
    """Only public readings. Commands must go through HA's authenticated services."""
    entries=[e for e in hass.config_entries.async_entries() if e.domain in KNOWN[1:]]
    rows=await asyncio.gather(*(inspect_partner(e,live=True) for e in entries))
    connection.send_result(msg["id"],dict(schema_version=VERSION,partners=rows))
