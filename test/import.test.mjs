import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import fs from 'node:fs';
import { importSH3D, importDXF, importMesh, parseOBJ, parseSTL, parseGLTF, importRoomPlan, importFloorplanner, importValetudo, unzip } from '../src/importers.js';
import { polyArea, deriveWalls, nearestWall } from '../src/model.js';
const area = (r) => Math.abs(polyArea(r.points));

// --- zip writer (deflate) for the test
function zip(files) {
  const parts = [], central = []; let off = 0;
  for (const [name, text] of files) {
    const data = Buffer.from(text); const comp = zlib.deflateRawSync(data); const nb = Buffer.from(name);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nb.length, 26);
    parts.push(lh, nb, comp);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, nb); off += 30 + nb.length + comp.length;
  }
  const cd = Buffer.concat(central); const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...parts, cd, e]));
}

// Sweet Home 3D
const xml = `<?xml version='1.0'?><home version='7000' name='Test'>
<level id='l0' name='EG' elevation='0' height='250' floorThickness='12'/><level id='l1' name='OG' elevation='262' height='250'/>
<room level='l0' name='Wohnen'><point x='0' y='0'/><point x='500' y='0'/><point x='500' y='400'/><point x='0' y='400'/></room>
<room level='l0' name='K&amp;che'><point x='500' y='0'/><point x='800' y='0'/><point x='800' y='400'/><point x='500' y='400'/></room>
<room level='l1' name='Schlafen'><point x='0' y='0'/><point x='800' y='0'/><point x='800' y='400'/><point x='0' y='400'/></room>
<wall level='l0' xStart='0' yStart='0' xEnd='800' yEnd='0' thickness='20' height='250'/>
<doorOrWindow level='l0' name='Fenster' x='250' y='0' width='120' depth='20' height='140' elevation='90' angle='0' doorOrWindow='true'/>
<doorOrWindow level='l0' name='Tür' x='500' y='200' width='90' depth='10' height='205' angle='1.5707963' doorOrWindow='true'/>
<pieceOfFurniture level='l0' name='Sofa 3er' x='200' y='300' width='220' depth='90' height='85' angle='3.14'/>
<furnitureGroup name='G'><pieceOfFurniture level='l1' name='Doppelbett' x='400' y='200' width='180' depth='200' height='50'/></furnitureGroup>
</home>`;
const shz = zip([['Home', 'binary'], ['Home.xml', xml]]); fs.writeFileSync(new URL('./fixtures/haus.sh3d', import.meta.url), shz);
const sh = await importSH3D(shz, 'Test');
assert.equal(sh.plan.floors.length, 2); assert.equal(sh.plan.rooms.length, 3);
assert.equal(sh.plan.rooms[1].name, 'K&che');
assert.equal(sh.plan.openings.length, 2); assert.equal(sh.plan.openings[0].kind, 'window'); assert.equal(sh.plan.openings[0].sill, 0.9);
assert.deepEqual(sh.plan.furniture.map((f) => f.kind).sort(), ['bed_double', 'sofa']);
const eg = sh.plan.floors.find((f) => f.name === 'EG');
const walls = deriveWalls(sh.plan, eg.id);
for (const o of sh.plan.openings) assert.ok(nearestWall([o.x, o.y], walls, 0.45), 'sh3d opening on a wall');
console.log('sh3d ok', sh.notes.join(' | '));

// DXF in mm: outline + 2 rooms as closed LWPOLYLINEs + a line
const lw = (pts) => ['0', 'LWPOLYLINE', '8', 'A', '90', String(pts.length), '70', '1', ...pts.flatMap(([x, y]) => ['10', String(x), '20', String(y)])];
const dxf = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES',
  ...lw([[-150, -150], [8150, -150], [8150, 6150], [-150, 6150]]), ...lw([[0, 0], [4000, 0], [4000, 6000], [0, 6000]]), ...lw([[4000, 0], [8000, 0], [8000, 6000], [4000, 6000]]),
  '0', 'LINE', '8', 'W', '10', '2000', '20', '0', '11', '2000', '21', '3000', '0', 'ENDSEC', '0', 'EOF'].join('\n');
