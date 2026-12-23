import json
from datetime import timedelta
import sys
from types import SimpleNamespace as Obj
from pathlib import Path
import asyncio

registry = {}
MANIFEST = json.loads(Path("custom_components/fab3d/manifest.json").read_text())
def install_registry(key, **methods):
    setattr(sys.modules["homeassistant.helpers"],key,Obj(async_get=lambda h:Obj(**methods)))
install_registry("area_registry",async_get_area=lambda a:Obj(floor_id="level_2") if a=="studio_01" else None)
install_registry("floor_registry",async_get_floor=lambda f:True)
install_registry("entity_registry",async_get=registry.get)
install_registry("device_registry",async_get=lambda d:Obj(area_id="studio_01"))
from fab3d.connect3 import Connect, inspect_partner, EVENT, TEMP, WINDOW, CAP, now, size

def entity(uid):
    return Obj(id=uid,device_id="node_1",area_id=None,disabled_by=None,hidden_by=None,entity_category=None)
registry["sensor.raw"]=entity("reg_a")
registry["cover.north"]=entity("reg_b")
room=dict(id="local",area="studio_01",temperatureEntity="sensor.raw",floorId="local_floor",
          points=[[0,0],[4,0],[4,3],[0,3]],name="Private",token="never-export")
window=dict(kind="window",floorId="local_floor",cover="cover.north",width=2,height=1.5)
doc=dict(activePlan="p",plans=[dict(id="p",rooms=[room],openings=[window])])
fixture=json.loads(Path("contracts/3.0/fixture.json").read_text())
events=[]
listeners={}
def listen(name,cb):
    listeners[name]=cb
    return lambda:listeners.pop(name,None)
def fire(name,data):
    events.append((name,data))
    listeners[name](Obj(data=data,event_type=name))
async def executor(fn):
    return fn()
entry=Obj(entry_id="local_entry",domain="fab3d",state=Obj(value="loaded"),disabled_by=None)
data=Obj(doc=doc)
entry.runtime_data=data
sensor=state("21",device_class="temperature",unit_of_measurement="°C")
partner=Obj(domain="heating_captain",entry_id="example_1",state=Obj(value="loaded"),disabled_by=None)
entries=[entry,partner]
hass=Obj(bus=Obj(async_listen=listen,async_fire=fire),loop=asyncio.get_running_loop(),
         states=Obj(get=lambda key:sensor),async_add_executor_job=executor,
         config_entries=Obj(async_entries=lambda:entries))
api=Connect(hass,data,entry)
data.captain_connect=api
await api.start()
assert not events and not api.get_snapshot()["rooms"] and api.version==MANIFEST["version"]
assert size(room["points"])==12 and size([[0,1]]) is None
diag=await api.diagnostics()
assert [r["status"] for r in diag["partners"]]==["permission","limited","missing","missing"]
old=api.revision
await api.grant("studio_01",True,old)
try:
    await api.grant("studio_01",False,old)
    assert False
except ValueError: pass
api.pending.cancel()
api.flush()
api.flush()
assert len(events)==1 and events[0][0]==EVENT
assert sorted(events[0][1]["changed_capabilities"])==sorted([TEMP,WINDOW,CAP])
assert api.get_snapshot("other")["rooms"]==[]
snap=api.get_snapshot("studio_01")
assert "never-export" not in json.dumps(snap)
measurements=snap["rooms"][0]["capabilities"]
assert measurements[WINDOW][0]["value"]==3 and measurements[TEMP][0]["value"]==21
assert (await inspect_partner(entry))["status"]=="connected"
json.dumps([api.get_manifest(),snap,events[0][1]])
doc["captainDisplay"]={"items":{"cover.north":{"area":"other"}}}
assert "conflict" in api.scan()[1] and not api.shared()
del doc["captainDisplay"]
room["area"]="missing"
assert "unknown_area" in api.scan()[1] and not api.shared()
room["area"]="studio_01"
sensor.state="unknown"
assert (await inspect_partner(entry))["error"]=="partial"
sensor.state="unavailable"
assert api.get_snapshot()["rooms"][0]["capabilities"][TEMP][0]["value"] is None
sensor.state="20"
sensor.last_updated=stamp(-3600)
assert api.get_snapshot()["rooms"][0]["capabilities"][TEMP][0]["quality"]=="stale"
registry["sensor.raw"].area_id="elsewhere"
assert not api.shared() and "conflict" in api.scan()[1]
registry["sensor.raw"]=entity("replacement")
assert not api.shared()
registry["sensor.raw"]=entity("reg_a")
doc["plans"][0]["rooms"].append(room)
assert not api.shared()
doc["plans"][0]["rooms"].pop()
partner.runtime_data=Obj(captain_connect=Obj(get_manifest=lambda:fixture["manifest"],get_snapshot=lambda:fixture["snapshot"]))
fixture["snapshot"]["generated_at"]=stamp(-600).isoformat()
assert (await inspect_partner(partner))["error"]=="stale"
fixture["snapshot"]["generated_at"]=now()
assert (await inspect_partner(partner))["entities"]==["climate.north"]
fixture["manifest"]["connect_version"]="4.0"
assert (await inspect_partner(partner))["status"]=="incompatible"
fixture["manifest"]["connect_version"]="3.0"
async def denied():
    raise PermissionError
