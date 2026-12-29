// Plan model, geometry helpers and the demo house.
// Coordinates are metres. 2D: x to the right, y downwards. In 3D: x -> x, y -> z, height -> y.
import { defs as moreFurniture } from './Furniture.js';

export const uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 10);
export const clone = (o) => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
// removes every link to Home Assistant from a copied object, however deep it sits (strings like "light.kitchen" become '',
// lists of them lose those entries). Used when a floor is copied (1.18, like NeonPlan 3.5.2).
const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;
export function stripEntities(o) {
  if (Array.isArray(o)) return o.filter((x) => !(typeof x === 'string' && ENTITY_ID.test(x))).map(stripEntities);
  if (o && typeof o === 'object') {
    for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'string' && ENTITY_ID.test(v)) o[k] = ''; else if (v && typeof v === 'object') o[k] = stripEntities(v); }
  }
  return o;
}

export function polyArea(pts) {
  let a = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; }
  return a / 2;
}
export function polyCentroid(pts) {
  const A = polyArea(pts);
  if (Math.abs(A) < 1e-9) { const n = pts.length || 1; return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n]; }
  let cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; const f = x1 * y2 - x2 * y1; cx += (x1 + x2) * f; cy += (y1 + y2) * f; }
  return [cx / (6 * A), cy / (6 * A)];
}
// a point that is guaranteed inside (centroid if inside, otherwise best interior sample)
export function polyLabelPoint(pts) {
  const c = polyCentroid(pts);
  if (pointInPoly(c, pts)) return c;
  const b = bounds(pts); let best = c, bestD = -1;
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
    const p = [b.minX + (b.maxX - b.minX) * i / 12, b.minY + (b.maxY - b.minY) * j / 12];
    if (!pointInPoly(p, pts)) continue;
    let d = Infinity; for (let k = 0; k < pts.length; k++) d = Math.min(d, distToSeg(p, pts[k], pts[(k + 1) % pts.length]).d);
    if (d > bestD) { bestD = d; best = p; }
  }
  return best;
}
export function pointInPoly([x, y], pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export function bounds(pts) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) { if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y; }
  if (!isFinite(minX)) return { minX: 0, minY: 0, maxX: 10, maxY: 8 };
  return { minX, minY, maxX, maxY };
}
export function distToSeg(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy || 1e-12;
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2;
  const tc = Math.max(0, Math.min(1, t));
  const q = [a[0] + tc * dx, a[1] + tc * dy];
  return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), t, q };
}
export const rectPts = (x1, y1, x2, y2) => [[Math.min(x1, x2), Math.min(y1, y2)], [Math.max(x1, x2), Math.min(y1, y2)], [Math.max(x1, x2), Math.max(y1, y2)], [Math.min(x1, x2), Math.max(y1, y2)]];

// ---------------------------------------------------------------- walls
// Derive walls from the room outlines of one floor: shared edges become one interior wall,
// edges with one room become exterior walls. Extra free-standing walls come from plan.walls.
export function deriveWalls(plan, floorId) {
  const rooms = plan.rooms.filter((r) => r.floorId === floorId && r.points.length >= 3 && !r.outdoor);
  const edges = [];
  for (const r of rooms) for (let i = 0; i < r.points.length; i++) {
    const a = r.points[i], b = r.points[(i + 1) % r.points.length];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.02) edges.push({ a, b, room: r.id, edge: i, open: (r.noWalls || []).includes(i) });
  }
  const segs = new Map();
  const EPS = 0.03;
  for (const e of edges) {
    const dx = e.b[0] - e.a[0], dy = e.b[1] - e.a[1]; const L = Math.hypot(dx, dy);
    const ts = [0, 1];
    for (const f of edges) {
      if (f === e) continue;
      const d1 = Math.abs(((f.a[0] - e.a[0]) * dy - (f.a[1] - e.a[1]) * dx) / L);
      const d2 = Math.abs(((f.b[0] - e.a[0]) * dy - (f.b[1] - e.a[1]) * dx) / L);
      if (d1 > EPS || d2 > EPS) continue;
      for (const p of [f.a, f.b]) { const t = ((p[0] - e.a[0]) * dx + (p[1] - e.a[1]) * dy) / (L * L); if (t > 0.001 && t < 0.999) ts.push(t); }
    }
    ts.sort((x, y) => x - y);
    for (let i = 0; i < ts.length - 1; i++) {
      if (ts[i + 1] - ts[i] < 0.001) continue;
      const a = [e.a[0] + dx * ts[i], e.a[1] + dy * ts[i]], b = [e.a[0] + dx * ts[i + 1], e.a[1] + dy * ts[i + 1]];
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const key = Math.round(m[0] * 20) + ':' + Math.round(m[1] * 20);
      let s = segs.get(key);
      if (!s) { s = { id: 'w' + key, a, b, rooms: new Set(), edges: [] }; segs.set(key, s); }
      s.rooms.add(e.room); s.edges.push({ room: e.room, edge: e.edge }); if (e.open) s.open = true;
    }
  }
  const out = [];
  for (const s of segs.values()) {
    const exterior = s.rooms.size < 2;
    out.push({ id: s.id, a: s.a, b: s.b, rooms: [...s.rooms], edges: s.edges, open: !!s.open, exterior, thickness: exterior ? (plan.settings?.extWall ?? 0.3) : (plan.settings?.intWall ?? 0.12) });
  }
  for (const w of plan.walls || []) if (w.floorId === floorId) out.push({ id: w.id, a: w.a, b: w.b, rooms: [], exterior: false, free: true, thickness: w.thickness || 0.1, height: w.height, heightEnd: w.heightEnd });
  return out;
}

