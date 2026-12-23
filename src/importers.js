// Floor plan importers. Every importer returns { plan, notes } with a fresh 3D Captain plan.
// No external libraries: own ZIP reader (DecompressionStream), XML, DXF, OBJ/STL/glTF parsers.
import { emptyPlan, uid, polyArea, rectPts, bounds, FURNITURE, OPENING_KINDS } from './model.js';

const td = new TextDecoder();

export const IMPORT_FORMATS = [
  ['.sh3d', 'Sweet Home 3D'], ['.json', 'Apple RoomPlan (LiDAR), Valetudo, 3D Captain'], ['.fml', 'Floorplanner'],
  ['.dxf', 'CAD (DXF)'], ['.glb / .gltf', 'glTF (Blender, SketchUp)'], ['.obj', 'OBJ'], ['.stl', 'STL'],
];

export async function importFile(file) {
  const name = file.name || 'Import';
  const ext = (name.split('.').pop() || '').toLowerCase();
  const buf = new Uint8Array(await file.arrayBuffer());
  const base = name.replace(/\.[^.]+$/, '');
  if (ext === 'sh3d' || ext === 'zip') return importSH3D(buf, base);
  if (ext === 'dxf') return importDXF(td.decode(buf), base);
  if (ext === 'obj') return importMesh(parseOBJ(td.decode(buf)), base, 'y');
  if (ext === 'stl') return importMesh(parseSTL(buf), base, 'auto');
  if (ext === 'glb' || ext === 'gltf') return importMesh(parseGLTF(buf, ext), base, 'y');
  if (ext === 'fml') return importFloorplanner(JSON.parse(td.decode(buf)), base);
  if (ext === 'json' || ext === 'txt') {
    const j = JSON.parse(td.decode(buf));
    if (j.layers && (j.pixelSize || j.__class === 'ValetudoMap')) return importValetudo(j, base);
    if (j.walls && (j.objects || j.doors || j.windows) && Array.isArray(j.walls) && j.walls[0] && j.walls[0].transform) return importRoomPlan(j, base);
    if (j.floors && j.floors[0] && j.floors[0].designs) return importFloorplanner(j, base);
    if (j.plans || j.rooms) return { neonplan: j, notes: ['3D Captain-Datei'] };
    throw new Error('Unbekanntes JSON-Format');
  }
  throw new Error('Dateityp .' + ext + ' wird nicht unterstützt');
}

// ------------------------------------------------------------------ helpers
const r3 = (v) => Math.round(v * 1000) / 1000;
function finishPlan(plan) {
  // move everything so the plan starts near 0/0 and round coordinates
  const pts = [...plan.rooms.flatMap((r) => r.points), ...plan.walls.flatMap((w) => [w.a, w.b])];
  if (!pts.length) return plan;
  const b = bounds(pts), dx = -b.minX, dy = -b.minY;
  const mv = (p) => [r3(p[0] + dx), r3(p[1] + dy)];
  for (const r of plan.rooms) { r.points = r.points.map(mv); if (polyArea(r.points) < 0) r.points.reverse(); }
  for (const w of plan.walls) { w.a = mv(w.a); w.b = mv(w.b); }
  for (const o of [...plan.openings, ...plan.devices, ...plan.furniture]) { o.x = r3(o.x + dx); o.y = r3(o.y + dy); }
  for (const g of plan.garden) g.points = g.points.map(mv);
  return plan;
}
function newPlan(name, floors) {
  const p = emptyPlan(name);
  if (floors && floors.length) p.floors = floors;
  p.roof = { ...p.roof, type: 'none' };
  return p;
}

const KIND_WORDS = [
  [/doppelbett|double ?bed|queen|king/i, 'bed_double'], [/hochbett|bunk/i, 'bunk_bed'], [/baby|crib|kinderbett/i, 'crib'], [/bett|bed/i, 'bed_single'],
  [/ecksofa|corner sofa|sectional/i, 'sofa_l'], [/sofa|couch/i, 'sofa'], [/sessel|armchair/i, 'armchair'], [/couchtisch|coffee/i, 'coffee_table'],
  [/esstisch|dining/i, 'dining_table'], [/schreibtisch|desk/i, 'desk'], [/bürostuhl|office chair/i, 'office_chair'], [/hocker|stool/i, 'bar_stool'], [/stuhl|chair/i, 'chair'],
  [/tisch|table/i, 'side_table'], [/kleiderschrank|wardrobe|closet/i, 'wardrobe'], [/kommode|dresser|chest/i, 'dresser'], [/bücher|bookcase/i, 'bookcase'], [/regal|shelf|storage/i, 'shelf'],
  [/kühlschrank|fridge|refrigerator/i, 'fridge'], [/herd|ofen|oven|stove|cooker/i, 'oven'], [/spülmaschine|dishwasher/i, 'dishwasher'], [/küche|kitchen|counter|cabinet/i, 'counter'],
  [/wasch.*trockner|washer ?dryer|waschmaschine|washer|washing/i, 'washer'], [/trockner|dryer/i, 'dryer'], [/badewanne|bathtub|bath\b/i, 'bathtub'], [/dusche|shower/i, 'shower'],
  [/wc|toilet/i, 'toilet'], [/waschbecken|waschtisch|sink|basin/i, 'basin'], [/kamin|fireplace/i, 'fireplace'], [/treppe|stair/i, 'stairs'], [/fernseh|tv|television/i, 'tv'],
  [/pflanze|plant/i, 'plant'], [/lampe|lamp|light/i, 'floor_lamp'], [/teppich|rug|carpet/i, 'rug'], [/klavier|piano/i, 'piano'], [/heizkörper|radiator/i, 'radiator'],
  [/auto|car\b/i, 'car'], [/baum|tree/i, 'tree'], [/busch|bush/i, 'bush'], [/spiegel|mirror/i, 'mirror'], [/sideboard|lowboard|buffet/i, 'sideboard'],
];
export function guessKind(name, w, d) {
  for (const [re, k] of KIND_WORDS) if (re.test(name || '')) return k;
  return 'box';
}
function furniture(floorId, kind, x, y, w, d, h, rot, extra = {}) {
  return { id: uid('f'), floorId, kind, x, y, rot: rot || 0, w: Math.max(0.05, w), d: Math.max(0.05, d), h: Math.max(0.02, h), entity: '', ...extra };
}
function opening(floorId, kind, x, y, angle, width, height, sill) {
  return { id: uid('o'), floorId, kind, x, y, angle, width, height: height || OPENING_KINDS[kind].h, sill: sill ?? OPENING_KINDS[kind].sill, entity: '', cover: '', lock: '', hinge: 'left' };
}

