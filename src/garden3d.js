// Garten wie echt (1.19): Rasen mit Halmen und Mähstreifen, Beet mit Erde, Einfassung, Stauden und Blumen, Hecke aus
// Blattbüscheln mit Stämmchen darunter – statt flacher Farbflächen und eines grünen Kastens.
// Everything many-times-over (blades, blossoms, leaf clumps) is one InstancedMesh per area, so a big garden stays cheap;
// the tablet level (quality 'low') draws far fewer of them. Shapes are deterministic per area id (same picture every time).
// Colours follow the design: the lawn takes the design's lawn colour, neon designs glow instead of looking natural.
import * as THREE from 'three';
import { pointInPoly, bounds } from './model.js';

// ---------------------------------------------------------------- helpers
const seeded = (id) => { let seed = String(id || 'x').split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7); return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); };
const LEVEL = { high: 1, medium: 0.6, low: 0.25 };
const noRay = (o) => { o.raycast = () => {}; return o; };
function distToEdge(pts, x, y) {
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
    d = Math.min(d, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return d;
}
const area = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a / 2); };

// ---------------------------------------------------------------- textures (painted once, shared)
const TEX = new Map();
function canvasTex(key, size, paint, repeat) {
  if (TEX.has(key)) return TEX.get(key);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); if (!x) return null;
  paint(x, size, seeded(key));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) t.repeat.set(repeat, repeat);
  TEX.set(key, t); return t;
}
// near-white, so the design's colour (material.color) tints it: fine blades in light and shadow, soft patches, two mowing stripes
const lawnTex = () => canvasTex('lawn', 256, (x, S, r) => {
  x.fillStyle = '#e4ead8'; x.fillRect(0, 0, S, S);
  for (const [y0, k] of [[0, 1], [S / 2, 0.88]]) { x.fillStyle = `rgba(${Math.round(255 * k)},${Math.round(255 * k)},${Math.round(240 * k)},0.35)`; x.fillRect(0, y0, S, S / 2); }
  for (let i = 0; i < 18; i++) { const gx = r() * S, gy = r() * S, rad = 20 + r() * 40, g = x.createRadialGradient(gx, gy, 0, gx, gy, rad); const l = r() < 0.5; g.addColorStop(0, l ? 'rgba(255,255,230,0.18)' : 'rgba(60,80,40,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(gx - rad, gy - rad, rad * 2, rad * 2); }
  x.lineCap = 'round';
  for (let i = 0; i < 7000; i++) {
    const px = r() * S, py = r() * S, len = 2 + r() * 4, ang = -Math.PI / 2 + (r() - 0.5) * 0.9, v = 0.62 + r() * 0.5;
    x.strokeStyle = `rgba(${Math.round(200 * v)},${Math.round(235 * v)},${Math.round(170 * v)},${0.35 + r() * 0.4})`; x.lineWidth = 0.6 + r() * 0.8;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len); x.stroke();
  }
}, 0.5);
const soilTex = () => canvasTex('soil', 256, (x, S, r) => {
  x.fillStyle = '#d8cfc6'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) { const v = 0.45 + r() * 0.7, s = 0.8 + r() * 3.2; x.fillStyle = `rgba(${Math.round(190 * v)},${Math.round(165 * v)},${Math.round(140 * v)},${0.4 + r() * 0.5})`; x.beginPath(); x.ellipse(r() * S, r() * S, s, s * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2); x.fill(); }
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(250,245,235,${0.25 + r() * 0.3})`; x.fillRect(r() * S, r() * S, 1.5, 1.5); } // little stones
}, 1.4);
const leafTex = (rep = 1.2) => canvasTex('leaf' + rep, 256, (x, S, r) => {
  x.fillStyle = '#9fb59a'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 1800; i++) {
    const v = 0.55 + r() * 0.65, px = r() * S, py = r() * S, s = 3 + r() * 6, a = r() * Math.PI;
    x.fillStyle = `rgba(${Math.round(185 * v)},${Math.round(230 * v)},${Math.round(165 * v)},${0.55 + r() * 0.4})`;
    x.beginPath(); x.ellipse(px, py, s, s * 0.45, a, 0, Math.PI * 2); x.fill();
  }
  for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(20,40,20,${0.25 + r() * 0.3})`; x.beginPath(); x.arc(r() * S, r() * S, 1 + r() * 2.5, 0, Math.PI * 2); x.fill(); } // gaps between leaves
}, rep);