// tidy a hand-drawn outline: drop points on a straight line, square nearly straight edges
export function straightenPoints(pts, tolDeg = 4) {
  const tol = Math.tan((tolDeg * Math.PI) / 180);
  let out = pts.map((p) => [...p]);
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < out.length; i++) {
      const a = out[i], b = out[(i + 1) % out.length];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      if (Math.abs(dx) > 1e-6 && Math.abs(dy) / Math.abs(dx) < tol) { const m = Math.round(((a[1] + b[1]) / 2) * 100) / 100; a[1] = m; b[1] = m; }
      else if (Math.abs(dy) > 1e-6 && Math.abs(dx) / Math.abs(dy) < tol) { const m = Math.round(((a[0] + b[0]) / 2) * 100) / 100; a[0] = m; b[0] = m; }
    }
  }
  // remove collinear and duplicate points
  out = out.filter((p, i) => { const q = out[(i + out.length - 1) % out.length], r = out[(i + 1) % out.length]; const cr = (p[0] - q[0]) * (r[1] - q[1]) - (p[1] - q[1]) * (r[0] - q[0]); return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.01 && Math.abs(cr) > 0.002; });
  return out.length >= 3 ? out : pts;
}

export function nearestWall(p, walls, maxD = 0.4) {
  let best = null;
  for (const w of walls) {
    const r = distToSeg(p, w.a, w.b);
    if (r.t < -0.01 || r.t > 1.01) continue;
    if (r.d <= maxD && (!best || r.d < best.d)) best = { wall: w, ...r, angle: Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]) };
  }
  return best;
}