// ------------------------------------------------------------------ ZIP
export async function unzip(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Keine ZIP-Datei');
  const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const fname = td.decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    const lnl = dv.getUint16(off + 26, true), lxl = dv.getUint16(off + 28, true);
    const data = u8.subarray(off + 30 + lnl + lxl, off + 30 + lnl + lxl + csize);
    files.set(fname, { method, data });
  }
  return {
    names: [...files.keys()],
    async read(name) {
      const f = files.get(name); if (!f) return null;
      if (f.method === 0) return f.data;
      if (f.method !== 8) throw new Error('ZIP-Kompression ' + f.method + ' nicht unterstützt');
      const ab = await new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
      return new Uint8Array(ab);
    },
  };
}

// minimal XML: list of { name, attrs, children }
export function parseXML(xml) {
  const root = { name: '#root', attrs: {}, children: [] }; const stack = [root];
  const re = /<(\/?)([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;
  let m;
  while ((m = re.exec(xml))) {
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    const attrs = {}; const ar = /([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g; let a;
    while ((a = ar.exec(m[3]))) attrs[a[1]] = (a[2] ?? a[3]).replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const node = { name: m[2], attrs, children: [] };
    stack[stack.length - 1].children.push(node);
    if (!m[4]) stack.push(node);
  }
  return root;
}
function* walk(n) { for (const c of n.children) { yield c; yield* walk(c); } }

// ------------------------------------------------------------------ Sweet Home 3D
export async function importSH3D(u8, name) {
  const z = await unzip(u8);
  const entry = z.names.find((n) => n === 'Home.xml') || z.names.find((n) => /\.xml$/i.test(n));
  if (!entry) throw new Error('Diese .sh3d-Datei enthält kein Home.xml (mit Sweet Home 3D ab Version 5.3 neu speichern).');
  return importSH3DXML(td.decode(await z.read(entry)), name);
}
export function importSH3DXML(xml, name) {
  const doc = parseXML(xml); const notes = [];
  const all = [...walk(doc)];
  const cm = (v) => (parseFloat(v) || 0) / 100;
  const levels = all.filter((n) => n.name === 'level');
  const floors = levels.length ? levels.map((l, i) => ({ id: uid('floor'), src: l.attrs.id, name: l.attrs.name || 'Etage ' + (i + 1), level: i, elevation: cm(l.attrs.elevation), height: cm(l.attrs.height) || 2.5 })) : [{ id: uid('floor'), src: null, name: 'Erdgeschoss', level: 0, elevation: 0, height: 2.5 }];
  floors.sort((a, b) => a.elevation - b.elevation).forEach((f, i) => (f.level = i));
  const fl = (lv) => (floors.find((f) => f.src === lv) || floors[0]).id;
  const plan = newPlan(name, floors.map(({ src, ...f }) => f));
  for (const r of all.filter((n) => n.name === 'room')) {
    const pts = r.children.filter((c) => c.name === 'point').map((p) => [cm(p.attrs.x), cm(p.attrs.y)]);
    if (pts.length >= 3 && Math.abs(polyArea(pts)) > 0.3) plan.rooms.push({ id: uid('room'), floorId: fl(r.attrs.level), name: r.attrs.name || 'Raum ' + (plan.rooms.length + 1), area: null, points: pts, floorMat: 'wood' });
  }
  const walls = all.filter((n) => n.name === 'wall');
  if (!plan.rooms.length) for (const w of walls) plan.walls.push({ id: uid('w'), floorId: fl(w.attrs.level), a: [cm(w.attrs.xStart), cm(w.attrs.yStart)], b: [cm(w.attrs.xEnd), cm(w.attrs.yEnd)], thickness: cm(w.attrs.thickness) || 0.12 });
  for (const n of all.filter((x) => x.name === 'doorOrWindow' || x.name === 'pieceOfFurniture')) {
    const a = n.attrs, nm = a.name || '';
    const x = cm(a.x), y = cm(a.y), w = cm(a.width), d = cm(a.depth), h = cm(a.height), ang = parseFloat(a.angle) || 0;
    if (n.name === 'doorOrWindow' || a.doorOrWindow === 'true') {
      const kind = /garage/i.test(nm) ? 'garage' : /schiebe|slid|terrass|patio/i.test(nm) ? 'slide' : /fenster|window/i.test(nm) ? 'window' : /doppel|double/i.test(nm) ? 'double' : 'door';
      plan.openings.push(opening(fl(a.level), kind, x, y, ang, w, h, cm(a.elevation)));
    } else {
      const kind = guessKind(nm, w, d);
      plan.furniture.push(furniture(fl(a.level), kind, x, y, w, d, h, ang, { elev: cm(a.elevation) || undefined, label: nm }));
    }
  }
  if (!plan.rooms.length && walls.length) notes.push('Keine Räume in der Datei – Wände als freie Wände übernommen. Räume am besten im Editor nachziehen.');
  notes.push(plan.rooms.length + ' Räume, ' + plan.openings.length + ' Türen/Fenster, ' + plan.furniture.length + ' Möbel, ' + floors.length + ' Etagen');
  if (floors.length > 1) plan.roof.type = 'gable';
  return { plan: finishPlan(plan), notes };
}

// ------------------------------------------------------------------ Apple RoomPlan (LiDAR)
export function importRoomPlan(j, name) {
  const notes = [];
  const plan = newPlan(name); const fid = plan.floors[0].id;
  const T = (o) => { const m = o.transform; return { x: m[12], y: m[13], z: m[14], ax: m[0], az: m[2] }; };
  const dim = (o) => o.dimensions || [0, 0, 0];
  const segs = (j.walls || []).map((w) => { const t = T(w), L = dim(w)[0], n = Math.hypot(t.ax, t.az) || 1; const ux = t.ax / n, uz = t.az / n; return { a: [t.x - ux * L / 2, t.z - uz * L / 2], b: [t.x + ux * L / 2, t.z + uz * L / 2], h: dim(w)[1] }; });
  plan.floors[0].height = Math.max(2.2, ...segs.map((s) => s.h || 0));
  let poly = null;
  const fl = (j.floors || [])[0];
  if (fl && fl.polygonCorners && fl.polygonCorners.length >= 3) {
    const m = fl.transform;
    poly = fl.polygonCorners.map(([x, y, z]) => [m[0] * x + m[4] * y + m[8] * (z || 0) + m[12], m[2] * x + m[6] * y + m[10] * (z || 0) + m[14]]);
  }
  if (!poly) poly = chainSegments(segs, 0.25);
  if (poly && Math.abs(polyArea(poly)) > 1) plan.rooms.push({ id: uid('room'), floorId: fid, name: 'Gescannter Raum', area: null, points: poly, floorMat: 'wood' });
  else { for (const s of segs) plan.walls.push({ id: uid('w'), floorId: fid, a: s.a, b: s.b, thickness: 0.12 }); notes.push('Wände ließen sich nicht zu einem Raum schließen – als freie Wände übernommen.'); }
  for (const [list, kind] of [[j.doors, 'door'], [j.windows, 'window'], [j.openings, 'opening']]) for (const o of list || []) {
    const t = T(o), dm = dim(o);
    const sill = kind === 'window' ? Math.max(0, t.y - dm[1] / 2 - (j.floors && j.floors[0] ? j.floors[0].transform[13] : t.y - dm[1] / 2 - 0.9)) : 0;
    plan.openings.push(opening(fid, kind, t.x, t.z, Math.atan2(t.az, t.ax), dm[0], dm[1], kind === 'window' ? Math.min(1.5, Math.max(0.3, sill)) : 0));
  }
  const CAT = { bed: 'bed_double', sofa: 'sofa', table: 'dining_table', chair: 'chair', storage: 'shelf', refrigerator: 'fridge', oven: 'oven', dishwasher: 'dishwasher', washerDryer: 'washer', toilet: 'toilet', bathtub: 'bathtub', sink: 'basin', fireplace: 'fireplace', stairs: 'stairs', television: 'tv', stove: 'oven' };
  for (const o of j.objects || []) {
    const t = T(o), dm = dim(o); const cat = o.category ? Object.keys(o.category)[0] : 'storage';
    let kind = CAT[cat] || 'box'; if (kind === 'bed_double' && dm[0] < 1.3) kind = 'bed_single';
    plan.furniture.push(furniture(fid, kind, t.x, t.z, dm[0], dm[2], dm[1], Math.atan2(t.az, t.ax), { label: cat }));
  }
  notes.push('LiDAR-Scan: ' + segs.length + ' Wände, ' + plan.openings.length + ' Öffnungen, ' + plan.furniture.length + ' Objekte');
  return { plan: finishPlan(plan), notes };
}

// ------------------------------------------------------------------ DXF
export function importDXF(text, name) {
  const lines = text.split(/\r?\n/);
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([parseInt(lines[i].trim(), 10), lines[i + 1].trim()]);
  let units = null;
  for (let i = 0; i < pairs.length; i++) if (pairs[i][0] === 9 && pairs[i][1] === '$INSUNITS') { units = parseInt(pairs[i + 1][1], 10); break; }
  const ents = []; let cur = null; let inEnt = false;
  for (const [c, v] of pairs) {
    if (c === 0 && v === 'SECTION') continue;
    if (c === 2 && v === 'ENTITIES') { inEnt = true; continue; }
    if (c === 0 && v === 'ENDSEC') { if (cur) ents.push(cur); cur = null; inEnt = false; continue; }
    if (!inEnt) continue;
    if (c === 0) { if (cur) ents.push(cur); cur = { type: v, g: [] }; continue; }
    if (cur) cur.g.push([c, v]);
  }
  const polys = [], segs = [];
  let poly = null;
  for (const e of ents) {
    const g = e.g, num = (code) => { const x = g.find((p) => p[0] === code); return x ? parseFloat(x[1]) : 0; };
    if (e.type === 'LINE') segs.push({ a: [num(10), -num(20)], b: [num(11), -num(21)], layer: (g.find((p) => p[0] === 8) || [])[1] });
    else if (e.type === 'LWPOLYLINE') {
      const pts = []; let x = null;
      for (const [c, v] of g) { if (c === 10) x = parseFloat(v); if (c === 20 && x != null) { pts.push([x, -parseFloat(v)]); x = null; } }
      const closed = (num(70) & 1) === 1 || (pts.length > 2 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-6);
      (closed ? polys : []).push(pts);
      if (!closed) for (let i = 0; i < pts.length - 1; i++) segs.push({ a: pts[i], b: pts[i + 1] });
    } else if (e.type === 'POLYLINE') { poly = { pts: [], closed: (num(70) & 1) === 1 }; }
    else if (e.type === 'VERTEX' && poly) poly.pts.push([num(10), -num(20)]);
    else if (e.type === 'SEQEND' && poly) { if (poly.closed) polys.push(poly.pts); else for (let i = 0; i < poly.pts.length - 1; i++) segs.push({ a: poly.pts[i], b: poly.pts[i + 1] }); poly = null; }
  }
  const allPts = [...polys.flat(), ...segs.flatMap((s) => [s.a, s.b])];
  if (!allPts.length) throw new Error('Keine Linien oder Polylinien in der DXF gefunden');
  const b = bounds(allPts); const span = Math.max(b.maxX - b.minX, b.maxY - b.minY);
  let k = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1 }[units];
  if (!k) k = span > 2000 ? 0.001 : span > 200 ? 0.01 : 1;
  const S = (p) => [p[0] * k, p[1] * k];
  const plan = newPlan(name); const fid = plan.floors[0].id; const notes = [];
  const loops = polys.map((p) => p.map(S)).filter((p) => p.length >= 3 && Math.abs(polyArea(p)) > 1);
  // a loop that contains all others is the building outline, not a room
  loops.sort((a, b2) => Math.abs(polyArea(b2)) - Math.abs(polyArea(a)));
  const rooms = loops.length > 1 && loops.slice(1).every((l) => insidePoly(l[0], loops[0])) ? loops.slice(1) : loops;
  rooms.forEach((pts, i) => plan.rooms.push({ id: uid('room'), floorId: fid, name: 'Raum ' + (i + 1), area: null, points: pts, floorMat: 'wood' }));
  let merged = mergeCollinear(segs.map((s) => ({ a: S(s.a), b: S(s.b) }))).filter((s) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.3);
  if (!plan.rooms.length) {
    const loop = chainSegments(merged, 0.05);
    if (loop && Math.abs(polyArea(loop)) > 2) { plan.rooms.push({ id: uid('room'), floorId: fid, name: 'Grundriss', area: null, points: loop, floorMat: 'wood' }); merged = []; }
  }
  for (const s of merged.slice(0, 600)) plan.walls.push({ id: uid('w'), floorId: fid, a: s.a, b: s.b, thickness: 0.1 });
  notes.push('DXF (' + ({ 0.001: 'mm', 0.01: 'cm', 1: 'm', 0.0254: 'Zoll', 0.3048: 'Fuß' }[k] || 'm') + '): ' + plan.rooms.length + ' Räume aus geschlossenen Polylinien, ' + plan.walls.length + ' Linien als Wände');
  return { plan: finishPlan(plan), notes };
}
function insidePoly([x, y], pts) { let ins = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins; } return ins; }

function mergeCollinear(segs) {
  const out = []; const used = new Set();
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue;
    let { a, b } = segs[i]; used.add(i);
    let grew = true;
    while (grew) {
      grew = false;
      for (let j = 0; j < segs.length; j++) {
        if (used.has(j)) continue;
        const s = segs[j]; const d = [b[0] - a[0], b[1] - a[1]]; const L = Math.hypot(...d) || 1;
        const off = (p) => Math.abs(((p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0]) / L);
        if (off(s.a) > 0.02 || off(s.b) > 0.02) continue;
        const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.02;
        if (near(s.a, b)) { b = s.b; } else if (near(s.b, b)) { b = s.a; } else if (near(s.b, a)) { a = s.a; } else if (near(s.a, a)) { a = s.b; } else continue;
        used.add(j); grew = true;
      }
    }
    out.push({ a, b });
  }
  return out;
}

// join segments end to end into the largest closed loop
export function chainSegments(segs, tol = 0.05) {
  const loops = chainLoops(segs, tol);
  if (!loops.length) return null;
  loops.sort((a, b) => Math.abs(polyArea(b)) - Math.abs(polyArea(a)));
  return loops[0];
}
export function chainLoops(segs, tol = 0.02) {
  const key = (p) => Math.round(p[0] / tol) + ':' + Math.round(p[1] / tol);
  const adj = new Map();
  const add = (k, p, other, i) => { if (!adj.has(k)) adj.set(k, []); adj.get(k).push({ p, other, i }); };
  segs.forEach((s, i) => { add(key(s.a), s.a, s.b, i); add(key(s.b), s.b, s.a, i); });
  const used = new Set(); const loops = [];
  for (let i = 0; i < segs.length; i++) {
    if (used.has(i)) continue;
    const start = key(segs[i].a); const pts = [segs[i].a]; let curP = segs[i].b; used.add(i);
    let ok = false;
    for (let guard = 0; guard < segs.length + 2; guard++) {
      const k = key(curP);
      if (k === start) { ok = true; break; }
      pts.push(curP);
      const next = (adj.get(k) || []).find((e) => !used.has(e.i));
      if (!next) break;
      used.add(next.i); curP = next.other;
    }
    if (ok && pts.length >= 3) loops.push(simplify(pts, tol * 1.5));
  }
  return loops.filter((l) => l.length >= 3);
}

// Ramer–Douglas–Peucker on a closed ring, plus removal of collinear points
export function simplify(pts, eps) {
  if (pts.length < 4) return pts;
  const rdp = (arr) => {
    if (arr.length < 3) return arr;
    const [a, b] = [arr[0], arr[arr.length - 1]]; const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    let md = 0, mi = 0;
    for (let i = 1; i < arr.length - 1; i++) { const d = Math.abs((arr[i][0] - a[0]) * dy - (arr[i][1] - a[1]) * dx) / L; if (d > md) { md = d; mi = i; } }
    if (md <= eps) return [a, b];
    return [...rdp(arr.slice(0, mi + 1)).slice(0, -1), ...rdp(arr.slice(mi))];
  };
  // split the ring at the point farthest from the first one
  let far = 0, fd = 0; for (let i = 0; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[0][0], pts[i][1] - pts[0][1]); if (d > fd) { fd = d; far = i; } }
  const a = rdp(pts.slice(0, far + 1)), b = rdp([...pts.slice(far), pts[0]]);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

// ------------------------------------------------------------------ meshes (OBJ, STL, glTF) -> slice into a plan
export function parseOBJ(text) {
  const v = [], tris = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim().split(/\s+/);
    if (t[0] === 'v') v.push([+t[1], +t[2], +t[3]]);
    else if (t[0] === 'f') {
      const idx = t.slice(1).map((x) => { const n = parseInt(x.split('/')[0], 10); return n < 0 ? v.length + n : n - 1; });
      for (let i = 1; i + 1 < idx.length; i++) tris.push([v[idx[0]], v[idx[i]], v[idx[i + 1]]]);
    }
  }
  return tris;
}
export function parseSTL(u8) {
  const head = td.decode(u8.subarray(0, 80));
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const n = u8.length >= 84 ? dv.getUint32(80, true) : 0;
  if (!(head.startsWith('solid') && u8.length !== 84 + n * 50)) {
    const tris = [];
    for (let i = 0; i < n; i++) { const o = 84 + i * 50 + 12; const p = (k) => [dv.getFloat32(o + k * 12, true), dv.getFloat32(o + k * 12 + 4, true), dv.getFloat32(o + k * 12 + 8, true)]; tris.push([p(0), p(1), p(2)]); }
    return tris;
  }
  const vs = [...td.decode(u8).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
  const tris = []; for (let i = 0; i + 2 < vs.length; i += 3) tris.push([vs[i], vs[i + 1], vs[i + 2]]);
  return tris;
}
export function parseGLTF(u8, ext) {
  let json, bin = null;
  if (ext === 'glb' || td.decode(u8.subarray(0, 4)) === 'glTF') {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let o = 12;
    while (o < u8.length) {
      const len = dv.getUint32(o, true), type = dv.getUint32(o + 4, true);
      const chunk = u8.subarray(o + 8, o + 8 + len);
      if (type === 0x4e4f534a) json = JSON.parse(td.decode(chunk)); else if (type === 0x004e4942) bin = chunk;
      o += 8 + len;
    }
  } else json = JSON.parse(td.decode(u8));
  const buffers = (json.buffers || []).map((b, i) => {
    if (!b.uri) return bin;
    const m = /^data:.*?;base64,(.*)$/.exec(b.uri);
    if (!m) throw new Error('glTF mit externen Dateien: bitte als .glb exportieren');
    return Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
  });
  const read = (ai) => {
    const acc = json.accessors[ai], bv = json.bufferViews[acc.bufferView], buf = buffers[bv.buffer];
    const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[acc.type];
    const CT = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[acc.componentType];
    const stride = bv.byteStride || comps * CT.BYTES_PER_ELEMENT;
    const base = buf.byteOffset + (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const dv = new DataView(buf.buffer); const out = [];
    for (let i = 0; i < acc.count; i++) {
      const row = [];
      for (let c = 0; c < comps; c++) {
        const off = base + i * stride + c * CT.BYTES_PER_ELEMENT;
        row.push(CT === Float32Array ? dv.getFloat32(off, true) : CT === Uint32Array ? dv.getUint32(off, true) : CT === Uint16Array ? dv.getUint16(off, true) : dv.getUint8(off));
      }
      out.push(comps === 1 ? row[0] : row);
    }
    return out;
  };
  const mul = (a, b) => { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r; };
  const trs = (n) => {
    if (n.matrix) return n.matrix;
    const [tx, ty, tz] = n.translation || [0, 0, 0], [qx, qy, qz, qw] = n.rotation || [0, 0, 0, 1], [sx, sy, sz] = n.scale || [1, 1, 1];
    return [(1 - 2 * (qy * qy + qz * qz)) * sx, 2 * (qx * qy + qz * qw) * sx, 2 * (qx * qz - qy * qw) * sx, 0, 2 * (qx * qy - qz * qw) * sy, (1 - 2 * (qx * qx + qz * qz)) * sy, 2 * (qy * qz + qx * qw) * sy, 0, 2 * (qx * qz + qy * qw) * sz, 2 * (qy * qz - qx * qw) * sz, (1 - 2 * (qx * qx + qy * qy)) * sz, 0, tx, ty, tz, 1];
  };
  const tris = [];
  const visit = (ni, parent) => {
    const n = json.nodes[ni]; const m = mul(parent, trs(n));
    if (n.mesh != null) for (const prim of json.meshes[n.mesh].primitives) {
      if (prim.mode != null && prim.mode !== 4) continue;
      const pos = read(prim.attributes.POSITION).map(([x, y, z]) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]);
      const idx = prim.indices != null ? read(prim.indices) : pos.map((_, i) => i);
      for (let i = 0; i + 2 < idx.length; i += 3) tris.push([pos[idx[i]], pos[idx[i + 1]], pos[idx[i + 2]]]);
    }
    for (const c of n.children || []) visit(c, m);
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const scene = json.scenes ? json.scenes[json.scene || 0] : { nodes: json.nodes.map((_, i) => i) };
  for (const ni of scene.nodes) visit(ni, I);
  return tris;
}

export function importMesh(tris, name, up = 'y') {
  if (!tris.length) throw new Error('Das Modell enthält keine Dreiecke');
  const notes = [];
  // find the up axis: glTF/OBJ are y-up; for STL take the axis with the smallest extent
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const t of tris) for (const p of t) for (let k = 0; k < 3; k++) { if (p[k] < mn[k]) mn[k] = p[k]; if (p[k] > mx[k]) mx[k] = p[k]; }
  const ext = [0, 1, 2].map((k) => mx[k] - mn[k]);
  let U = up === 'y' ? 1 : ext.indexOf(Math.min(...ext));
  if (up === 'auto' && ext[2] < ext[1] * 1.5 && ext[2] > 0) U = 2;
  const H = [0, 1, 2].filter((k) => k !== U);
  const span = Math.max(ext[H[0]], ext[H[1]]);
  const k = span > 2000 ? 0.001 : span > 200 ? 0.01 : 1;
  const height = ext[U] * k;
  // cut above door height so rooms stay closed (doors would connect them)
  const cutAt = mn[U] + Math.min(2.15 / k, ext[U] * 0.85);
  const flip = U === 1 ? 1 : -1;
  const segs = [];
  for (const t of tris) {
    const pts = [];
    for (let i = 0; i < 3; i++) {
      const a = t[i], b = t[(i + 1) % 3]; const da = a[U] - cutAt, db = b[U] - cutAt;
      if ((da < 0 && db >= 0) || (da >= 0 && db < 0)) { const f = da / (da - db); pts.push([(a[H[0]] + (b[H[0]] - a[H[0]]) * f) * k, (a[H[1]] + (b[H[1]] - a[H[1]]) * f) * k * flip]); }
    }
    if (pts.length !== 2 || Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) < 1e-5) continue;
    // orient the segment so the solid lies on its left (from the face normal)
    const e1 = [0, 1, 2].map((q) => t[1][q] - t[0][q]), e2 = [0, 1, 2].map((q) => t[2][q] - t[0][q]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const o = [n[H[0]], n[H[1]] * flip];
    const d = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]];
    // with y pointing down a counter-clockwise ring keeps the solid on the right of the outward normal
    if (d[0] * -o[1] + d[1] * o[0] < 0) pts.reverse();
    segs.push({ a: pts[0], b: pts[1] });
  }
  const plan = newPlan(name); const fid = plan.floors[0].id;
  plan.floors[0].height = Math.max(2.2, Math.min(4, height > 1.5 ? height : 2.6));
  let rooms = roomsFromSection(segs);
  if (!rooms.length) rooms = roomsFromSection(segs, 0.05, true);
  rooms.forEach((pts, i) => plan.rooms.push({ id: uid('room'), floorId: fid, name: 'Raum ' + (i + 1), area: null, points: pts, floorMat: 'wood' }));
  if (!rooms.length) {
    for (const s of mergeCollinear(segs).filter((s) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) > 0.2).slice(0, 500)) plan.walls.push({ id: uid('w'), floorId: fid, a: s.a, b: s.b, thickness: 0.1 });
    notes.push('Keine geschlossenen Räume im Schnitt gefunden – Wände als freie Wände übernommen.');
  }
  notes.push('3D-Modell auf ' + (Math.round((cutAt - mn[U]) * k * 100) / 100) + ' m Höhe geschnitten: ' + rooms.length + ' Räume (' + tris.length + ' Dreiecke, Einheit ' + ({ 0.001: 'mm', 0.01: 'cm', 1: 'm' }[k]) + ')');
  return { plan: finishPlan(plan), notes };
}