partner.runtime_data.captain_connect.get_snapshot=denied
assert (await inspect_partner(partner))["status"]=="permission"
partner.runtime_data.captain_connect.get_snapshot=lambda:fixture["snapshot"]
fixture["snapshot"]["rooms"]=None
assert (await inspect_partner(partner))["error"]=="invalid"
partner.state.value="not_loaded"
assert (await inspect_partner(partner))["status"]=="unloaded"
entries.pop()
fixture["event"]["timestamp"]=now()
listeners[EVENT](Obj(data=fixture["event"]))
assert "heating_captain" in api.last
assert len(events)==1
api.stop()
assert not listeners and not api.shared()
api=Connect(hass,data,entry)
data.captain_connect=api
await api.start()
assert api.shared()
from fab3d.connect3 import ws_connect3
hass.data={"fab3d":data}
answers=[]
connection=Obj(send_result=lambda key,result:answers.append(result),
               send_error=lambda key,code,reason:answers.append(code))
await ws_connect3(hass,connection,{"id":1})
assert answers[-1]["grants"]==["studio_01"]
await ws_connect3(hass,connection,{"id":2,"grant":{"area_id":"studio_01","enabled":False,"revision":"old"}})
assert answers[-1]=="connect_failed" and api.shared()
await ws_connect3(hass,connection,{"id":3,"grant":{"area_id":"studio_01","enabled":False,"revision":api.revision}})
assert answers[-1]["grants"]==[]
assert not api.shared()
api.stop()
print("Connect 3.0 default deny, snapshots, reload, conflicts, events, stale data and compatibility passed")
from fab3d.twin import geometry
from fab3d.connect3 import ws_twin
plan=doc["plans"][0]
plan["floors"]=[dict(id="local_floor",height=3,elevation=0,haFloor="level_2")]
plan["north"]=90
window.update(x=2,y=0,sill=1)
plan["openings"].append(dict(kind="door",floorId="local_floor",x=0,y=1,width=1,height=2))
plan["devices"]=[dict(floorId="local_floor",entity="sensor.raw",x=1,y=2,z=1.5)]
plan["rooms"].append(dict(id="neighbour",floorId="local_floor",area="other",points=[[4,0],[6,0],[6,2],[4,2]]))
geo=geometry(plan)["local"]
assert geo["adjacent"]=={"other"}
v=geo["values"]
assert v["exterior.gross_area"]==(36,"m²") and v["wall.gross_area"]==(42,"m²")
assert v["room.volume"]==(36,"m³") and v["window.0.azimuth"]==(90,"°")
assert v["door.total_area"]==(2,"m²")
api=Connect(hass,data,entry)
data.captain_connect=api
await api.start()
await api.grant("studio_01",True,api.revision)
assert "device.x" not in api.shared()[0]["capabilities"]
await api.grant("studio_01",True,api.revision,True)
caps=api.shared()[0]["capabilities"]
assert caps["device.y"][0]["value"]==-2 and "room.adjacent" not in caps
previous=caps["geometry.version"]
plan["north"]=180
data.rev=1
assert api.shared()[0]["capabilities"]["geometry.version"]!=previous
plan["floors"][0]["haFloor"]="other"
data.rev+=1
assert not api.shared()
partner.state.value="loaded"
entries.append(partner)
fixture=json.loads(Path("contracts/3.0/fixture.json").read_text())
fixture["snapshot"]["generated_at"]=now()
fixture["manifest"]["controls"]=["set_temperature","unsafe"]
await ws_twin(hass,connection,{"id":4})
result=answers[-1]["partners"][0]
assert result["controls"]==["set_temperature"] and result["readings"][0]["value"]==40
api.stop()
print("Geometry, partial walls, direction, floor conflict, grants and partner telemetry passed")