// ---------------------------------------------------------------- catalogue
export const FURNITURE = {
  sofa: { name: 'Sofa', w: 2.2, d: 0.9, h: 0.85, group: 'Wohnen' },
  sofa_l: { name: 'Ecksofa', w: 2.8, d: 1.8, h: 0.85, group: 'Wohnen' },
  armchair: { name: 'Sessel', w: 0.9, d: 0.9, h: 0.9, group: 'Wohnen' },
  coffee_table: { name: 'Couchtisch', w: 1.1, d: 0.6, h: 0.42, group: 'Wohnen' },
  tv: { name: 'Fernseher', w: 1.45, d: 0.08, h: 0.85, elev: 0.55, group: 'Wohnen', entity: 'media_player' },
  tv_board: { name: 'TV-Board', w: 1.8, d: 0.4, h: 0.45, group: 'Wohnen' },
  shelf: { name: 'Regal', w: 1.2, d: 0.35, h: 1.9, group: 'Wohnen' },
  rug: { name: 'Teppich', w: 2.0, d: 1.4, h: 0.01, group: 'Wohnen' },
  plant: { name: 'Pflanze', w: 0.5, d: 0.5, h: 1.2, group: 'Wohnen' },
  floor_lamp: { name: 'Stehlampe', w: 0.4, d: 0.4, h: 1.6, group: 'Wohnen', entity: 'light' },
  speaker: { name: 'Lautsprecher', w: 0.25, d: 0.25, h: 0.9, group: 'Wohnen', entity: 'media_player' },
  dining_table: { name: 'Esstisch + Stühle', w: 1.8, d: 0.9, h: 0.75, group: 'Essen' },
  chair: { name: 'Stuhl', w: 0.45, d: 0.5, h: 0.9, group: 'Essen' },
  counter: { name: 'Küchenzeile', w: 2.4, d: 0.62, h: 0.9, group: 'Küche' },
  island: { name: 'Kücheninsel', w: 1.8, d: 0.9, h: 0.92, group: 'Küche' },
  fridge: { name: 'Kühlschrank', w: 0.62, d: 0.66, h: 1.85, group: 'Küche', entity: 'binary_sensor' },
  oven: { name: 'Backofen-Schrank', w: 0.6, d: 0.62, h: 2.0, group: 'Küche', entity: 'switch' },
  bed_double: { name: 'Doppelbett', w: 1.8, d: 2.1, h: 0.5, group: 'Schlafen' },
  bed_single: { name: 'Einzelbett', w: 1.0, d: 2.05, h: 0.5, group: 'Schlafen' },
  nightstand: { name: 'Nachttisch', w: 0.45, d: 0.4, h: 0.5, group: 'Schlafen' },
  wardrobe: { name: 'Kleiderschrank', w: 2.0, d: 0.6, h: 2.2, group: 'Schlafen' },
  desk: { name: 'Schreibtisch', w: 1.4, d: 0.7, h: 0.75, group: 'Arbeiten', entity: 'switch' },
  office_chair: { name: 'Bürostuhl', w: 0.6, d: 0.6, h: 1.1, group: 'Arbeiten' },
  bathtub: { name: 'Badewanne', w: 1.7, d: 0.75, h: 0.58, group: 'Bad' },
  shower: { name: 'Dusche', w: 0.9, d: 0.9, h: 2.0, group: 'Bad' },
  toilet: { name: 'WC', w: 0.4, d: 0.65, h: 0.75, group: 'Bad' },
  basin: { name: 'Waschtisch', w: 0.8, d: 0.48, h: 0.85, group: 'Bad' },
  washer: { name: 'Waschmaschine', w: 0.6, d: 0.6, h: 0.85, group: 'Technik', entity: 'sensor' },
  dryer: { name: 'Trockner', w: 0.6, d: 0.6, h: 0.85, group: 'Technik', entity: 'sensor' },
  radiator: { name: 'Heizkörper', w: 1.0, d: 0.1, h: 0.6, elev: 0.15, group: 'Technik', entity: 'climate' },
  stairs: { name: 'Treppe', w: 1.0, d: 2.8, h: 2.75, group: 'Bau' },
  car: { name: 'Auto', w: 1.85, d: 4.5, h: 1.45, group: 'Außen', entity: 'device_tracker' },
  tree: { name: 'Baum', w: 2.6, d: 2.6, h: 4.5, group: 'Außen' },
  bush: { name: 'Busch', w: 1.0, d: 1.0, h: 0.9, group: 'Außen' },
  bench: { name: 'Gartenbank', w: 1.5, d: 0.6, h: 0.85, group: 'Außen' },
  bin: { name: 'Mülltonne', w: 0.6, d: 0.7, h: 1.05, group: 'Außen', entity: 'sensor' },
  solar: { name: 'Solarmodul-Feld', w: 4.0, d: 2.0, h: 0.05, group: 'Energie', entity: 'sensor', tilt: 30 },
  wallbox: { name: 'Wallbox', w: 0.3, d: 0.15, h: 0.45, elev: 1.0, group: 'Energie', entity: 'sensor' },
  battery: { name: 'Batteriespeicher', w: 0.6, d: 0.25, h: 1.1, group: 'Energie', entity: 'sensor' },
  inverter: { name: 'Wechselrichter', w: 0.5, d: 0.2, h: 0.6, elev: 1.0, group: 'Energie', entity: 'sensor' },
  grid_meter: { name: 'Zähler / Netzanschluss', w: 0.45, d: 0.2, h: 0.7, elev: 0.9, group: 'Energie', entity: 'sensor' },
  gas_meter: { name: 'Gaszähler', w: 0.35, d: 0.2, h: 0.3, elev: 1.0, group: 'Energie', entity: 'sensor' },
  water_meter: { name: 'Wasserzähler', w: 0.3, d: 0.15, h: 0.15, elev: 0.6, group: 'Energie', entity: 'sensor' },
  pet_bed: { name: 'Hundekorb', w: 0.9, d: 0.7, h: 0.2, group: 'Wohnen' },
  cat_tree: { name: 'Kratzbaum', w: 0.6, d: 0.6, h: 1.4, group: 'Wohnen' },
  // living
  sideboard: { name: 'Sideboard', w: 1.8, d: 0.45, h: 0.8, group: 'Wohnen' },
  fireplace: { name: 'Kamin', w: 1.2, d: 0.5, h: 1.2, group: 'Wohnen', entity: 'switch' },
  piano: { name: 'Klavier', w: 1.5, d: 0.6, h: 1.25, group: 'Wohnen' },
  aquarium: { name: 'Aquarium', w: 1.2, d: 0.45, h: 1.3, group: 'Wohnen', entity: 'light' },
  beanbag: { name: 'Sitzsack', w: 0.9, d: 0.9, h: 0.6, group: 'Wohnen' },
  recliner: { name: 'Relaxsessel', w: 0.95, d: 1.0, h: 1.05, group: 'Wohnen' },
  side_table: { name: 'Beistelltisch', w: 0.45, d: 0.45, h: 0.55, group: 'Wohnen' },
  wall_art: { name: 'Bild', w: 1.0, d: 0.04, h: 0.7, elev: 1.3, group: 'Wohnen' },
  mirror: { name: 'Spiegel', w: 0.6, d: 0.05, h: 1.7, group: 'Wohnen' },
  awning: { name: 'Markise', w: 3.5, d: 2.5, h: 0.25, elev: 2.3, group: 'Außen', entity: 'cover' },
  curtain: { name: 'Vorhang', w: 2.0, d: 0.08, h: 2.4, group: 'Wohnen', entity: 'cover' },
  ceiling_fan: { name: 'Deckenventilator', w: 1.2, d: 1.2, h: 0.35, group: 'Wohnen', entity: 'fan' },
  air_purifier: { name: 'Luftreiniger', w: 0.35, d: 0.35, h: 0.7, group: 'Wohnen', entity: 'fan' },
  soundbar: { name: 'Soundbar', w: 1.0, d: 0.12, h: 0.08, elev: 0.5, group: 'Wohnen', entity: 'media_player' },
  game_console: { name: 'Spielkonsole', w: 0.4, d: 0.3, h: 0.1, elev: 0.45, group: 'Wohnen', entity: 'media_player' },
  projector_screen: { name: 'Leinwand', w: 2.4, d: 0.1, h: 1.5, elev: 0.9, group: 'Wohnen', entity: 'cover' },
  // kitchen & dining
  bar_stool: { name: 'Barhocker', w: 0.4, d: 0.4, h: 0.8, group: 'Küche' },
  kitchen_l: { name: 'Küche L-Form', w: 2.8, d: 2.0, h: 0.9, group: 'Küche' },
  dishwasher: { name: 'Spülmaschine', w: 0.6, d: 0.6, h: 0.85, group: 'Küche', entity: 'sensor' },
  microwave: { name: 'Mikrowelle', w: 0.5, d: 0.38, h: 0.3, elev: 0.92, group: 'Küche', entity: 'switch' },
  coffee_machine: { name: 'Kaffeemaschine', w: 0.25, d: 0.4, h: 0.38, elev: 0.92, group: 'Küche', entity: 'switch' },
  range_hood: { name: 'Dunstabzug', w: 0.9, d: 0.5, h: 0.6, elev: 1.6, group: 'Küche', entity: 'fan' },
  wine_fridge: { name: 'Weinkühlschrank', w: 0.6, d: 0.6, h: 0.85, group: 'Küche', entity: 'binary_sensor' },
  pantry: { name: 'Vorratsschrank', w: 0.6, d: 0.6, h: 2.1, group: 'Küche', entity: 'binary_sensor' },
  // sleeping & kids
  crib: { name: 'Babybett', w: 1.25, d: 0.65, h: 0.9, group: 'Schlafen' },
  bunk_bed: { name: 'Hochbett', w: 1.0, d: 2.05, h: 1.7, group: 'Schlafen' },
  dresser: { name: 'Kommode', w: 1.2, d: 0.5, h: 0.85, group: 'Schlafen', entity: 'binary_sensor' },
  vanity: { name: 'Schminktisch', w: 1.0, d: 0.45, h: 0.75, group: 'Schlafen' },
  kids_table: { name: 'Kindertisch', w: 0.8, d: 0.6, h: 0.5, group: 'Schlafen' },
  toy_box: { name: 'Spielzeugkiste', w: 0.7, d: 0.45, h: 0.45, group: 'Schlafen' },
  // office & tech
  bookcase: { name: 'Bücherwand', w: 2.4, d: 0.35, h: 2.2, group: 'Arbeiten' },
  filing_cabinet: { name: 'Rollcontainer', w: 0.42, d: 0.55, h: 0.6, group: 'Arbeiten' },
  printer_3d: { name: '3D-Drucker', w: 0.45, d: 0.45, h: 0.5, elev: 0.75, group: 'Arbeiten', entity: 'sensor' },
  server_rack: { name: 'Server-Schrank', w: 0.6, d: 0.6, h: 1.2, group: 'Arbeiten', entity: 'sensor' },
  router: { name: 'Router', w: 0.25, d: 0.18, h: 0.05, elev: 0.8, group: 'Technik', entity: 'binary_sensor' },
  access_point: { name: 'WLAN-Access-Point', w: 0.2, d: 0.2, h: 0.04, group: 'Technik', entity: 'switch' },
  smart_speaker: { name: 'Smart Speaker', w: 0.12, d: 0.12, h: 0.18, elev: 0.75, group: 'Technik', entity: 'media_player' },
  fuse_box: { name: 'Sicherungskasten', w: 0.6, d: 0.12, h: 0.8, elev: 1.0, group: 'Technik' },
  heatpump: { name: 'Wärmepumpe (außen)', w: 1.1, d: 0.45, h: 0.95, group: 'Technik', entity: 'climate' },
  hot_water_tank: { name: 'Warmwasserspeicher', w: 0.65, d: 0.65, h: 1.7, group: 'Technik', entity: 'sensor' },
  // bath
  double_basin: { name: 'Doppelwaschtisch', w: 1.5, d: 0.5, h: 0.85, group: 'Bad' },
  towel_radiator: { name: 'Handtuchheizkörper', w: 0.5, d: 0.08, h: 1.2, elev: 0.2, group: 'Bad', entity: 'climate' },
  laundry_basket: { name: 'Wäschekorb', w: 0.45, d: 0.35, h: 0.6, group: 'Bad' },
  // fitness
  treadmill: { name: 'Laufband', w: 0.8, d: 1.9, h: 1.4, group: 'Fitness', entity: 'switch' },
  exercise_bike: { name: 'Heimtrainer', w: 0.55, d: 1.1, h: 1.3, group: 'Fitness' },
  weight_bench: { name: 'Hantelbank', w: 0.6, d: 1.4, h: 0.5, group: 'Fitness' },
  // outside
  mailbox: { name: 'Briefkasten', w: 0.4, d: 0.25, h: 1.2, group: 'Außen', entity: 'binary_sensor' },
  garden_table: { name: 'Gartentisch', w: 1.6, d: 0.9, h: 0.74, group: 'Außen' },
  lounger: { name: 'Liege', w: 0.7, d: 1.95, h: 0.4, group: 'Außen' },
  grill: { name: 'Grill', w: 1.1, d: 0.6, h: 1.1, group: 'Außen', entity: 'sensor' },
  trampoline: { name: 'Trampolin', w: 3.0, d: 3.0, h: 0.9, group: 'Außen' },
  swing: { name: 'Schaukel', w: 2.0, d: 1.5, h: 2.2, group: 'Außen' },
  garden_shed: { name: 'Gerätehaus', w: 2.5, d: 2.0, h: 2.3, group: 'Außen', entity: 'binary_sensor' },
  pergola: { name: 'Pergola', w: 3.5, d: 3.0, h: 2.5, group: 'Außen', entity: 'cover' },
  lamp_post: { name: 'Laterne', w: 0.3, d: 0.3, h: 2.4, group: 'Außen', entity: 'light' },
  fountain: { name: 'Brunnen', w: 1.2, d: 1.2, h: 0.9, group: 'Außen', entity: 'switch' },
  greenhouse: { name: 'Gewächshaus', w: 2.5, d: 2.0, h: 2.2, group: 'Außen' },
  bike: { name: 'Fahrrad', w: 0.6, d: 1.75, h: 1.05, group: 'Außen', entity: 'device_tracker' },
  gate: { name: 'Tor / Gartentür', w: 1.2, d: 0.08, h: 1.2, group: 'Außen', entity: 'cover' },
  carport: { name: 'Carport', w: 3.0, d: 5.5, h: 2.4, group: 'Außen' },
  pergola_roof: { name: 'Terrassendach', w: 4.0, d: 3.0, h: 2.6, group: 'Außen' },
  box: { name: 'Objekt (Box)', w: 0.6, d: 0.6, h: 0.8, group: 'Sonstiges' },
  robot_mower: { name: 'Mähroboter', w: 0.55, d: 0.7, h: 0.28, group: 'Außen', entity: 'lawn_mower' },
  ...moreFurniture,
};