// rasterise a horizontal section (oriented segments, non-zero winding = solid) and return the
// outlines of the enclosed free areas as room polygons
export function roomsFromSection(segs, cell = 0.05, evenOdd = false) {
  if (!segs.length) return [];
  const b = bounds(segs.flatMap((s) => [s.a, s.b]));
  const x0 = b.minX - cell * 3, y0 = b.minY - cell * 3;
  const W = Math.ceil((b.maxX - b.minX) / cell) + 6, H = Math.ceil((b.maxY - b.minY) / cell) + 6;
  if (W * H > 4e6) throw new Error('Modell zu groß für den Schnitt');
  const solid = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) {
    const y = y0 + (j + 0.5) * cell; const xs = [];
    for (const s of segs) {
      const [ax, ay] = s.a, [bx, by] = s.b;
      if ((ay <= y) === (by <= y)) continue;
      xs.push([ax + ((y - ay) / (by - ay)) * (bx - ax), by > ay ? 1 : -1]);
    }
    xs.sort((p, q) => p[0] - q[0]);
    let w = 0, k = 0;
    for (let i = 0; i < W; i++) {
      const x = x0 + (i + 0.5) * cell;
      while (k < xs.length && xs[k][0] < x) { w += xs[k][1]; k++; }
      if (evenOdd ? k % 2 === 1 : w !== 0) solid[j * W + i] = 1;
    }
  }
  // flood fill free cells; regions touching the border are outside
  const comp = new Int32Array(W * H).fill(-1); const rooms = [];
  for (let start = 0; start < W * H; start++) {
    if (solid[start] || comp[start] >= 0) continue;
    const id = rooms.length; const stack = [start]; comp[start] = id; const cells = []; let border = false;
    while (stack.length) {
      const c = stack.pop(); cells.push(c);
      const i = c % W, j = (c / W) | 0;
      if (i === 0 || j === 0 || i === W - 1 || j === H - 1) border = true;
      for (const n of [c - 1, c + 1, c - W, c + W]) if (n >= 0 && n < W * H && !solid[n] && comp[n] < 0 && !(Math.abs((n % W) - i) > 1)) { comp[n] = id; stack.push(n); }
    }
    rooms.push({ cells, border });
  }
  const out = [];
  for (const r of rooms) {
    if (r.border || r.cells.length * cell * cell < 1) continue;
    const pts = gridOutline(r.cells.map((c) => [c % W, (c / W) | 0]));
    if (pts) out.push(pts.map(([i, j]) => [x0 + i * cell, y0 + j * cell]));
  }
  return out;
}

