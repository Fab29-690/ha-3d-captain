"""Run with python test/backend.py from the project root. No live HA required."""
import asyncio
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace as Obj, ModuleType
import sys
import time

root = Path("custom_components/fab3d")
for path in root.glob("*.py"):
    compile(path.read_text(encoding="utf-8-sig"), str(path), "exec")

def module(name, **values):
    m = ModuleType(name)
    m.__dict__.update(values)
    sys.modules[name] = m
    return m

class Memory:
    values = {}
    def __init__(self, hass, version, key): self.key = key
    async def async_load(self): return Memory.values.get(self.key)
    async def async_save(self, value): Memory.values[self.key] = value
    def async_delay_save(self, snapshot, delay): Memory.values[self.key] = snapshot()

identity = lambda x: x
cancel = lambda *a: lambda: None
module("voluptuous",Required=identity,Optional=identity,In=identity)
module("homeassistant")
module("homeassistant.components",websocket_api=Obj(websocket_command=lambda _:identity,require_admin=identity,async_response=identity))
module("homeassistant.core",callback=identity)
module("homeassistant.helpers")
module("homeassistant.helpers.storage",Store=Memory)
module("homeassistant.helpers.event",async_track_state_change_event=cancel,async_track_time_interval=cancel)
module("homeassistant.util",dt=Obj())
module("homeassistant.helpers.issue_registry",async_create_issue=lambda *a,**k:None,async_delete_issue=lambda *a:None,IssueSeverity=Obj(WARNING="warning"))
sys.modules["homeassistant.helpers"].issue_registry=sys.modules["homeassistant.helpers.issue_registry"]
module("fab3d",__path__=[str(root.resolve())])
from fab3d.coordinator import Coordinator
from fab3d.rules import decide, validate

# Keep the simulated decision and datetime timestamps on the same precision.
t = int(time.time())
stamp = lambda offset: datetime.fromtimestamp(t+offset, timezone.utc)
def state(value, **attrs):
    return Obj(state=value, attributes=attrs,last_updated=stamp(0))

hub = state("normal", shutter_captain="hub", master=True, alarms=[], emergency=False, vacation=False,
            frost_locked=False, weather="sunny", sun_azimuth=180, sun_elevation=30,
            areas={"living": {"auto":True,"close":stamp(7200).isoformat(),"open":stamp(60000).isoformat()}})
plan = state("21", climate_entity="climate.wz", unit_of_measurement="°C", mode="auto")
heater = state("heat", temperature=21, current_temperature=25)
cover = state("open",current_position=100,device_class="shutter")
contact = state("off")
states = {"sensor.shutter_captain_status":hub,"switch.heating_captain_automatik":state("on"),
          "sensor.heating_captain_wz":plan,"climate.wz":heater,"cover.wz":cover,"binary_sensor.door":contact}
rule = dict(mode="test",season="both",azimuth=180,hot=24,cold=0.5,
            plans=["sensor.heating_captain_wz"],covers=["cover.wz"],contacts=["binary_sensor.door"])
validate(rule)
for bad in [dict(hot=float("nan")),dict(covers=[]),dict(mode="other"),dict(plans=["sensor.fake"])]:
    try: validate({**rule,**bad})
    except ValueError: pass
    else: raise AssertionError(bad)

def action():
    return decide(states.get,"living",rule,t)[0]

assert action()=="sun_protect"
for attrs, changes in [(hub.attributes,dict(alarms=["wind"],emergency=True,frost_locked=True,master=False,vacation=True,
    sun_azimuth=0,sun_elevation=2,weather="rainy")), (heater.attributes,dict(temperature=22,hvac_action="heating")),
    (cover.attributes,dict(current_position=30)), (plan.attributes,dict(mode="manual")),
    (hub.attributes["areas"]["living"],dict(auto=False,close=stamp(1500).isoformat()))]:
    for k,v in changes.items():
        old = attrs.get(k)
        attrs[k]=v
        assert action() is None,k
        attrs[k]=old
contact.state="on"
assert action() is None
contact.state="off"
heater.attributes["current_temperature"]=20
cover.attributes["current_position"]=35
assert action()=="open"
rule["season"]="shade"
assert action() is None
rule["season"]="both"
heater.attributes["current_temperature"]=25
cover.attributes["current_position"]=100
calls=[]
async def service(d,s,data,blocking):
    calls.append((d,s,data))
entry = Obj(entry_id="id",modified_at=1,state=Obj(value="loaded"))
ha = Obj(states=Obj(get=states.get),services=Obj(async_call=service),
         config_entries=Obj(async_entries=lambda d:[entry]))
async def test():
    c=Coordinator(ha)
    await c.start()
    await c.tick(None)
    assert not calls
    async def save(mode,confirm=False):
        await c.save(dict(group="living",rule={**rule,"mode":mode},confirm=confirm,revision=c.revision))
    async def stable():
        await c.tick(None)
        c.gates["living"].since -= 301
        await c.tick(None)
    await save("test")
    await stable()
    assert not calls and "Simulation" in c.status["living"]
    try: await save("live")
    except ValueError: pass
    else: raise AssertionError("confirmation missing")
    await save("live",True)
    c.stop()
    c=Coordinator(ha)
    await c.start()
    assert not c.status and c.history[0]["restart"]
    assert any(item["mode"]=="test" and "Simulation" in item["text"] for item in c.history)
    await c.tick(None)
    assert not calls
    assert c.gates["living"].until > time.monotonic()
    c.gates["living"].until=0
    c.moved(Obj(data={"entity_id":"cover.wz","old_state":None,"new_state":cover}))
    await save("live",True)
    await stable()
    assert not calls
    c.gates["living"].until=0
    await stable()
    assert calls==[("shutter_captain","command",{"area":"living","device_type":"shutter","action":"sun_protect"})]
    await stable()
    assert len(calls)==1
    # A stored difference on a cover or its thermostat makes the group wait. It moves again afterwards.
    asked=[]
    c.paused=lambda *ids:asked.extend(ids) or ["device.area"]
    c.gates["living"].until=0
    c.gates["living"].sent=None
    await stable()
    assert len(calls)==1 and "weichen ab" in c.status["living"] and set(asked)=={"cover.wz","climate.wz"}
    c.paused=lambda *ids:[]
    c.gates["living"].until=0
    await stable()
    assert len(calls)==2
    calls.pop()
    entry.modified_at=2
    c.gates["living"].until=0
    await stable()
    assert "geändert" in c.status["living"]
    await save("off")
    await stable()
    c.record("sleep","Fahrpause · 30 min")
    length=len(c.history)
    for minute in range(29,0,-1):
        c.record("sleep",f"Fahrpause · {minute} min")
    assert len(c.history)==length and c.status["sleep"]=="Fahrpause · 1 min"
    c.record("sleep","Fahrpause · 30 min")
    assert len(c.history)==length+1
    for i in range(150):
        c.record("living",str(i))
    assert len([r for r in c.history if r["group"]=="living"])==120
    assert len([r for r in c.history if r["group"]=="sleep"])==2
    c.stop()
    assert len(calls)==1
    print("Backend rules, simulation, persistence, guards, service and unload passed")

if __name__=="__main__":
    asyncio.run(test())