export const LAMP_KINDS = {
  bulb: 'Deckenleuchte', pendant: 'Pendelleuchte', spot: 'Einbaustrahler', panel: 'LED-Panel', wall: 'Wandleuchte', table: 'Tischlampe', chandelier: 'Kronleuchter',
  track: 'Schienenstrahler', globe: 'Kugelleuchte', bollard: 'Pollerleuchte', spike: 'Erdspieß-Strahler', string: 'Lichterkette',
};
export const DEVICE_KINDS = {
  light: { name: 'Lampe', domain: 'light', icon: '💡' },
  strip: { name: 'LED-Streifen', domain: 'light', icon: '〰️' },
  camera: { name: 'Kamera', domain: 'camera', icon: '📷' },
  vacuum: { name: 'Saugroboter (Station)', domain: 'vacuum', icon: '🧹' },
  sensor: { name: 'Sensor-Anzeige', domain: 'sensor', icon: '🌡️' },
  switch: { name: 'Schalter/Steckdose', domain: 'switch', icon: '🔌' },
  media: { name: 'Lautsprecher', domain: 'media_player', icon: '🔊' },
  button: { name: 'Eigener Knopf', domain: 'script', icon: '⭐' },
};

export const OPENING_KINDS = {
  door: { name: 'Tür', w: 0.9, h: 2.05, sill: 0 },
  front: { name: 'Haustür', w: 1.1, h: 2.15, sill: 0 },
  double: { name: 'Doppeltür', w: 1.6, h: 2.05, sill: 0 },
  slide: { name: 'Schiebe-/Terrassentür', w: 2.2, h: 2.2, sill: 0, glass: true },
  garage: { name: 'Garagentor', w: 2.5, h: 2.1, sill: 0 },
  window: { name: 'Fenster', w: 1.2, h: 1.3, sill: 0.9, glass: true },
  wide: { name: 'Fensterband', w: 2.4, h: 1.4, sill: 0.8, glass: true },
  opening: { name: 'Durchgang', w: 1.2, h: 2.1, sill: 0 },
  glasswall: { name: 'Glaswand', w: 3.0, h: 2.4, sill: 0, glass: true },
  front_side: { name: 'Haustür mit Seitenteil', w: 1.6, h: 2.15, sill: 0 },
  lightwell: { name: 'Kellerfenster mit Lichtschacht', w: 1.0, h: 0.6, sill: 1.6, glass: true },
  liftslide: { name: 'Hebeschiebetür', w: 2.8, h: 2.2, sill: 0, glass: true },
  slidewin: { name: 'Schiebefenster', w: 1.6, h: 1.2, sill: 0.9, glass: true },
  tophung: { name: 'Klappfenster (oben angeschlagen)', w: 1.0, h: 0.7, sill: 1.3, glass: true },
};