// outline of a set of grid cells as a simplified polygon in cell units
export function gridOutline(pix, eps = 2.2) {
  const set = new Set(pix.map(([x, y]) => x + ',' + y));
  const has = (x, y) => set.has(x + ',' + y);
  const edges = [];
  for (const [x, y] of pix) {
    if (!has(x, y - 1)) edges.push({ a: [x, y], b: [x + 1, y] });
    if (!has(x + 1, y)) edges.push({ a: [x + 1, y], b: [x + 1, y + 1] });
    if (!has(x, y + 1)) edges.push({ a: [x + 1, y + 1], b: [x, y + 1] });
    if (!has(x - 1, y)) edges.push({ a: [x, y + 1], b: [x, y] });
  }
  const loops = chainLoops(edges, 1);
  if (!loops.length) return null;
  loops.sort((a, b) => Math.abs(polyArea(b)) - Math.abs(polyArea(a)));
  return simplify(loops[0], eps);
}

// ------------------------------------------------------------------ Floorplanner (.fml)
export function importFloorplanner(j, name) {
  const notes = []; const cm = (v) => (parseFloat(v) || 0) / 100;
  const src = j.floors || (j.project && j.project.floors) || [];
  const floors = src.map((f, i) => ({ id: uid('floor'), name: f.name || 'Etage ' + (i + 1), level: f.level ?? i, elevation: cm(f.elevation ?? f.z ?? i * 280), height: cm(f.height ?? 260) || 2.6 }));
  const plan = newPlan(j.name || name, floors.length ? floors : undefined);
  src.forEach((f, i) => {
    const fid = plan.floors[i] ? plan.floors[i].id : plan.floors[0].id;
    for (const d of f.designs || [f]) {
      for (const a of d.areas || []) {
        const pts = (a.poly || a.points || []).map((p) => [cm(p.x), cm(p.y)]);
        if (pts.length >= 3 && Math.abs(polyArea(pts)) > 0.3) plan.rooms.push({ id: uid('room'), floorId: fid, name: a.name || 'Raum ' + (plan.rooms.length + 1), area: null, points: pts, floorMat: 'wood' });
      }
      for (const w of d.walls || []) {
        const a = [cm(w.a.x), cm(w.a.y)], b = [cm(w.b.x), cm(w.b.y)];
        const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        if (!(d.areas || []).length) plan.walls.push({ id: uid('w'), floorId: fid, a, b, thickness: cm(w.thickness) || 0.12 });
        for (const o of w.openings || []) {
          const t = o.t != null ? o.t : 0.5;
          const isWin = /window|fenster/i.test(o.type || o.asset || o.refid || '');
          plan.openings.push(opening(fid, isWin ? 'window' : 'door', a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, ang, cm(o.width) || (isWin ? 1.2 : 0.9), cm(o.z_height) || undefined, isWin ? cm(o.z) || 0.9 : 0));
        }
      }
      for (const it of d.items || []) {
        const nm = it.name || it.refid || '';
        plan.furniture.push(furniture(fid, guessKind(nm), cm(it.x), cm(it.y), cm(it.width) || 0.5, cm(it.height) || 0.5, cm(it.z_height ?? it.depth) || 0.8, ((it.rotation || 0) * Math.PI) / 180, { label: nm }));
      }
    }
  });
  notes.push('Floorplanner: ' + plan.rooms.length + ' Räume, ' + plan.openings.length + ' Öffnungen, ' + plan.furniture.length + ' Möbel');
  return { plan: finishPlan(plan), notes };
}

