"""Plan metres (x, south) -> local (x, north, up). No scene transforms or UI scale."""
import hashlib
import json
import math
from collections import defaultdict

def num(x):
    return type(x) in (float,int) and abs(x)<1e6

def xy(p):
    return isinstance(p,(tuple,list)) and len(p)==2 and all(map(num,p))

def inside(p,points):
    x,y=p
    return sum((a[1]>y)!=(b[1]>y) and x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]
               for a,b in zip(points,points[1:]+points[:1]))%2

def version(data):
    return hashlib.sha256(json.dumps(data,sort_keys=True,separators=(",",":")).encode()).hexdigest()[:20]

def geometry(plan):
    """Split collinear outlines at neighbour endpoints. Wall areas are gross."""
    floors={f["id"]:f for f in plan.get("floors",[]) if isinstance(f,dict) and f.get("id")}
    rooms={}
    edges=defaultdict(list)
    objects=defaultdict(list)
    north=plan.get("north")
    for item in plan.get("openings",[]):
        if isinstance(item,dict) and xy([item.get("x"),item.get("y")]):
            objects[item.get("floorId")].append(item)
    for r in plan.get("rooms",[]):
        if not isinstance(r,dict) or r.get("outdoor") or not r.get("id"):
            continue
        pts=r.get("points",[])
        if not isinstance(pts,list) or not 3<=len(pts)<=2048 or not all(map(xy,pts)):
            continue
        floor=r.get("floorId")
        f=floors.get(floor,{})
        signed=sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(pts,pts[1:]+pts[:1]))/2
        if not signed:
            continue
        h=r.get("height",f.get("height"))
        h=h if num(h) and h>0 else None
        elev=f.get("elevation")
        values={"room.height":(h,"m"),"room.volume":(abs(signed)*h if h else None,"m³"),
                "building.orientation":(north%360 if num(north) else None,"°"),
                "floor.elevation":(elev if num(elev) else None,"m")}
        for name in ("wall","floor","ceiling"):
            material=r.get(name+"Mat")
            if isinstance(material,str) and material.isascii() and material.replace("_","").isalnum() and len(material)<40:
                values[name+".material"]=(material,None)
            u=r.get(name+"U")
            if num(u) and u>0:
                values[name+".u_value"]=(u,"W/(m²·K)")
        rooms[r["id"]]=dict(values=values,adjacent=set(),devices=[],windows=[],surface=abs(signed),outline=pts,haFloor=f.get("haFloor"))
        for i,(a,b) in enumerate(zip(pts,pts[1:]+pts[:1])):
            length=math.dist(a,b)
            if length<.001:
                continue
            dx,dy=(b[0]-a[0])/length,(b[1]-a[1])/length
            # Axis-aligned plans share line buckets. Other edges use their canonical line.
            sign=1 if dx>0 or (dx==0 and dy>0) else -1
            key=(floor,round(dx*sign,6),round(dy*sign,6),round((a[0]*dy-a[1]*dx)*sign,4))
            edges[key].append((r,a,b,dx,dy,length,signed,i))
    lengths=defaultdict(float)
    areas=defaultdict(float)
    counts=defaultdict(int)
    for (floor,*_),line in edges.items():
        for r,a,b,dx,dy,length,signed,index in line:
            rid=r["id"]
            info=rooms[rid]
            def along(q):
                return (q[0]-a[0])*dx+(q[1]-a[1])*dy
            spans=[]
            for other,c,d,*rest in line:
                if other is r:
                    continue
                lo,hi=sorted([along(c),along(d)])
                lo,hi=max(0,lo),min(length,hi)
                if hi-lo>.001:
                    spans.append((lo,hi))
                    if other.get("area"):
                        info["adjacent"].add(other["area"])
            if index in (r.get("noWalls") or []):
                continue
            end=shared=0
            for lo,hi in sorted(spans):
                shared+=max(0,hi-max(lo,end))
                end=max(end,hi)
            lengths[rid,"wall"]+=length
            lengths[rid,"exterior"]+=length-shared
            for o in objects[floor]:
                x,y=o["x"],o["y"]
                t=along((x,y))
                if not 0<t<length or abs((x-a[0])*dy-(y-a[1])*dx)>.035:
                    continue
                kind=o.get("kind")
                if kind in ("window","wide","slidewin","tophung","glasswall","lightwell"):
                    k="window"
                elif kind in ("door","slide","liftslide","garage","double","front","front_side"):
                    k="door"
                else:
                    continue
                prefix=k+"."+str(counts[rid,k])+"."
                counts[rid,k]+=1
                w,h=o.get("width"),o.get("height")
                area=w*h if num(w) and num(h) and min(w,h)>0 else None
                prev=areas[rid,k]
                areas[rid,k]=prev+area if area is not None and prev is not None else None
                az=None
                if num(north) and not any(l<=t<=u for l,u in spans):
                    az=(math.degrees(math.atan2(dy,dx))+north+(180 if signed<0 else 0))%360
                if k=="window":
                    # The key stays unique for damaged plans without opening IDs.
                    info["windows"].append(dict(key=o.get("id") or id(o),id=o.get("id"),cover=o.get("cover"),
                                                entity=o.get("entity"),area=area,azimuth=az))
                for field,v,unit in [('area',area,'m²'),('azimuth',az,'°'),('x',x,'m'),('y',-y,'m'),('sill',o.get('sill'),'m')]:
                    info["values"][prefix+field]=(v if num(v) else None,unit)
    for rid,info in rooms.items():
        h=info["values"]["room.height"][0]
        for k in ("wall","exterior"):
            info["values"][k+".gross_area"]=(lengths[rid,k]*h if h else None,"m²")
        for k in ("window","door"):
            info["values"][k+".total_area"]=(areas[rid,k] if counts[rid,k] else None,"m²")
    by_floor=defaultdict(list)
    for r in plan.get("rooms",[]):
        if isinstance(r,dict) and r.get("id") in rooms:
            by_floor[r.get("floorId")].append(rooms[r["id"]])
    for d in plan.get("devices",[])+plan.get("furniture",[]):
        if not isinstance(d,dict) or not isinstance(d.get("entity"),str) or not d["entity"]:
            continue
        p=[d.get("x"),d.get("y")]
        if not xy(p):
            continue
        hits=[room for room in by_floor[d.get("floorId")] if inside(p,room["outline"])]
        if len(hits)==1:
            z=d.get("z",d.get("elev"))
            hits[0]["devices"].append((d["entity"],p[0],-p[1],z if num(z) else None))
    return rooms