export const GARDEN_KINDS = {
  lawn: { name: 'Rasen' }, terrace: { name: 'Terrasse' }, path: { name: 'Weg' }, driveway: { name: 'Einfahrt' },
  bed: { name: 'Beet' }, pool: { name: 'Pool' }, hedge: { name: 'Hecke' }, fence: { name: 'Zaun' }, mound: { name: 'Hügel / Böschung' }, wild: { name: 'Wildfläche' }, balcony: { name: 'Balkon' },
};

export const ROOF_TYPES = { none: 'Kein Dach', flat: 'Flachdach', gable: 'Satteldach', hip: 'Walmdach', pent: 'Pultdach', pyramid: 'Zeltdach' };

// ---------------------------------------------------------------- documents
export function emptyPlan(name = 'Mein Haus') {
  const f = { id: uid('floor'), name: 'Erdgeschoss', level: 0, elevation: 0, height: 2.6, haFloor: null };
  return { id: uid('plan'), name, floors: [f], rooms: [], openings: [], devices: [], furniture: [], garden: [], walls: [], roofParts: [], dormers: [], roofWindows: [], voids: [], roof: { type: 'gable', pitch: 35, overhang: 0.5, ridge: 'auto', entity: '' }, site: { x: 0, y: 0, rot: 0 }, settings: { extWall: 0.3, intWall: 0.12 } };
}

export function emptyDoc() {
  const p = demoPlan();
  const settings = defaultSettings();
  settings.addon = { director: { rules: [{ trigger: 'binary_sensor.tuerklingel', camera: 'camera.haustuer', label: 'Türklingel' }] } };
  settings.statusChips = [
    { kind: 'value', entity: 'sensor.aussentemperatur', name: 'Draußen' },
    { kind: 'value', entity: 'sensor.pv_leistung', name: 'PV' },
    { kind: 'control', entity: 'switch.kaffeemaschine', name: 'Kaffee' },
    { kind: 'control', entity: 'lock.haustuer', name: 'Haustür' },
    { kind: 'warn', entity: 'sensor.co2_buero', name: 'CO₂ Büro', op: '>', value: '900' },
    { kind: 'warn', entity: 'binary_sensor.briefkasten', name: 'Post da', level: 'info', icon: '📬' },
  ];
  settings.zoomStyle = 'homely';
  return { version: 1, activePlan: p.id, plans: [p], settings };
}

export function defaultSettings() {
  return {
    style: 'neon', autoStyle: false, dayStyle: 'homely', eveningStyle: 'homely_evening', nightStyle: 'neon', accent: '',
    quality: 'auto', showLabels: true, showTemps: true, heatmap: '', idleReturn: 0, nightDim: 'off', orbitIdle: false,
    favorites: [], customButtons: [], customStyles: {}, roofInHouseView: true, sunPath: true, lang: 'de',
    explode: true, floorCards: true, badges: true, compass: true, clock: false,
    labels: 'important', zoomStyle: '', zoomScope: 'room', zoomNear: 4, zoomFar: 11, modules: {}, addon: {},
  };
}