// ------------------------------------------------------------------ Valetudo robot map
export function importValetudo(j, name) {
  const notes = [];
  const ps = (j.pixelSize || 5) / 100;
  const plan = newPlan(name || 'Saugroboter-Karte'); const fid = plan.floors[0].id;
  const pixelsOf = (layer) => {
    if (layer.pixels && layer.pixels.length) { const out = []; for (let i = 0; i < layer.pixels.length; i += 2) out.push([layer.pixels[i], layer.pixels[i + 1]]); return out; }
    const c = layer.compressedPixels || []; const out = [];
    for (let i = 0; i + 2 < c.length; i += 3) for (let k = 0; k < c[i + 2]; k++) out.push([c[i] + k, c[i + 1]]);
    return out;
  };
  const segs = (j.layers || []).filter((l) => l.type === 'segment');
  const outline = (pix) => { const p = gridOutline(pix); return p ? p.map(([x, y]) => [x * ps, y * ps]) : null; };
  for (const s of segs) {
    const pix = pixelsOf(s); if (pix.length < 20) continue;
    const pts = outline(pix); if (!pts || pts.length < 3) continue;
    const md = s.metaData || {};
    plan.rooms.push({ id: uid('room'), floorId: fid, name: md.name || 'Raum ' + (md.segmentId ?? plan.rooms.length + 1), area: null, points: orthogonalize(pts), floorMat: 'wood', vacuumSegment: md.segmentId != null ? String(md.segmentId) : undefined });
  }
  if (!plan.rooms.length) {
    const floor = (j.layers || []).find((l) => l.type === 'floor');
    if (floor) { const pts = outline(pixelsOf(floor)); if (pts) plan.rooms.push({ id: uid('room'), floorId: fid, name: 'Grundfläche', area: null, points: orthogonalize(pts), floorMat: 'wood' }); }
  }
  const dock = (j.entities || []).find((e) => e.type === 'charger_location');
  // entity coordinates are in centimetres
  if (dock && dock.points) plan.devices.push({ id: uid('d'), floorId: fid, kind: 'vacuum', entity: '', x: dock.points[0] / 100, y: dock.points[1] / 100, z: 0 });
  notes.push('Valetudo: ' + plan.rooms.length + ' Räume mit Saug-Segmenten' + (dock ? ', Ladestation gesetzt' : ''));
  notes.push('Saugroboter-Karten zeigen keine Wände – Türen und Fenster im Editor ergänzen.');
  return { plan: finishPlan(plan), notes };
}

// snap almost-horizontal / vertical edges to exact axes
function orthogonalize(pts) {
  const out = pts.map((p) => [...p]);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < out.length; i++) {
    const a = out[i], b = out[(i + 1) % out.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (Math.abs(dy) < Math.abs(dx) * 0.12) { const y = (a[1] + b[1]) / 2; a[1] = y; b[1] = y; }
    else if (Math.abs(dx) < Math.abs(dy) * 0.12) { const x = (a[0] + b[0]) / 2; a[0] = x; b[0] = x; }
  }
  return out;
}