// three thin blades crossing each other: one grass tuft (merged into one geometry)
let TUFT = null;
function tuftGeo() {
  if (TUFT) return TUFT;
  const pos = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI, c = Math.cos(a) * 0.006, s = Math.sin(a) * 0.006, lean = (k - 1) * 0.012;
    pos.push(-c, 0, -s, c, 0, s, lean, 1, 0);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  TUFT = g; return g;
}

// one InstancedMesh from a list of { x, y, z, sx, sy, sz, ry, c }
function instances(geo, mat, list, shadow) {
  if (!list.length) return null;
  const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(), col = new THREE.Color();
  list.forEach((p, i) => {
    o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); o.scale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1); o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (p.c) m.setColorAt(i, col.set(p.c));
  });
  m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.castShadow = !!shadow; m.receiveShadow = true;
  return noRay(m);
}

// ---------------------------------------------------------------- lawn
export function buildLawn(gg, ga, ctx) {
  const { s, reg, mats, quality } = ctx;
  const shape = new THREE.Shape(ga.points.map((p) => new THREE.Vector2(p[0], -p[1])));
  const geo = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  const tex = s.solid ? lawnTex() : null;
  const lawnCol = s.solid ? new THREE.Color(s.lawn).lerp(new THREE.Color('#5c9a3c'), 0.35) : new THREE.Color(s.lawn);
  const mat = reg(new THREE.MeshStandardMaterial({ color: lawnCol, map: tex, bumpMap: tex, bumpScale: 0.8, roughness: 0.95 }), (st) => ({ color: st.solid ? '#' + new THREE.Color(st.lawn).lerp(new THREE.Color('#5c9a3c'), 0.35).getHexString() : st.lawn }));
  mats.push(mat);
  const m = noRay(new THREE.Mesh(geo, mat)); m.position.y = 0.004; m.receiveShadow = true; gg.add(m);
  // tufts of grass standing out of it (natural designs only; the tablet level draws few)
  if (!s.solid) return;
  const r = seeded(ga.id), b = bounds(ga.points), A = area(ga.points);
  const n = Math.min(Math.round(9000 * (LEVEL[quality] ?? 1)), Math.round(A * 70 * (LEVEL[quality] ?? 1)));
  const base = lawnCol.clone(), list = [], blockers = ctx.blockers || [];
  for (let i = 0, tries = 0; list.length < n && tries < n * 3; tries++, i++) {
    const x = b.minX + r() * (b.maxX - b.minX), z = b.minY + r() * (b.maxY - b.minY);
    if (!pointInPoly([x, z], ga.points) || blockers.some((pts) => pointInPoly([x, z], pts))) continue;
    const h = 0.03 + r() * 0.045, v = 0.8 + r() * 0.35;
    list.push({ x, y: 0.004, z, sx: 1 + r() * 0.8, sy: h, sz: 1 + r() * 0.8, ry: r() * Math.PI, c: base.clone().multiplyScalar(v).offsetHSL((r() - 0.5) * 0.03, 0, 0) });
  }
  const tm = reg(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, side: THREE.DoubleSide }), null);
  mats.push(tm);
  const t = instances(tuftGeo(), tm, list, false); if (t) gg.add(t);
}