// migrate / repair a loaded document
export function normalizeDoc(d) {
  if (!d || !Array.isArray(d.plans) || !d.plans.length) return freshDoc();
  d.settings = { ...defaultSettings(), ...(d.settings || {}) };
  if (!d.templates || typeof d.templates !== 'object') d.templates = {};
  if (!Array.isArray(d.blocks)) d.blocks = [];
  if (!Array.isArray(d.trash)) d.trash = [];
  d.trash = d.trash.filter((t) => Date.now() - t.deletedAt < 30 * 86400000);
  for (const p of d.plans) {
    for (const k of ['floors', 'rooms', 'openings', 'devices', 'furniture', 'garden', 'walls', 'roofParts', 'dormers', 'roofWindows', 'voids']) if (!Array.isArray(p[k])) p[k] = [];
    if (!p.floors.length) p.floors.push({ id: uid('floor'), name: 'Erdgeschoss', level: 0, elevation: 0, height: 2.6 });
    p.roof = { type: 'gable', pitch: 35, overhang: 0.5, ridge: 'auto', ...(p.roof || {}) };
    p.site = { x: 0, y: 0, rot: 0, ...(p.site || {}) };
    p.settings = { extWall: 0.3, intWall: 0.12, ...(p.settings || {}) };
  }
  if (!d.plans.find((p) => p.id === d.activePlan)) d.activePlan = d.plans[0].id;
  return d;
}

export function floorElevation(plan, floorId) {
  const f = plan.floors.find((x) => x.id === floorId);
  return f ? f.elevation : 0;
}
export function sortedFloors(plan) { return [...plan.floors].sort((a, b) => a.level - b.level); }

// footprint of the building: bounds of all indoor rooms
export function planBounds(plan, floorId) {
  const pts = [];
  for (const r of plan.rooms) if ((!floorId || r.floorId === floorId) && !r.outdoor) pts.push(...r.points);
  return bounds(pts);
}

// the ground plate under the house (1.15): as big as the house or flat – its footprint plus a small margin, rounded corners.
// margin: settings.groundMargin in m (0–10); without it 6 % of the longer side, 0,5–2 m (a 12 × 10 m flat gets 0,72 m)
export function groundPlate(w, d, margin) {
  const m = margin != null && margin !== '' && isFinite(+margin) ? Math.max(0, Math.min(10, +margin)) : Math.max(0.5, Math.min(2, Math.max(w, d) * 0.06));
  const W = Math.max(1, w + 2 * m), D = Math.max(1, d + 2 * m);
  return { w: W, d: D, r: Math.min(W, D) * 0.5 * Math.min(1, 0.15 + m / 4), margin: m };
}