const dx = importDXF(dxf, 'cad');
assert.equal(dx.plan.rooms.length, 2, 'outline dropped'); assert.ok(Math.abs(area(dx.plan.rooms[0]) - 24) < 0.01);
assert.equal(dx.plan.walls.length, 1);
console.log('dxf ok', dx.notes.join(' | '));

// OBJ: two rooms with 20cm thick walls (boxes), y-up
const boxes = [];
const box = (x0, z0, x1, z1) => boxes.push([x0, z0, x1, z1]);
box(-0.2, -0.2, 8.2, 0); box(-0.2, 6, 8.2, 6.2); box(-0.2, 0, 0, 6); box(8, 0, 8.2, 6); box(3.95, 0, 4.05, 6);
let obj = '', vi = 0;
for (const [x0, z0, x1, z1] of boxes) {
  const v = [[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1], [x0, 2.5, z0], [x1, 2.5, z0], [x1, 2.5, z1], [x0, 2.5, z1]];
  obj += v.map((p) => 'v ' + p.join(' ')).join('\n') + '\n';
  const f = [[1, 2, 3, 4], [5, 6, 7, 8], [1, 2, 6, 5], [2, 3, 7, 6], [3, 4, 8, 7], [4, 1, 5, 8]];
  obj += f.map((q) => 'f ' + q.map((i) => i + vi).join(' ')).join('\n') + '\n'; vi += 8;
}
const om = importMesh(parseOBJ(obj), 'mesh', 'y');
assert.equal(om.plan.rooms.length, 2, 'two rooms from mesh slice: ' + om.plan.rooms.length);
assert.ok(om.plan.rooms.every((r) => Math.abs(area(r) - 23.7) < 0.3), om.plan.rooms.map(area).join(','));
console.log('obj ok', om.notes.join(' | '));

// STL binary of the same model (z-up, mm)
const tris = parseOBJ(obj).map((t) => t.map(([x, y, z]) => [x * 1000, z * 1000, y * 1000]));
const buf = Buffer.alloc(84 + tris.length * 50); buf.writeUInt32LE(tris.length, 80);
tris.forEach((t, i) => t.forEach((p, k) => p.forEach((c, j) => buf.writeFloatLE(c, 84 + i * 50 + 12 + k * 12 + j * 4))));
const st = importMesh(parseSTL(new Uint8Array(buf)), 'stl', 'auto');
assert.equal(st.plan.rooms.length, 2, 'stl rooms ' + st.plan.rooms.length);
console.log('stl ok', st.notes.join(' | '));

// GLB: same triangles in one mesh, with a node translation
const flat = new Float32Array(parseOBJ(obj).flat(2));
const json = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, translation: [10, 0, 5] }], meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }], accessors: [{ bufferView: 0, componentType: 5126, count: flat.length / 3, type: 'VEC3' }], bufferViews: [{ buffer: 0, byteLength: flat.byteLength }], buffers: [{ byteLength: flat.byteLength }] };
let js = Buffer.from(JSON.stringify(json)); while (js.length % 4) js = Buffer.concat([js, Buffer.from(' ')]);
const bin = Buffer.from(flat.buffer);
const glb = Buffer.alloc(12 + 8 + js.length + 8 + bin.length);
glb.write('glTF', 0); glb.writeUInt32LE(2, 4); glb.writeUInt32LE(glb.length, 8);
glb.writeUInt32LE(js.length, 12); glb.writeUInt32LE(0x4e4f534a, 16); js.copy(glb, 20);
glb.writeUInt32LE(bin.length, 20 + js.length); glb.writeUInt32LE(0x004e4942, 24 + js.length); bin.copy(glb, 28 + js.length);
const gl = importMesh(parseGLTF(new Uint8Array(glb), 'glb'), 'glb', 'y');
assert.equal(gl.plan.rooms.length, 2);
console.log('glb ok', gl.notes.join(' | '));