// ---------------------------------------------------------------- flower bed
const FLOWERS = ['#e63946', '#ffb703', '#f4a6c6', '#9b7fd4', '#fdfdfd', '#ff7b00', '#5b7cfa', '#ff4d8d'];
export function buildBed(gg, ga, ctx) {
  const { s, reg, mats, quality } = ctx;
  const solid = !!s.solid, lv = LEVEL[quality] ?? 1, r = seeded(ga.id);
  // soil, a little raised and crumbly
  const shape = new THREE.Shape(ga.points.map((p) => new THREE.Vector2(p[0], -p[1])));
  const soilH = 0.08;
  const sg = new THREE.ExtrudeGeometry(shape, { depth: soilH, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 }).rotateX(-Math.PI / 2);
  const tex = solid ? soilTex() : null;
  const soil = reg(new THREE.MeshStandardMaterial({ color: solid ? '#6b4e36' : '#170d1f', map: tex, bumpMap: tex, bumpScale: 1.2, roughness: 1 }), (st) => ({ color: st.solid ? '#6b4e36' : '#170d1f' }));
  mats.push(soil);
  const sm = noRay(new THREE.Mesh(sg, soil)); sm.position.y = -0.01; sm.receiveShadow = true; gg.add(sm);
  // an edging of small stones along the border
  const edge = reg(new THREE.MeshStandardMaterial({ color: solid ? '#a8a294' : s.edge, roughness: 0.85, emissive: new THREE.Color(solid ? '#000' : s.edge), emissiveIntensity: solid ? 0 : 0.35 }), null);
  mats.push(edge);
  const stones = [];
  for (let i = 0; i < ga.points.length; i++) {
    const [ax, ay] = ga.points[i], [bx, by] = ga.points[(i + 1) % ga.points.length], L = Math.hypot(bx - ax, by - ay), ang = Math.atan2(by - ay, bx - ax), k = Math.max(1, Math.round(L / 0.16));
    for (let j = 0; j < k; j++) { const t = (j + 0.5) / k; stones.push({ x: ax + (bx - ax) * t, y: 0.05, z: ay + (by - ay) * t, sx: (L / k) * 0.92, sy: 0.12 + r() * 0.02, sz: 0.07, ry: -ang }); }
  }
  const st = instances(new THREE.BoxGeometry(1, 1, 1), edge, stones, solid); if (st) gg.add(st);
  // plants: a jittered grid inside the border – perennials (leafy mounds) and flowering plants (stems and blossoms)
  const b = bounds(ga.points), small = Math.min(b.maxX - b.minX, b.maxY - b.minY), step = Math.min(0.3, Math.max(0.12, small / 3)) / Math.sqrt(Math.max(0.35, lv));
  const leaves = [], stems = [], blooms = [];
  const green = new THREE.Color(solid ? '#3f7f3a' : '#0c5a35');
  for (let gx = b.minX + step / 2; gx < b.maxX; gx += step) for (let gz = b.minY + step / 2; gz < b.maxY; gz += step) {
    const x = gx + (r() - 0.5) * step * 0.7, z = gz + (r() - 0.5) * step * 0.7;
    if (!pointInPoly([x, z], ga.points) || distToEdge(ga.points, x, z) < 0.07) continue;
    if (leaves.length > 500) break;
    const big = r() < 0.3, rad = big ? 0.12 + r() * 0.08 : 0.07 + r() * 0.05;
    leaves.push({ x, y: soilH + rad * 0.55, z, sx: rad, sy: rad * (big ? 0.9 : 0.75), sz: rad, ry: r() * 6, c: green.clone().multiplyScalar(0.75 + r() * 0.5).offsetHSL((r() - 0.5) * 0.05, 0, 0) });
    if (big && r() < 0.5) continue; // a leafy perennial without flowers
    const col = FLOWERS[Math.floor(r() * FLOWERS.length)], nb = 4 + Math.floor(r() * 5);
    for (let k = 0; k < nb; k++) {
      const a = r() * Math.PI * 2, d = r() * rad * 0.9, h = 0.16 + r() * 0.22, fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d;
      stems.push({ x: fx, y: soilH + h / 2, z: fz, sx: 1, sy: h, sz: 1, rx: (r() - 0.5) * 0.25, rz: (r() - 0.5) * 0.25 });
      const bs = 0.022 + r() * 0.016;
      blooms.push({ x: fx, y: soilH + h, z: fz, sx: bs, sy: bs * 0.6, sz: bs, ry: r() * 6, c: new THREE.Color(col).multiplyScalar(0.85 + r() * 0.25) });
    }
  }
  const lm = reg(new THREE.MeshStandardMaterial({ color: '#ffffff', map: leafTex(3), roughness: 0.85, emissive: new THREE.Color(solid ? '#000' : '#0a5a2a'), emissiveIntensity: solid ? 0 : 0.5 }), null);
  const stm = reg(new THREE.MeshStandardMaterial({ color: solid ? '#4f7f35' : '#1f9f5a', roughness: 0.9 }), null);
  const bm = reg(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, emissive: new THREE.Color(solid ? '#000' : '#ffffff'), emissiveIntensity: solid ? 0 : 0.35 }), null);
  mats.push(lm, stm, bm);
  for (const m of [instances(new THREE.IcosahedronGeometry(1, 1), lm, leaves, solid), instances(new THREE.CylinderGeometry(0.005, 0.006, 1, 4), stm, stems, false), instances(new THREE.IcosahedronGeometry(1, 0), bm, blooms, false)]) if (m) gg.add(m);
}