// ---------------------------------------------------------------- demo house
export function demoPlan() {
  const eg = 'floor_eg', og = 'floor_og';
  const R = (id, floorId, name, area, points, extra = {}) => ({ id, floorId, name, area, points, floorMat: 'wood', ...extra });
  const rooms = [
    R('r_wohn', eg, 'Wohnzimmer', 'wohnzimmer', rectPts(0, 0, 6, 5)),
    R('r_kueche', eg, 'Küche', 'kueche', rectPts(6, 0, 10, 4.5), { floorMat: 'tiles' }),
    R('r_flur', eg, 'Flur', 'flur', [[3, 5], [6, 5], [6, 4.5], [8.2, 4.5], [8.2, 8], [3, 8]], { floorMat: 'stone' }),
    R('r_wc', eg, 'Gäste-WC', 'bad_eg', rectPts(8.2, 4.5, 10, 8), { floorMat: 'tiles' }),
    R('r_hwr', eg, 'Hauswirtschaft', null, rectPts(0, 5, 3, 8), { floorMat: 'stone' }),
    R('r_schlaf', og, 'Schlafzimmer', 'schlafzimmer', rectPts(0, 0, 5, 4.5), { floorMat: 'carpet' }),
    R('r_kind', og, 'Kinderzimmer', 'kinderzimmer', rectPts(5, 0, 10, 4.5)),
    R('r_bad', og, 'Bad', 'bad', rectPts(0, 4.5, 3, 8), { floorMat: 'tiles', underfloor: true }),
    R('r_flur_og', og, 'Flur OG', null, rectPts(3, 4.5, 6, 8)),
    R('r_buero', og, 'Büro', 'buero', rectPts(6, 4.5, 10, 8)),
  ];
  const O = (id, floorId, kind, x, y, angle, extra = {}) => ({ id, floorId, kind, x, y, angle, width: OPENING_KINDS[kind].w, height: OPENING_KINDS[kind].h, sill: OPENING_KINDS[kind].sill, entity: '', cover: '', lock: '', hinge: 'left', ...extra });
  const H = Math.PI / 2;
  const openings = [
    O('o1', eg, 'front', 5, 8, 0, { entity: 'binary_sensor.haustuer', lock: 'lock.haustuer' }),
    O('o2', eg, 'slide', 3, 0, 0, { entity: 'binary_sensor.terrassentuer' }),
    O('o3', eg, 'window', 0, 2.5, H, { width: 1.6, cover: 'cover.wohnzimmer' }),
    O('o4', eg, 'window', 8, 0, 0, { width: 1.4, cover: 'cover.kueche' }),
    O('o5', eg, 'window', 10, 2.2, H),
    O('o6', eg, 'door', 5.3, 5, 0),
    O('o7', eg, 'door', 7.2, 4.5, 0),
    O('o8', eg, 'door', 8.2, 6.6, H),
    O('o9', eg, 'door', 3, 7.3, H),
    O('o10', eg, 'window', 10, 6.3, H, { width: 0.6, height: 0.8, sill: 1.4 }),
    O('o11', eg, 'window', 0, 6.5, H, { width: 0.9 }),
    O('o12', og, 'window', 2.5, 0, 0, { width: 1.6, cover: 'cover.schlafzimmer' }),
    O('o13', og, 'window', 7.5, 0, 0, { width: 1.4, entity: 'binary_sensor.fenster_kinderzimmer', tilt: true }),
    O('o14', og, 'window', 10, 6.2, H, { width: 1.4, cover: 'cover.buero' }),
    O('o15', og, 'window', 0, 6.2, H, { width: 0.9, height: 1.0, sill: 1.2 }),
    O('o16', og, 'door', 4.2, 4.5, 0),
    O('o17', og, 'door', 5.6, 4.5, 0),
    O('o18', og, 'door', 3, 6.8, H),
    O('o19', og, 'door', 6, 6.8, H),
  ];
  const D = (id, floorId, kind, entity, x, y, extra = {}) => ({ id, floorId, kind, entity, x, y, ...extra });
  const devices = [
    D('d1', eg, 'light', 'light.wohnzimmer_decke', 3, 2.5),
    D('d2', eg, 'strip', 'light.wohnzimmer_led', 5.85, 2.5, { len: 1.6, angle: H, z: 1.2 }),
    D('d3', eg, 'light', 'light.kueche_decke', 8, 2.2),
    D('d4', eg, 'light', 'light.kueche_insel', 8, 2.6, { z: 1.9, pendant: true }),
    D('d5', eg, 'light', 'light.flur', 4.6, 6.5),
    D('d6', eg, 'light', 'light.wc', 9.1, 6.2),
    D('d7', eg, 'camera', 'camera.haustuer', 5.9, 8.25, { angle: H, z: 2.3, motion: 'binary_sensor.kamera_haustuer_bewegung', fov: 90 }),
    D('d8', eg, 'vacuum', 'vacuum.robbi', 7.6, 7.5),
    D('d9', eg, 'light', 'light.garten', 3, -3.6, { z: 0.6, outdoor: true }),
    D('d10', og, 'light', 'light.schlafzimmer', 2.5, 2.4),
    D('d11', og, 'light', 'light.nachttisch', 0.6, 3.4, { z: 0.75 }),
    D('d12', og, 'light', 'light.kinderzimmer', 7.5, 2.3),
    D('d13', og, 'light', 'light.bad', 1.5, 6.2),
    D('d14', og, 'light', 'light.buero', 8, 6.2),
    D('d15', og, 'switch', 'switch.steckdose_buero', 9.6, 7.6, { z: 0.3 }),
  ];
  const F = (id, floorId, kind, x, y, rot = 0, extra = {}) => ({ id, floorId, kind, x, y, rot, w: FURNITURE[kind].w, d: FURNITURE[kind].d, h: FURNITURE[kind].h, entity: '', ...extra });
  const furniture = [
    F('f1', eg, 'sofa_l', 2.0, 2.6, -H),
    F('f2', eg, 'coffee_table', 3.4, 2.6, H),
    F('f3', eg, 'rug', 3.3, 2.6, H, { w: 2.4, d: 1.8 }),
    F('f4', eg, 'tv_board', 5.75, 2.5, H),
    F('f5', eg, 'tv', 5.88, 2.5, H, { entity: 'media_player.tv' }),
    F('f6', eg, 'floor_lamp', 0.5, 4.5, 0, { entity: 'light.wohnzimmer_stehlampe' }),
    F('f7', eg, 'plant', 5.6, 0.45, 0, { entity: 'sensor.pflanze_feuchte', threshold: 20, label: 'Monstera' }),
    F('f8', eg, 'shelf', 0.25, 0.9, -H),
    F('f9', eg, 'counter', 8.0, 0.32, 0, { w: 3.2 }),
    F('f10', eg, 'island', 8, 2.6, 0),
    F('f11', eg, 'fridge', 9.6, 3.9, H, { entity: 'binary_sensor.kuehlschrank' }),
    F('f12', eg, 'oven', 9.6, 3.25, H, { entity: 'switch.kaffeemaschine' }),
    F('f13', eg, 'dining_table', 7.6, 3.85, 0, { w: 1.4 }),
    F('f14', eg, 'stairs', 3.6, 6.5, 0, { w: 1.0, d: 2.6 }),
    F('f15', eg, 'toilet', 9.65, 7.5, H),
    F('f16', eg, 'basin', 9.7, 5.2, H, { w: 0.6 }),
    F('f17', eg, 'washer', 0.4, 7.6, Math.PI, { entity: 'sensor.waschmaschine_leistung', threshold: 20, timeEntity: 'sensor.waschmaschine_rest' }),
    F('f18', eg, 'dryer', 1.05, 7.6, Math.PI),
    F('f19', eg, 'radiator', 1.0, 0.12, 0, { entity: 'climate.wohnzimmer' }),
    F('f20', eg, 'car', 12.5, 5.5, 0, { entity: 'device_tracker.auto', car: { soc: 'sensor.auto_soc', range: 'sensor.auto_reichweite', charging: 'binary_sensor.auto_laedt', lock: 'lock.auto', climate: 'switch.auto_klima' } }),
    F('f21', eg, 'tree', -2.5, -4.5),
    F('f22', eg, 'tree', 13.5, -3),
    F('f23', eg, 'bush', 7.5, -1.2),
    F('f24', eg, 'bench', 1.5, -3.6),
    F('f25', eg, 'wallbox', 10.08, 6.5, -H, { entity: 'sensor.wallbox_leistung' }),
    F('f26', eg, 'bin', 11.0, 8.6, 0, { entity: 'sensor.muell_bio', label: 'Bio', color: '#3f9a3a' }),
    F('f27', eg, 'bin', 11.7, 8.6, 0, { entity: 'sensor.muell_rest', label: 'Restmüll', color: '#555b66' }),
    F('f28', eg, 'inverter', 0.12, 7.25, -H, { entity: 'sensor.pv_leistung' }),
    F('f29', eg, 'battery', 0.15, 5.45, -H, { entity: 'sensor.batterie_soc' }),
    F('f30', eg, 'grid_meter', 1.8, 5.12, 0, { entity: 'sensor.netz_leistung' }),
    F('f31', eg, 'heatpump', -1.0, 6.5, H, { entity: 'climate.waermepumpe', heat: { cop: 'sensor.wp_cop', flow: 'sensor.wp_vorlauf', ret: 'sensor.wp_ruecklauf', dhw: 'sensor.warmwasser', outdoor: 'sensor.aussentemperatur', power: 'sensor.wp_leistung' } }),
    F('f32', eg, 'hot_water_tank', 2.55, 6.0, 0, { entity: 'sensor.warmwasser' }),
    F('f33', eg, 'mailbox', 6.4, 9.2, 0, { entity: 'binary_sensor.briefkasten' }),
    F('f34', eg, 'bar_stool', 7.5, 3.15, 0),
    F('f35', eg, 'bar_stool', 8.5, 3.15, 0),
    F('g1', og, 'bed_double', 2.5, 3.2, Math.PI),
    F('g2', og, 'nightstand', 1.25, 4.2, Math.PI),
    F('g3', og, 'nightstand', 3.75, 4.2, Math.PI),
    F('g4', og, 'wardrobe', 2.5, 0.35, 0),
    F('g5', og, 'bed_single', 8.9, 2.2, H),
    F('g6', og, 'desk', 6.2, 0.45, 0, { w: 1.2 }),
    F('g7', og, 'rug', 7.5, 2.3, 0, { w: 1.8, d: 1.4 }),
    F('g8', og, 'shelf', 5.25, 3.4, -H),
    F('g9', og, 'bathtub', 1.5, 7.55, 0),
    F('g10', og, 'shower', 0.5, 5.0, 0),
    F('g11', og, 'basin', 2.6, 4.8, 0),
    F('g12', og, 'toilet', 2.65, 6.4, H),
    F('g13', og, 'radiator', 1.5, 4.62, 0, { entity: 'climate.bad' }),
    F('g14', og, 'desk', 8.5, 7.55, Math.PI, { entity: 'switch.steckdose_buero' }),
    F('g15', og, 'office_chair', 8.5, 6.9, 0),
    F('g16', og, 'shelf', 6.25, 6.2, -H),
    F('g17', og, 'plant', 9.6, 4.9),
    F('g18', og, 'filing_cabinet', 7.3, 7.7, Math.PI),
    F('g19', og, 'printer_3d', 7.3, 7.7, Math.PI, { entity: 'sensor.drucker_fortschritt', elev: 0.6 }),
    F('g20', og, 'ceiling_fan', 2.5, 1.4, 0, { entity: 'fan.deckenventilator' }),
    F('g21', og, 'towel_radiator', 0.08, 7.0, -H, { entity: 'climate.bad' }),
  ];
  const G = (id, kind, points, extra = {}) => ({ id, floorId: eg, kind, points, ...extra });
  const garden = [
    G('ga1', 'lawn', rectPts(-6, -8, 16, 0)),
    G('ga2', 'terrace', rectPts(0, -3, 6, 0)),
    G('ga3', 'path', rectPts(4.4, 8, 5.6, 12)),
    G('ga4', 'driveway', rectPts(11, 2.5, 14, 12)),
    G('ga5', 'pool', rectPts(9, -6.5, 13, -4)),
    G('ga6', 'bed', rectPts(-0.5, -0.9, -0.0, -0.1)),
    G('ga7', 'hedge', [[-6, -8], [16, -8]]),
  ];
  return {
    id: 'plan_demo', name: 'Demo-Haus',
    floors: [
      { id: eg, name: 'Erdgeschoss', level: 0, elevation: 0, height: 2.75, haFloor: 'eg' },
      { id: og, name: 'Obergeschoss', level: 1, elevation: 3.0, height: 2.6, haFloor: 'og' },
    ],
    rooms, openings, devices, furniture, garden, walls: [],
    roof: { type: 'gable', pitch: 38, overhang: 0.5, ridge: 'auto', entity: 'sensor.pv_leistung', solar: true },
    site: { x: 0, y: 0, rot: 0 },
    settings: { extWall: 0.3, intWall: 0.12 },
  };
}