// RoomPlan: 4 walls of a 4x3 room, one door, one bed
const M = (x, y, z, ang) => [Math.cos(ang), 0, Math.sin(ang), 0, 0, 1, 0, 0, -Math.sin(ang), 0, Math.cos(ang), 0, x, y, z, 1];
const rp = { walls: [{ dimensions: [4, 2.5, 0], transform: M(2, 1.25, 0, 0) }, { dimensions: [3, 2.5, 0], transform: M(4, 1.25, 1.5, Math.PI / 2) }, { dimensions: [4, 2.5, 0], transform: M(2, 1.25, 3, 0) }, { dimensions: [3, 2.5, 0], transform: M(0, 1.25, 1.5, Math.PI / 2) }],
  doors: [{ dimensions: [0.9, 2, 0], transform: M(1, 1, 3, 0) }], windows: [{ dimensions: [1.2, 1.2, 0], transform: M(4, 1.5, 1.5, Math.PI / 2) }], openings: [],
  objects: [{ category: { bed: {} }, dimensions: [1.6, 0.5, 2], transform: M(2, 0.25, 1.5, 0) }] };
const ri = importRoomPlan(rp, 'scan');
assert.equal(ri.plan.rooms.length, 1); assert.ok(Math.abs(area(ri.plan.rooms[0]) - 12) < 0.05, 'roomplan area ' + area(ri.plan.rooms[0]));
assert.equal(ri.plan.openings.length, 2); assert.equal(ri.plan.furniture[0].kind, 'bed_double');
const rw = deriveWalls(ri.plan, ri.plan.floors[0].id);
for (const o of ri.plan.openings) assert.ok(nearestWall([o.x, o.y], rw, 0.45), 'roomplan opening on wall');
console.log('roomplan ok', ri.notes.join(' | '));

// Floorplanner
const fml = { name: 'FP', floors: [{ name: 'EG', designs: [{ areas: [{ name: 'Bad', poly: [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 250 }, { x: 0, y: 250 }] }], walls: [{ a: { x: 0, y: 0 }, b: { x: 300, y: 0 }, thickness: 20, openings: [{ type: 'window', t: 0.5, width: 100, z: 100 }] }], items: [{ name: 'Badewanne', x: 150, y: 200, width: 170, height: 75, z_height: 60, rotation: 0 }] }] }] };
const fp = importFloorplanner(fml, 'fp');
assert.equal(fp.plan.rooms[0].name, 'Bad'); assert.equal(fp.plan.openings[0].kind, 'window'); assert.equal(fp.plan.furniture[0].kind, 'bathtub');
console.log('floorplanner ok', fp.notes.join(' | '));

// Valetudo: an L-shaped segment and a rectangle, compressed pixels, pixelSize 5cm
const runs = (x, y0, y1, len) => { const c = []; for (let y = y0; y < y1; y++) c.push(x, y, len); return c; };
const vm = { __class: 'ValetudoMap', pixelSize: 5, layers: [
  { type: 'segment', metaData: { segmentId: '16', name: 'Küche' }, compressedPixels: [...runs(0, 0, 40, 60), ...runs(0, 40, 80, 30)] },
  { type: 'segment', metaData: { segmentId: '17' }, compressedPixels: runs(60, 0, 80, 50) }],
  entities: [{ type: 'charger_location', points: [100, 100] }] };
fs.writeFileSync(new URL('./fixtures/valetudo.json', import.meta.url), JSON.stringify(vm));
fs.writeFileSync(new URL('./fixtures/modell.obj', import.meta.url), obj);
const vv = importValetudo(vm, 'robo');
assert.equal(vv.plan.rooms.length, 2);
const k = vv.plan.rooms.find((r) => r.name === 'Küche');
assert.equal(k.vacuumSegment, '16'); assert.equal(k.points.length, 6, 'L-shape has 6 corners: ' + JSON.stringify(k.points));
assert.ok(Math.abs(area(k) - (3 * 2 + 1.5 * 2)) < 0.05, 'L area ' + area(k));
assert.equal(vv.plan.devices.length, 1);
console.log('valetudo ok', vv.notes.join(' | '));
console.log('all import tests passed');
