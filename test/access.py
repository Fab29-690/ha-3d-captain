"""Non-administrators may view and operate, but never change what is stored. No live HA required."""
import asyncio, sys
from types import SimpleNamespace as Obj, ModuleType
from unittest.mock import MagicMock
from importlib.machinery import ModuleSpec

class Unauthorized(Exception):
    def __init__(self, context=None): self.context = context

def require_admin(func):
    def guarded(hass, connection, msg):
        if not connection.user.is_admin: raise Unauthorized
        return func(hass, connection, msg)
    return guarded

same = lambda f: f
class Fake(ModuleType):
    __path__ = []
    def __getattr__(self, name):
        if name.startswith("__"): raise AttributeError(name)
        return SPECIAL.get(name) or MagicMock(name=name)
class Entity: pass
SPECIAL = dict(callback=same, Unauthorized=Unauthorized, SelectEntity=Entity, HomeAssistantError=Exception,
               websocket_api=Obj(websocket_command=lambda _: same, require_admin=require_admin, async_response=same,
                                 async_register_command=lambda *a: None, event_message=lambda i, e: e))
class Finder:
    def find_spec(self, name, path=None, target=None):
        if name.split(".")[0] in ("homeassistant", "voluptuous", "aiohttp"): return ModuleSpec(name, self, is_package=True)
    def create_module(self, spec): return Fake(spec.name)
    def exec_module(self, module): pass
for name in [n for n in sys.modules if n.split(".")[0] in ("homeassistant", "voluptuous", "fab3d", "custom_components")]: del sys.modules[name]
sys.meta_path.insert(0, Finder())
import custom_components.fab3d as fab
from custom_components.fab3d.select import Fab3DStyleSelect

users = {"admin": Obj(is_admin=True), "guest": Obj(is_admin=False)}
async def get_user(key): return users.get(key)
services = {}
hass = Obj(data={}, auth=Obj(async_get_user=get_user), services=Obj(async_register=lambda d, n, f, s=None: services.__setitem__(n, f)))
changed = []
data = Obj(doc={"plans": []}, rev=3, backups=[], screens={}, async_command=lambda x: None,
           async_patch_settings=changed.append, async_set_doc=lambda doc, **k: changed.append(doc) or 4)
hass.data[fab.DOMAIN] = data

async def refused(run):
    before = len(changed)
    try: await run()
    except Unauthorized: assert len(changed) == before; return
    raise AssertionError("not refused")

async def test():
    sent = []
    link = lambda who: Obj(user=Obj(id=who, is_admin=users[who].is_admin), send_result=lambda i, r=None: sent.append(r), send_error=lambda *a: sent.append(a))
    msg = {"id": 1, "type": "fab3d/save", "doc": {"plans": [1]}, "base_rev": 3}
    async def save(who): await fab.ws_save(hass, link(who), msg)
    await refused(lambda: save("guest"))
    await save("admin"); assert changed.pop() == msg["doc"]
    async def restore(): fab.ws_restore(hass, link("guest"), {"id": 1, "index": 0})
    await refused(restore)
    await fab.ws_get(hass, link("guest"), {"id": 2}); assert sent[-1]["rev"] == 3, "viewing stays possible"
    fab._register_services(hass, data)
    style = lambda who, **k: services["set_style"](Obj(data={"style": "neon", **k}, context=Obj(user_id=who)))
    await refused(lambda: style("guest"))
    await refused(lambda: style("unknown"))
    await style("guest", screen="tablet"); assert not changed, "one screen only, nothing stored"
    await style("admin"); await style(None); assert len(changed) == 2, "automations keep working"
    ask = lambda who: services["ask"](Obj(data={"text": "x"}, context=Obj(user_id=who)))
    sentcmd = []; data.async_command = sentcmd.append
    for who in ("guest", "unknown"):
        await refused(lambda: ask(who)); assert not sentcmd, "a guest must not use the rights of other screens"
    await ask("admin"); await ask(None); assert len(sentcmd) == 2
    async def screens(who): fab.ws_screens(hass, link(who), {"id": 3})
    await refused(lambda: screens("guest"))
    data.screens["s1"] = {"screen": "s1", "user": "Somebody"}
    await screens("admin"); assert sent[-1] == {"screens": [{"screen": "s1", "user": "Somebody"}]}
    select = Fab3DStyleSelect(hass, Obj(entry_id="x"))
    select._context = Obj(user_id="guest"); await refused(lambda: select.async_select_option("neon"))
    select._context = None; await select.async_select_option("neon"); assert len(changed) == 3
    print("Only administrators can change stored data")