// a copy of a plan that only holds some rooms (cards for single rooms draw only those)
export function filterPlanRooms(plan, roomIds) {
  const keep = new Set(roomIds);
  const rooms = plan.rooms.filter((r) => keep.has(r.id) || keep.has(r.name));
  if (!rooms.length) return plan;
  const ids = new Set(rooms.map((r) => r.id));
  const floors = new Set(rooms.map((r) => r.floorId));
  const inside = (o) => rooms.some((r) => r.floorId === o.floorId && pointInPoly([o.x, o.y], r.points));
  const near = (o) => rooms.some((r) => r.floorId === o.floorId && r.points.some((p, i) => distToSeg([o.x, o.y], p, r.points[(i + 1) % r.points.length]).d < 0.3));
  return {
    ...plan, rooms, filtered: [...ids],
    floors: plan.floors.filter((f) => floors.has(f.id)),
    openings: plan.openings.filter(near), devices: plan.devices.filter(inside), furniture: plan.furniture.filter(inside),
    garden: [], walls: (plan.walls || []).filter((w) => floors.has(w.floorId) && inside({ floorId: w.floorId, x: (w.a[0] + w.b[0]) / 2, y: (w.a[1] + w.b[1]) / 2 })),
    roof: { ...plan.roof, type: 'none' },
  };
}

export function freshDoc() {
  const p = emptyPlan('Zuhause');
  return { version: 1, activePlan: p.id, plans: [p], settings: defaultSettings(), templates: {} };
}