// ---------------------------------------------------------------- hedge
export function buildHedge(gg, ga, ctx) {
  const { s, reg, mats, quality } = ctx;
  const solid = !!s.solid, lv = LEVEL[quality] ?? 1, r = seeded(ga.id);
  const H = ga.height || 1.2, W = ga.width || 0.6, foot = 0.14; // the leaves start a little above the ground: stems show below
  const green = new THREE.Color(solid ? '#3c7a35' : '#0a3a24');
  const core = reg(new THREE.MeshStandardMaterial({ color: solid ? '#2f5f2a' : '#063a24', map: solid ? leafTex() : null, roughness: 0.95, emissive: new THREE.Color(solid ? '#000' : '#0a5a2a'), emissiveIntensity: solid ? 0 : 0.35 }), null);
  const leafM = reg(new THREE.MeshStandardMaterial({ color: '#ffffff', map: leafTex(3), roughness: 0.9, emissive: new THREE.Color(solid ? '#000' : '#2bff88'), emissiveIntensity: solid ? 0 : 0.04 }), null);
  const wood = reg(new THREE.MeshStandardMaterial({ color: solid ? '#5a4330' : '#2a1d3a', roughness: 1 }), null);
  mats.push(core, leafM, wood);
  const clumps = [], trunks = [];
  const spacing = 0.14 / Math.sqrt(Math.max(0.3, lv));
  for (let i = 0; i < ga.points.length - 1; i++) {
    const [ax, ay] = ga.points[i], [bx, by] = ga.points[i + 1];
    const L = Math.hypot(bx - ax, by - ay); if (L < 0.05) continue;
    const ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy, ny = ux, ang = Math.atan2(by - ay, bx - ax);
    // a dense, darker core so no gap shows through
    const cm = noRay(new THREE.Mesh(new THREE.BoxGeometry(L + W * 0.3, H - foot - 0.06, W * 0.78), core));
    cm.position.set((ax + bx) / 2, foot + (H - foot - 0.06) / 2, (ay + by) / 2); cm.rotation.y = -ang; cm.castShadow = solid; cm.receiveShadow = true; gg.add(cm);
    // leaf clumps over both sides and the top: the outline is bumpy like a clipped hedge
    const nL = Math.max(1, Math.round(L / spacing)), nH = Math.max(2, Math.round((H - foot) / spacing));
    for (let k = 0; k <= nL; k++) {
      const t = k / nL, px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
      for (let j = 0; j < nH; j++) for (const side of [-1, 1]) {
        const y = foot + 0.08 + (j + r() * 0.6) * ((H - foot - 0.12) / nH), off = side * (W / 2 - 0.04 + (r() - 0.5) * 0.05), along = (r() - 0.5) * spacing * 0.8, rad = 0.075 + r() * 0.05;
        clumps.push({ x: px + nx * off + ux * along, y, z: py + ny * off + uy * along, sx: rad, sy: rad * (0.8 + r() * 0.3), sz: rad * 0.8, ry: r() * 6, rx: r() * 0.6, c: green.clone().multiplyScalar(0.62 + 0.33 * (y / H) + r() * 0.35).offsetHSL((r() - 0.5) * 0.04, 0, 0) });
      }
      for (const across of [-0.3, 0, 0.3]) {
        const rad = 0.09 + r() * 0.05;
        clumps.push({ x: px + nx * across * W + ux * (r() - 0.5) * spacing, y: H - 0.06 + (r() - 0.5) * 0.04, z: py + ny * across * W + uy * (r() - 0.5) * spacing, sx: rad, sy: rad * 0.7, sz: rad, ry: r() * 6, c: green.clone().multiplyScalar(1 + r() * 0.4).offsetHSL(0.01, 0, 0.02) });
      }
      if (k % 3 === 0) trunks.push({ x: px + nx * (r() - 0.5) * W * 0.4, y: foot / 2 + 0.02, z: py + ny * (r() - 0.5) * W * 0.4, sx: 1, sy: foot + 0.06, sz: 1, rz: (r() - 0.5) * 0.2 });
    }
  }
  for (const m of [instances(new THREE.IcosahedronGeometry(1, 1), leafM, clumps.slice(0, 12000), solid), instances(new THREE.CylinderGeometry(0.018, 0.024, 1, 5), wood, trunks, solid)]) if (m) gg.add(m);
}
