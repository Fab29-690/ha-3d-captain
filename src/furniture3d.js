// Procedural furniture and device models. Everything is built from simple primitives at the origin:
// width along local x, depth along local z (front = +z), standing on y = 0.
import * as THREE from 'three';
import { build, natural } from './Furniture.js';
import { ball, block } from './Look.js';

const TONES = { fabric: '#7f8b99', fabric2: '#9a6e5c', wood: '#a7794d', light_wood: '#cfae84', white: '#f1f0ec', dark: '#2a2e35', metal: '#b9bdc3', green: '#4d8a47', leaf: '#3f7f3a', trunk: '#6a4a2f', glass: '#a9d8f0', water: '#4fb3e6', black: '#111317', rug: '#b79a7a', red: '#b8403a', panel: '#1b2a4a' };

// colour + opacity of a material role in a given style (used for building and for style blending)
export function matSpec(s, role, opts = {}) {
  if (role === 'glass') return { color: s.solid ? TONES.glass : s.edge, opacity: s.solid ? 0.25 : 0.12, transparent: true };
  if (s.solid) return { color: opts.color || TONES[role] || s.furniture, opacity: 1 };
  const c = role === 'water' ? s.water : role === 'leaf' || role === 'green' ? '#063a24' : s.furniture;
  return { color: opts.color || c, opacity: 0.55, transparent: true };
}
export function edgeSpec(s, color) { return { color: color || s.furnitureEdge, opacity: s.solid ? s.edgeOpacity * 0.6 : 0.9 }; }

export class Kit {
  // reg(mat, specFn) lets the scene blend this material into a second style (zoom style)
  constructor(style, mats, reg) { this.style = style; this.mats = mats; this.cache = {}; this.reg = reg || null; }
  mat(role, opts = {}) {
    // emissive parts change per object, so they never share a material
    const key = role === 'emissive' ? null : role + JSON.stringify(opts);
    if (key && this.cache[key]) return this.cache[key];
    let m;
    if (role === 'emissive') {
      m = new THREE.MeshStandardMaterial({ color: '#000000', emissive: new THREE.Color(opts.color || '#ffffff'), emissiveIntensity: opts.intensity ?? 1, roughness: 1 });
    } else {
      const sp = matSpec(this.style, role, opts);
      m = new THREE.MeshStandardMaterial({ color: sp.color, transparent: !!sp.transparent || !!this.reg, opacity: sp.opacity, roughness: role === 'metal' ? 0.35 : role === 'glass' ? 0.1 : 0.85, metalness: role === 'metal' && this.style.solid ? 0.6 : role === 'glass' ? 0.1 : 0, depthWrite: role !== 'glass' });
      if (this.reg) this.reg(m, (st) => matSpec(st, role, opts));
    }
    m.userData.role = role === 'emissive' ? '' : role; // Look.js gives every role its surface
    this.mats.push(m);
    if (key) this.cache[key] = m;
    return m;
  }
  edgeMat(color) {
    const key = 'edge' + (color || '');
    if (this.cache[key]) return this.cache[key];
    const sp = edgeSpec(this.style, color);
    const m = new THREE.LineBasicMaterial({ color: sp.color, transparent: true, opacity: sp.opacity });
    if (this.reg) this.reg(m, (st) => edgeSpec(st, color));
    this.mats.push(m); this.cache[key] = m; return m;
  }
  edges(mesh, color) {
    if (this.fine && !this.lines) return;
    if (!this.reg && this.style.solid && this.style.edgeOpacity < 0.3) return;
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 25), this.edgeMat(color));
    e.raycast = () => {};
    mesh.add(e);
  }
  box(parent, w, h, d, x, y, z, role = 'base', opts = {}) {
    w = Math.max(0.001, w); d = Math.max(0.001, d);
    const hh = Math.max(0.001, h);
    const m = new THREE.Mesh(this.fine && role !== 'emissive' ? block(THREE, w, hh, d, role, this.detail) : new THREE.BoxGeometry(w, hh, d), this.mat(role, opts));
    m.position.set(x, y + h / 2, z);
    if (opts.edges !== false) this.edges(m, opts.edgeColor);
    m.castShadow = m.receiveShadow = true;
    parent.add(m); return m;
  }
  cyl(parent, r1, r2, h, x, y, z, role = 'base', opts = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, opts.seg || (this.fine ? 22 : 16)), this.mat(role, opts));
    m.position.set(x, y + h / 2, z);
    if (opts.edges) this.edges(m, opts.edgeColor);
    m.castShadow = m.receiveShadow = true;
    parent.add(m); return m;
  }
  sphere(parent, r, x, y, z, role = 'base', opts = {}) {
    const m = this.fine && role !== 'emissive' ? ball(THREE, this, r, role, opts) : new THREE.Mesh(new THREE.IcosahedronGeometry(r, opts.detail ?? 1), this.mat(role, opts));
    m.position.set(x, y, z);
    if (opts.scaleY) m.scale.y = opts.scaleY;
    if (opts.edges) this.edges(m, opts.edgeColor);
    m.castShadow = m.receiveShadow = true;
    parent.add(m); return m;
  }
}

// cupboards, kitchen units and chests: their fronts and their carcass can have colours of their own
export const CABINETS = new Set(['counter', 'kitchen_l', 'wardrobe', 'sideboard', 'nightstand', 'pantry', 'dresser', 'vanity', 'bookcase', 'filing_cabinet', 'tv_board', 'shelf', 'dishwasher',
  'console_table', 'display_cabinet', 'cube_shelf', 'bar_cabinet', 'wall_cabinet', 'base_cabinet', 'tall_cabinet', 'kitchen_sink', 'sliding_wardrobe', 'open_wardrobe', 'chest', 'changing_table', 'shoe_cabinet', 'bathroom_cabinet', 'broom_cabinet', 'office_cabinet', 'toy_shelf']);
const BODY_ROLES = new Set(['white', 'wood', 'light_wood']);

// finishes (homely styles): wood colour for wood parts and worktops; for cabinets fronts and carcass –
// until a carcass colour is picked, the front colour colours both (as before)
function finishKit(kit, f) {
  const cab = CABINETS.has(f.kind);
  if (!f.woodColor && !(cab && (f.frontColor || f.carcassColor))) return { kit, bodies: null, fronts: 0 };
  const bodies = [], st = { fronts: 0 };
  const carcass = f.carcassColor || f.frontColor;
  const fk = Object.create(kit);
  fk.box = (parent, w, h, d, x, y, z, role = 'base', opts = {}) => {
    let o = opts;
    if (!opts.color && role !== 'emissive') {
      if (cab && BODY_ROLES.has(role) && d <= 0.06 && h >= 0.1 && f.frontColor) { o = { ...opts, color: f.frontColor }; st.fronts++; }
      else if (cab && BODY_ROLES.has(role) && h >= 0.25 && d > 0.06 && carcass) { o = { ...opts, color: carcass }; bodies.push({ parent, w, h, d, x, y, z }); }
      else if (cab && (role === 'dark' || role === 'white') && h <= 0.05 && y >= 0.6 && f.woodColor) o = { ...opts, color: f.woodColor }; // worktop
      else if ((role === 'wood' || role === 'light_wood') && f.woodColor) o = { ...opts, color: f.woodColor };
    }
    return kit.box(parent, w, h, d, x, y, z, role, o);
  };
  fk.cyl = (parent, r1, r2, h, x, y, z, role = 'base', opts = {}) => kit.cyl(parent, r1, r2, h, x, y, z, role, !opts.color && (role === 'wood' || role === 'light_wood') && f.woodColor ? { ...opts, color: f.woodColor } : opts);
  return { kit: fk, bodies, st };
}

// returns { group, parts } where parts holds animated / glowing pieces
export function buildFurniture(baseKit, f) {
  const fin0 = finishKit(baseKit, f);
  const kit = fin0.kit;
  const g = new THREE.Group();
  const parts = {};
  const w = f.w, d = f.d, h = f.h;
  const leg = (x, z, hh, r = 0.025) => kit.box(g, r * 2, hh, r * 2, x, 0, z, 'metal', { edges: false });
  const fin = f.color ? { color: f.color } : {};
  switch (natural(kit, g, f, THREE, parts, fin) ? '' : f.kind) {
    case '': break;
    case 'sofa': case 'armchair': {
      kit.box(g, w, 0.22, d, 0, 0.08, 0, 'fabric', fin);
      kit.box(g, w - 0.36, 0.14, d - 0.25, 0, 0.3, 0.1, 'fabric', fin);
      kit.box(g, w, 0.5, 0.22, 0, 0.3, -d / 2 + 0.11, 'fabric', fin);
      kit.box(g, 0.18, 0.34, d, -w / 2 + 0.09, 0.3, 0, 'fabric', fin);
      kit.box(g, 0.18, 0.34, d, w / 2 - 0.09, 0.3, 0, 'fabric', fin);
      for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) leg(x, z, 0.08);
      break;
    }
    case 'sofa_l': {
      const sd = 0.95;
      kit.box(g, w, 0.3, sd, 0, 0.08, -d / 2 + sd / 2, 'fabric', fin);
      kit.box(g, sd, 0.3, d - sd, w / 2 - sd / 2, 0.08, sd / 2, 'fabric', fin);
      kit.box(g, w, 0.48, 0.22, 0, 0.38, -d / 2 + 0.11, 'fabric', fin);
      kit.box(g, 0.2, 0.3, sd, -w / 2 + 0.1, 0.38, -d / 2 + sd / 2, 'fabric', fin);
      for (let i = 0; i < 3; i++) kit.box(g, 0.42, 0.38, 0.12, -w / 2 + 0.5 + i * 0.7, 0.38, -d / 2 + 0.3, 'fabric2');
      break;
    }
    case 'coffee_table': case 'island': case 'desk': case 'dining_table': {
      const top = f.kind === 'island' ? 'white' : 'wood';
      if (f.kind === 'island') kit.box(g, w, h - 0.04, d, 0, 0, 0, 'white');
      else for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) leg(x, z, h - 0.04);
      kit.box(g, w, 0.04, d, 0, h - 0.04, 0, top);
      if (f.kind === 'dining_table') {
        const n = Math.max(1, Math.round(w / 0.6));
        for (let i = 0; i < n; i++) {
          const x = -w / 2 + (i + 0.5) * (w / n);
          chair(kit, g, x, d / 2 + 0.22, Math.PI);
          chair(kit, g, x, -d / 2 - 0.22, 0);
        }
      }
      if (f.kind === 'desk') {
        kit.box(g, 0.6, 0.36, 0.03, 0, h + 0.08, -d / 2 + 0.15, 'black');
        parts.screen = kit.box(g, 0.56, 0.32, 0.005, 0, h + 0.1, -d / 2 + 0.17, 'emissive', { color: '#7fb4ff', intensity: 0, edges: false });
        kit.box(g, 0.05, 0.1, 0.05, 0, h, -d / 2 + 0.14, 'metal', { edges: false });
      }
      break;
    }
    case 'chair': chair(kit, g, 0, 0, 0); break;
    case 'office_chair': {
      kit.cyl(g, 0.3, 0.3, 0.05, 0, 0, 0, 'dark');
      kit.cyl(g, 0.03, 0.03, 0.42, 0, 0.05, 0, 'metal');
      kit.box(g, 0.5, 0.08, 0.5, 0, 0.47, 0, 'dark');
      kit.box(g, 0.46, 0.55, 0.06, 0, 0.55, -0.24, 'dark');
      break;
    }
    case 'tv': {
      kit.box(g, w, h, 0.05, 0, 0, 0, 'black');
      parts.screen = kit.box(g, w - 0.04, h - 0.04, 0.004, 0, 0.02, 0.028, 'emissive', { color: '#2a6cff', intensity: 0, edges: false });
      break;
    }
    case 'tv_board': kit.box(g, w, h, d, 0, 0.08, 0, 'white'); leg(-w / 2 + 0.1, 0, 0.08); leg(w / 2 - 0.1, 0, 0.08); break;
    case 'shelf': {
      kit.box(g, 0.03, h, d, -w / 2 + 0.015, 0, 0, 'wood'); kit.box(g, 0.03, h, d, w / 2 - 0.015, 0, 0, 'wood');
      for (let i = 0; i <= 5; i++) kit.box(g, w - 0.06, 0.025, d, 0, (h - 0.03) * i / 5, 0, 'wood', { edges: i === 0 || i === 5 });
      for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) kit.box(g, 0.05 + 0.03 * ((i * j) % 3), 0.22, d * 0.7, -w / 2 + 0.15 + j * (w - 0.3) / 3, (h - 0.03) * i / 5 + 0.025, 0, ['red', 'fabric', 'green', 'white'][(i + j) % 4], { edges: false });
      break;
    }
    case 'rug': kit.box(g, w, 0.012, d, 0, 0, 0, 'rug', { ...fin, edgeColor: kit.style.solid ? undefined : kit.style.edge }); break;
    case 'plant': {
      kit.cyl(g, 0.17, 0.13, 0.36, 0, 0, 0, 'white', { edges: true });
      kit.sphere(g, 0.3, 0, 0.75, 0, 'leaf', { edges: true, edgeColor: '#2bff88', detail: 0 });
      kit.sphere(g, 0.22, 0.08, 1.02, 0.05, 'leaf', { edges: true, edgeColor: '#2bff88', detail: 0 });
      break;
    }
    case 'floor_lamp': {
      kit.cyl(g, 0.15, 0.17, 0.03, 0, 0, 0, 'metal');
      kit.cyl(g, 0.012, 0.012, h - 0.3, 0, 0.03, 0, 'metal');
      parts.shade = kit.cyl(g, 0.12, 0.2, 0.28, 0, h - 0.3, 0, 'emissive', { color: '#ffd6a0', intensity: 0.05, edges: true, seg: 20 });
      parts.lightPos = new THREE.Vector3(0, h - 0.2, 0);
      break;
    }
    case 'speaker': {
      kit.box(g, w, h, d, 0, 0, 0, 'dark');
      parts.glow = kit.box(g, w * 0.7, 0.02, 0.005, 0, h * 0.15, d / 2 + 0.003, 'emissive', { color: '#00e5ff', intensity: 0, edges: false });
      break;
    }
    case 'counter': {
      kit.box(g, w, 0.82, d, 0, 0.06, 0, 'white');
      kit.box(g, w, 0.04, d + 0.02, 0, 0.88, 0.01, 'dark');
      kit.box(g, w, 0.7, 0.35, 0, 1.5, -d / 2 + 0.175, 'white');
      kit.box(g, 0.5, 0.01, 0.4, -w / 4, 0.92, 0, 'black', { edges: false });
      kit.box(g, 0.45, 0.02, 0.35, w / 4, 0.915, 0, 'metal', { edges: false });
      for (let i = 1; i < Math.round(w / 0.6); i++) kit.box(g, 0.005, 0.78, 0.005, -w / 2 + i * w / Math.round(w / 0.6), 0.08, d / 2 + 0.002, 'dark', { edges: false });
      break;
    }
    case 'fridge': {
      kit.box(g, w, h, d - 0.05, 0, 0, -0.025, 'white');
      const pivot = new THREE.Group(); pivot.position.set(w / 2, 0, d / 2 - 0.05); g.add(pivot);
      kit.box(pivot, w, h, 0.05, -w / 2, 0, 0.025, 'white');
      parts.door = pivot; parts.doorMax = -1.9;
      parts.inner = kit.box(g, w - 0.06, h - 0.1, 0.01, 0, 0.05, d / 2 - 0.06, 'emissive', { color: '#dff4ff', intensity: 0, edges: false });
      break;
    }
    case 'oven': {
      kit.box(g, w, h, d, 0, 0, 0, 'white');
      kit.box(g, w - 0.08, 0.45, 0.01, 0, 0.75, d / 2 + 0.005, 'black', { edges: false });
      parts.glow = kit.box(g, w - 0.14, 0.33, 0.004, 0, 0.81, d / 2 + 0.012, 'emissive', { color: '#ff7a2a', intensity: 0, edges: false });
      break;
    }
    case 'bed_double': case 'bed_single': {
      kit.box(g, w, 0.3, d, 0, 0, 0, 'wood');
      kit.box(g, w - 0.06, 0.2, d - 0.12, 0, 0.3, 0.03, 'white');
      kit.box(g, w, 0.9, 0.08, 0, 0, -d / 2 + 0.04, 'wood');
      const pillows = f.kind === 'bed_double' ? [-w / 4, w / 4] : [0];
      for (const x of pillows) kit.box(g, w / pillows.length - 0.15, 0.12, 0.4, x, 0.5, -d / 2 + 0.33, 'white');
      parts.glow = kit.box(g, w - 0.04, 0.1, d * 0.6, 0, 0.5, d * 0.17, 'fabric', fin);
      break;
    }
    case 'nightstand': kit.box(g, w, h, d, 0, 0, 0, 'wood'); break;
    case 'wardrobe': {
      const n = Math.max(1, Math.round(w / 0.5));
      kit.box(g, w, h, d, 0, 0, 0, 'white');
      for (let i = 1; i < n; i++) kit.box(g, 0.006, h - 0.04, 0.006, -w / 2 + i * w / n, 0.02, d / 2 + 0.003, 'dark', { edges: false });
      break;
    }
    case 'bathtub': {
      kit.box(g, w, h, d, 0, 0, 0, 'white');
      kit.box(g, w - 0.14, 0.01, d - 0.14, 0, h - 0.03, 0, 'water', { edges: false });
      break;
    }
    case 'shower': {
      kit.box(g, w, 0.05, d, 0, 0, 0, 'white');
      kit.box(g, w, h, 0.01, 0, 0.05, d / 2, 'glass', { edgeColor: kit.style.edge });
      kit.box(g, 0.01, h, d, w / 2, 0.05, 0, 'glass', { edgeColor: kit.style.edge });
      kit.cyl(g, 0.1, 0.1, 0.02, -w / 4, 1.95, -d / 4, 'metal');
      break;
    }
    case 'toilet': {
      kit.box(g, 0.36, 0.4, 0.5, 0, 0, 0.06, 'white');
      kit.box(g, 0.4, 0.04, 0.48, 0, 0.4, 0.06, 'white');
      kit.box(g, 0.4, 0.35, 0.16, 0, 0.4, -d / 2 + 0.08, 'white');
      break;
    }
    case 'basin': {
      kit.box(g, w, 0.5, d, 0, 0.3, 0, 'wood');
      kit.box(g, w, 0.05, d, 0, 0.8, 0, 'white');
      kit.box(g, w * 0.8, 0.7, 0.01, 0, 1.15, -d / 2 + 0.005, 'glass');
      break;
    }
    case 'washer': case 'dryer': {
      kit.box(g, w, h, d, 0, 0, 0, 'white');
      const door = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 24), kit.mat('metal'));
      door.position.set(0, 0.42, d / 2 + 0.01); g.add(door);
      parts.glow = new THREE.Mesh(new THREE.CircleGeometry(0.15, 24), kit.mat('emissive', { color: f.kind === 'dryer' ? '#ffb000' : '#00e5ff', intensity: 0 }));
      parts.glow.position.set(0, 0.42, d / 2 + 0.008); g.add(parts.glow);
      parts.spin = door;
      break;
    }
    case 'radiator': {
      for (let i = 0; i < 8; i++) kit.box(g, w / 8 - 0.02, h, d, -w / 2 + (i + 0.5) * w / 8, 0, 0, 'white', { edges: i === 0 || i === 7 });
      parts.glow = kit.box(g, w, h * 0.9, 0.005, 0, h * 0.05, d / 2 + 0.004, 'emissive', { color: '#ff5a1f', intensity: 0, edges: false });
      break;
    }
    case 'stairs': {
      const steps = Math.max(3, Math.round(h / 0.18));
      const sh = h / steps, sd = d / steps;
      for (let i = 0; i < steps; i++) kit.box(g, w, sh, sd, 0, i * sh, d / 2 - (i + 0.5) * sd, 'wood', { edges: true, edgeColor: kit.style.edge });
      break;
    }
    case 'tree': {
      kit.cyl(g, 0.12, 0.18, h * 0.45, 0, 0, 0, 'trunk', { edges: true, edgeColor: '#ff9a3c' });
      kit.sphere(g, w / 2, 0, h * 0.62, 0, 'leaf', { edges: true, edgeColor: '#2bff88', detail: 1, scaleY: 1.1 });
      break;
    }
    case 'bush': kit.sphere(g, w / 2, 0, h * 0.45, 0, 'leaf', { edges: true, edgeColor: '#2bff88', detail: 1, scaleY: h / w * 1.2 }); break;
    case 'bench': {
      kit.box(g, w, 0.05, 0.45, 0, 0.42, 0.05, 'wood');
      kit.box(g, w, 0.35, 0.04, 0, 0.5, -d / 2 + 0.05, 'wood');
      for (const x of [-w / 2 + 0.1, w / 2 - 0.1]) kit.box(g, 0.05, 0.42, 0.45, x, 0, 0.05, 'dark');
      break;
    }
    case 'solar': {
      // aluminium frame, dark cells, module grid (portrait modules ≈ 1.13 × 1.72 m)
      kit.box(g, w, 0.035, d, 0, 0, 0, 'metal');
      parts.glow = kit.box(g, w - 0.03, 0.006, d - 0.03, 0, 0.035, 0, 'emissive', { color: f.look === 'blue' ? '#2a5bd0' : '#1a2f66', intensity: 0.05, edges: false });
      const cols = Math.max(1, Math.round(w / 1.13)), rows = Math.max(1, Math.round(d / 1.72));
      for (let i = 1; i < cols; i++) kit.box(g, 0.02, 0.044, d, -w / 2 + (i * w) / cols, 0, 0, 'metal', { edges: false });
      for (let j = 1; j < rows; j++) kit.box(g, w, 0.044, 0.02, 0, 0, -d / 2 + (j * d) / rows, 'metal', { edges: false });
      break;
    }
    case 'wallbox': case 'battery': {
      kit.box(g, w, h, d, 0, 0, 0, f.kind === 'battery' ? 'white' : 'dark');
      parts.glow = kit.box(g, w * 0.6, 0.03, 0.005, 0, h * 0.7, d / 2 + 0.003, 'emissive', { color: '#2bff88', intensity: 0, edges: false });
      break;
    }
    case 'inverter': case 'grid_meter': case 'fuse_box': {
      kit.box(g, w, h, d, 0, 0, 0, f.kind === 'fuse_box' ? 'white' : 'dark');
      parts.glow = kit.box(g, w * 0.5, h * 0.18, 0.005, 0, h * 0.6, d / 2 + 0.003, 'emissive', { color: f.kind === 'grid_meter' ? '#ffb000' : '#2bff88', intensity: 0, edges: false });
      break;
    }
    case 'gas_meter': case 'water_meter': {
      const gas = f.kind === 'gas_meter';
      kit.box(g, w, h, d, 0, 0, 0, gas ? 'metal' : 'white');
      parts.glow = kit.box(g, w * 0.6, h * 0.22, 0.005, 0, h * 0.55, d / 2 + 0.003, 'emissive', { color: gas ? '#ff9f43' : '#00b7ff', intensity: 0.8, edges: false });
      for (const x of [-w / 3, w / 3]) kit.cyl(g, 0.025, 0.025, 0.4, x, gas ? h : -0.4, 0, gas ? 'metal' : 'dark', { edges: false });
      break;
    }
    case 'pet_bed': {
      kit.box(g, w, 0.08, d, 0, 0, 0, 'fabric');
      kit.box(g, w, h, 0.1, 0, 0, -d / 2 + 0.05, 'fabric'); kit.box(g, 0.1, h, d, -w / 2 + 0.05, 0, 0, 'fabric'); kit.box(g, 0.1, h, d, w / 2 - 0.05, 0, 0, 'fabric');
      kit.box(g, w - 0.2, 0.06, d - 0.15, 0, 0.08, 0.03, 'fabric2');
      break;
    }
    case 'cat_tree': {
      kit.box(g, w, 0.05, d, 0, 0, 0, 'fabric');
      kit.cyl(g, 0.06, 0.06, h, 0, 0, 0, 'wood');
      for (const [y, x, s2] of [[0.45, 0.12, 0.4], [0.9, -0.1, 0.35], [h - 0.05, 0, 0.45]]) kit.box(g, s2, 0.05, s2, x, y, 0, 'fabric');
      break;
    }
    case 'sideboard': {
      kit.box(g, w, h - 0.12, d, 0, 0.12, 0, 'wood');
      for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) leg(x, z, 0.12);
      for (let i = 1; i < 3; i++) kit.box(g, 0.005, h - 0.2, 0.005, -w / 2 + i * w / 3, 0.16, d / 2 + 0.003, 'dark', { edges: false });
      break;
    }
    case 'fireplace': {
      kit.box(g, w, h, d, 0, 0, 0, 'white');
      kit.box(g, w * 0.6, h * 0.45, 0.02, 0, 0.15, d / 2 + 0.005, 'black', { edges: false });
      parts.glow = kit.box(g, w * 0.5, h * 0.3, 0.01, 0, 0.2, d / 2 + 0.012, 'emissive', { color: '#ff6a1a', intensity: 0, edges: false });
      parts.flicker = true;
      break;
    }
    case 'piano': {
      kit.box(g, w, h, d * 0.55, 0, 0, -d * 0.22, 'black');
      kit.box(g, w, 0.06, d * 0.45, 0, 0.72, d * 0.27, 'black');
      kit.box(g, w - 0.1, 0.02, d * 0.3, 0, 0.78, d * 0.3, 'white', { edges: false });
      kit.box(g, w * 0.6, 0.05, 0.35, 0, 0.45, d / 2 + 0.25, 'black');
      break;
    }
    case 'aquarium': {
      kit.box(g, w, 0.75, d, 0, 0, 0, 'dark');
      kit.box(g, w, h - 0.75, d, 0, 0.75, 0, 'glass', { edgeColor: '#00e5ff' });
      parts.glow = kit.box(g, w - 0.04, (h - 0.8) * 0.85, d - 0.04, 0, 0.77, 0, 'emissive', { color: '#0099ff', intensity: 0.3, edges: false });
      parts.lightPos = new THREE.Vector3(0, h, 0);
      break;
    }
    case 'beanbag': kit.sphere(g, w / 2, 0, h * 0.45, 0, 'fabric', { ...fin, scaleY: 0.75, edges: true, detail: 1 }); break;
    case 'recliner': {
      kit.box(g, w, 0.45, d * 0.75, 0, 0.05, 0.05, 'fabric', fin);
      const back = kit.box(g, w - 0.1, 0.65, 0.2, 0, 0.4, -d / 2 + 0.1, 'fabric', fin); back.rotation.x = -0.25;
      kit.box(g, 0.14, 0.3, d * 0.75, -w / 2 + 0.07, 0.45, 0.05, 'fabric', fin); kit.box(g, 0.14, 0.3, d * 0.75, w / 2 - 0.07, 0.45, 0.05, 'fabric', fin);
      break;
    }
    case 'side_table': kit.cyl(g, w / 2, w / 2, 0.03, 0, h - 0.03, 0, 'wood', { edges: true }); kit.cyl(g, 0.02, 0.02, h - 0.03, 0, 0, 0, 'metal'); kit.cyl(g, w / 3, w / 3, 0.02, 0, 0, 0, 'metal'); break;
    case 'wall_art': {
      kit.box(g, w, h, d, 0, 0, 0, 'wood');
      kit.box(g, w - 0.08, h - 0.08, 0.005, 0, 0.04, d / 2 + 0.003, 'emissive', { color: f.color || '#ff3fd8', intensity: 0.25, edges: false });
      break;
    }
    case 'mirror': kit.box(g, w, h, d, 0, 0, 0, 'glass', { edgeColor: '#e8f1ff' }); break;
    case 'awning': {
      // cassette on the wall (back edge), cloth runs out with the cover position
      kit.box(g, w, h, 0.22, 0, 0, -d / 2 + 0.11, 'white');
      const arm = new THREE.Group(); arm.position.set(0, h * 0.4, -d / 2 + 0.2); g.add(arm);
      const cloth = kit.box(arm, w - 0.1, 0.02, 1, 0, 0, 0.5, 'fabric2', { edges: true });
      cloth.rotation.x = 0.18;
      parts.awning = arm; parts.awningD = d - 0.2;
      break;
    }
    case 'curtain': {
      const left = new THREE.Group(); left.position.x = -w / 2; g.add(left);
      const right = new THREE.Group(); right.position.x = w / 2; g.add(right);
      kit.box(left, w / 2, h, d, w / 4, 0, 0, 'fabric2', fin);
      kit.box(right, w / 2, h, d, -w / 4, 0, 0, 'fabric2', fin);
      kit.box(g, w + 0.2, 0.03, 0.03, 0, h, 0, 'metal', { edges: false });
      parts.curtain = [left, right];
      break;
    }
    case 'ceiling_fan': {
      const spin = new THREE.Group(); spin.position.y = 0.1; g.add(spin);
      for (let i = 0; i < 4; i++) { const b2 = kit.box(spin, w / 2, 0.015, 0.12, w / 4, 0, 0, 'wood'); const piv = new THREE.Group(); piv.rotation.y = (i * Math.PI) / 2; piv.add(b2); spin.add(piv); }
      kit.cyl(g, 0.1, 0.1, 0.12, 0, 0.05, 0, 'white', { edges: true });
      kit.cyl(g, 0.015, 0.015, h - 0.15, 0, 0.15, 0, 'metal');
      parts.spinY = spin; parts.mountTop = true;
      break;
    }
    case 'air_purifier': kit.cyl(g, w / 2, w / 2, h, 0, 0, 0, 'white', { edges: true, seg: 24 }); parts.glow = kit.cyl(g, w / 2 - 0.02, w / 2 - 0.02, 0.02, 0, h, 0, 'emissive', { color: '#2bff88', intensity: 0, seg: 24 }); break;
    case 'soundbar': kit.box(g, w, h, d, 0, 0, 0, 'black'); parts.glow = kit.box(g, w * 0.3, 0.008, 0.003, 0, h * 0.4, d / 2 + 0.002, 'emissive', { color: '#ffffff', intensity: 0, edges: false }); break;
    case 'game_console': kit.box(g, w, h, d, 0, 0, 0, 'white'); parts.glow = kit.box(g, w * 0.8, 0.01, 0.004, 0, h * 0.5, d / 2 + 0.003, 'emissive', { color: '#2a6cff', intensity: 0, edges: false }); break;
    case 'projector_screen': {
      kit.box(g, w + 0.1, 0.1, 0.1, 0, h, 0, 'white');
      const roll = new THREE.Group(); roll.position.y = h; g.add(roll);
      const sc = kit.box(roll, w, 1, 0.005, 0, -1, 0, 'white', { edgeColor: kit.style.edge });
      parts.roll = roll; parts.rollH = h; parts.rollMesh = sc;
      break;
    }
    case 'bar_stool': kit.cyl(g, 0.18, 0.18, 0.06, 0, h - 0.06, 0, 'dark', { edges: true }); kit.cyl(g, 0.025, 0.025, h - 0.06, 0, 0, 0, 'metal'); kit.cyl(g, 0.2, 0.2, 0.02, 0, 0, 0, 'metal'); break;
    case 'kitchen_l': {
      const dd = 0.62;
      kit.box(g, w, 0.82, dd, 0, 0.06, -d / 2 + dd / 2, 'white'); kit.box(g, w, 0.04, dd + 0.02, 0, 0.88, -d / 2 + dd / 2, 'dark');
      kit.box(g, dd, 0.82, d - dd, -w / 2 + dd / 2, 0.06, dd / 2, 'white'); kit.box(g, dd + 0.02, 0.04, d - dd, -w / 2 + dd / 2, 0.88, dd / 2, 'dark');
      kit.box(g, w, 0.7, 0.35, 0, 1.5, -d / 2 + 0.175, 'white');
      kit.box(g, 0.5, 0.01, 0.4, w / 4, 0.92, -d / 2 + dd / 2, 'black', { edges: false });
      break;
    }
    case 'dishwasher': case 'wine_fridge': {
      kit.box(g, w, h, d, 0, 0, 0, f.kind === 'wine_fridge' ? 'black' : 'white');
      if (f.kind === 'wine_fridge') { kit.box(g, w - 0.08, h - 0.12, 0.005, 0, 0.06, d / 2 + 0.003, 'glass'); parts.glow = kit.box(g, w - 0.12, h - 0.16, 0.004, 0, 0.08, d / 2 - 0.02, 'emissive', { color: '#7fb4ff', intensity: 0, edges: false }); }
      else parts.glow = kit.box(g, w * 0.5, 0.012, 0.004, 0, h - 0.06, d / 2 + 0.003, 'emissive', { color: '#2bff88', intensity: 0, edges: false });
      break;
    }
    case 'microwave': kit.box(g, w, h, d, 0, 0, 0, 'metal'); kit.box(g, w * 0.65, h * 0.7, 0.005, -w * 0.12, h * 0.15, d / 2 + 0.003, 'black', { edges: false }); parts.glow = kit.box(g, w * 0.6, h * 0.62, 0.004, -w * 0.12, h * 0.19, d / 2 + 0.006, 'emissive', { color: '#ffcc66', intensity: 0, edges: false }); break;
    case 'coffee_machine': kit.box(g, w, h, d, 0, 0, 0, 'black'); kit.cyl(g, 0.04, 0.035, 0.08, 0, 0.03, d / 2 - 0.06, 'white'); parts.glow = kit.box(g, w * 0.6, 0.02, 0.004, 0, h - 0.06, d / 2 + 0.003, 'emissive', { color: '#ffb000', intensity: 0, edges: false }); break;
    case 'range_hood': {
      kit.box(g, w, 0.12, d, 0, 0, 0, 'metal'); kit.box(g, w * 0.35, h - 0.12, d * 0.5, 0, 0.12, -d * 0.15, 'metal');
      parts.glow = kit.box(g, w * 0.8, 0.005, d * 0.6, 0, -0.003, 0, 'emissive', { color: '#fff4cc', intensity: 0, edges: false });
      break;
    }
    case 'pantry': {
      kit.box(g, w, h, d - 0.04, 0, 0, -0.02, 'white');
      const pivot = new THREE.Group(); pivot.position.set(w / 2, 0, d / 2 - 0.04); g.add(pivot);
      kit.box(pivot, w, h, 0.03, -w / 2, 0, 0.015, 'white');
      parts.door = pivot; parts.doorMax = -1.7;
      break;
    }
    case 'crib': {
      kit.box(g, w, 0.12, d, 0, 0.3, 0, 'white');
      for (const z of [-d / 2, d / 2]) kit.box(g, w, 0.03, 0.03, 0, h - 0.03, z, 'white');
      for (let i = 0; i <= 10; i++) for (const z of [-d / 2, d / 2]) kit.box(g, 0.02, h - 0.03, 0.02, -w / 2 + (i * w) / 10, 0, z, 'white', { edges: false });
      for (const x of [-w / 2, w / 2]) kit.box(g, 0.04, h, d, x, 0, 0, 'white');
      break;
    }
    case 'bunk_bed': {
      for (const y of [0.2, h - 0.35]) { kit.box(g, w, 0.12, d, 0, y, 0, 'wood'); kit.box(g, w - 0.06, 0.15, d - 0.1, 0, y + 0.12, 0, 'white'); }
      for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) for (const z of [-d / 2 + 0.03, d / 2 - 0.03]) kit.box(g, 0.06, h, 0.06, x, 0, z, 'wood', { edges: false });
      for (let i = 1; i < 6; i++) kit.box(g, 0.04, 0.03, 0.4, w / 2 + 0.02, (i * (h - 0.3)) / 6, d / 2 - 0.3, 'wood', { edges: false });
      kit.box(g, 0.03, 0.25, d - 0.1, -w / 2 + 0.015, h - 0.08, 0, 'wood');
      break;
    }
    case 'dresser': {
      kit.box(g, w, h, d - 0.05, 0, 0, -0.025, 'wood');
      for (let i = 0; i < 3; i++) {
        const dr = kit.box(g, w - 0.04, h / 3 - 0.03, 0.05, 0, 0.02 + (i * h) / 3, d / 2 - 0.025, 'light_wood');
        if (i === 2) parts.drawer = dr;
      }
      break;
    }
    case 'vanity': {
      kit.box(g, w, 0.04, d, 0, h - 0.04, 0, 'white');
      for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) kit.box(g, 0.04, h - 0.04, d, x, 0, 0, 'white');
      kit.box(g, w * 0.7, 0.8, 0.02, 0, h + 0.1, -d / 2 + 0.01, 'glass', { edgeColor: '#ffd1f6' });
      break;
    }
    case 'kids_table': kit.box(g, w, 0.03, d, 0, h - 0.03, 0, 'light_wood', { color: f.color || '#ffd166' }); for (const x of [-w / 2 + 0.04, w / 2 - 0.04]) for (const z of [-d / 2 + 0.04, d / 2 - 0.04]) leg(x, z, h - 0.03); break;
    case 'toy_box': kit.box(g, w, h, d, 0, 0, 0, 'light_wood', { color: f.color || '#4fb3e6' }); kit.box(g, w * 0.3, 0.12, 0.01, 0, h * 0.5, d / 2 + 0.005, 'red', { edges: false }); break;
    case 'bookcase': {
      const cols = Math.max(2, Math.round(w / 0.8));
      kit.box(g, w, h, 0.02, 0, 0, -d / 2 + 0.01, 'wood');
      for (let c = 0; c <= cols; c++) kit.box(g, 0.025, h, d, -w / 2 + (c * w) / cols, 0, 0, 'wood', { edges: c === 0 || c === cols });
      for (let r = 0; r <= 6; r++) kit.box(g, w, 0.025, d, 0, ((h - 0.025) * r) / 6, 0, 'wood', { edges: false });
      for (let c = 0; c < cols; c++) for (let r = 0; r < 6; r++) if ((c + r) % 3 !== 0) kit.box(g, w / cols * 0.6, 0.25, d * 0.75, -w / 2 + (c + 0.45) * w / cols, ((h - 0.025) * r) / 6 + 0.025, 0, ['red', 'fabric', 'green', 'white', 'fabric2'][(c * 3 + r) % 5], { edges: false });
      break;
    }
    case 'filing_cabinet': kit.box(g, w, h - 0.05, d, 0, 0.05, 0, 'white'); for (let i = 1; i < 3; i++) kit.box(g, w - 0.02, 0.005, 0.005, 0, 0.05 + (i * (h - 0.05)) / 3, d / 2 + 0.003, 'dark', { edges: false }); break;
    case 'printer_3d': {
      kit.box(g, w, 0.06, d, 0, 0, 0, 'dark'); kit.box(g, w, 0.04, d, 0, h - 0.04, 0, 'dark');
      for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) for (const z of [-d / 2 + 0.02, d / 2 - 0.02]) kit.box(g, 0.03, h, 0.03, x, 0, z, 'metal', { edges: false });
      const grow = new THREE.Group(); grow.position.y = 0.06; g.add(grow);
      const part = kit.box(grow, 0.14, 0.2, 0.14, 0, 0, 0, 'emissive', { color: '#ff3fd8', intensity: 0.8, edgeColor: '#ff3fd8' });
      part.raycast = THREE.Mesh.prototype.raycast;
      parts.grow = grow; grow.scale.y = 0.001;
      parts.glow = kit.box(g, 0.08, 0.02, 0.004, -w / 2 + 0.08, 0.02, d / 2 + 0.003, 'emissive', { color: '#2bff88', intensity: 0, edges: false });
      break;
    }
    case 'server_rack': {
      kit.box(g, w, h, d, 0, 0, 0, 'black');
      parts.leds = [];
      for (let i = 0; i < 6; i++) parts.leds.push(kit.box(g, 0.06, 0.012, 0.004, -w / 2 + 0.1, 0.1 + i * 0.17, d / 2 + 0.003, 'emissive', { color: i % 2 ? '#2bff88' : '#00e5ff', intensity: 0, edges: false }));
      parts.glow = parts.leds[0];
      break;
    }
    case 'router': case 'access_point': {
      if (f.kind === 'access_point') kit.cyl(g, w / 2, w / 2, h, 0, 0, 0, 'white', { edges: true, seg: 24 });
      else { kit.box(g, w, h, d, 0, 0, 0, 'black'); for (const x of [-w / 3, w / 3]) kit.box(g, 0.01, 0.15, 0.01, x, h, -d / 2 + 0.02, 'black', { edges: false }); }
      parts.glow = f.kind === 'access_point' ? kit.cyl(g, w / 2 - 0.03, w / 2 - 0.03, 0.005, 0, h, 0, 'emissive', { color: '#00e5ff', intensity: 0, seg: 24 }) : kit.box(g, w * 0.6, 0.006, 0.004, 0, h * 0.5, d / 2 + 0.003, 'emissive', { color: '#2bff88', intensity: 0, edges: false });
      parts.waves = true;
      break;
    }
    case 'smart_speaker': kit.cyl(g, w / 2, w / 2, h, 0, 0, 0, 'fabric', { edges: true, seg: 20 }); parts.glow = kit.cyl(g, w / 2, w / 2, 0.01, 0, h, 0, 'emissive', { color: '#00e5ff', intensity: 0, seg: 20 }); break;
    case 'heatpump': {
      kit.box(g, w, h, d, 0, 0, 0, 'white');
      const grille = new THREE.Mesh(new THREE.TorusGeometry(h * 0.33, 0.02, 6, 28), kit.mat('dark')); grille.position.set(-w * 0.15, h * 0.5, d / 2 + 0.01); g.add(grille);
      const fan = new THREE.Group(); fan.position.set(-w * 0.15, h * 0.5, d / 2 + 0.005); g.add(fan);
      for (let i = 0; i < 3; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(h * 0.6, 0.06, 0.01), kit.mat('dark')); bl.rotation.z = (i * Math.PI) / 3; fan.add(bl); }
      parts.spin = fan;
      parts.glow = kit.box(g, 0.12, 0.03, 0.005, w * 0.3, h * 0.75, d / 2 + 0.003, 'emissive', { color: '#ff5a1f', intensity: 0, edges: false });
      parts.holo = new THREE.Vector3(0, h + 0.5, 0);
      break;
    }
    case 'hot_water_tank': {
      kit.cyl(g, w / 2, w / 2, h, 0, 0, 0, 'white', { edges: true, seg: 24 });
      parts.level = kit.cyl(g, w / 2 + 0.005, w / 2 + 0.005, h * 0.8, 0, 0.05, 0, 'emissive', { color: '#ff5a1f', intensity: 0, seg: 24 });
      parts.level.material.transparent = true; parts.level.material.opacity = 0.35;
      parts.holo = new THREE.Vector3(0, h + 0.4, 0);
      break;
    }
    case 'double_basin': {
      kit.box(g, w, 0.5, d, 0, 0.3, 0, 'wood'); kit.box(g, w, 0.05, d, 0, 0.8, 0, 'white');
      for (const x of [-w / 4, w / 4]) kit.cyl(g, 0.18, 0.15, 0.12, x, 0.85, 0, 'white', { edges: true });
      kit.box(g, w * 0.9, 0.8, 0.01, 0, 1.15, -d / 2 + 0.005, 'glass');
      break;
    }
    case 'towel_radiator': {
      for (const x of [-w / 2 + 0.02, w / 2 - 0.02]) kit.box(g, 0.03, h, 0.03, x, 0, 0, 'white', { edges: false });
      for (let i = 0; i < 9; i++) kit.box(g, w, 0.025, 0.025, 0, 0.05 + (i * (h - 0.1)) / 8, 0, 'white', { edges: i === 0 || i === 8 });
      parts.glow = kit.box(g, w - 0.04, h - 0.1, 0.004, 0, 0.05, 0.02, 'emissive', { color: '#ff5a1f', intensity: 0, edges: false });
      break;
    }
    case 'laundry_basket': kit.cyl(g, w / 2, w / 2 - 0.04, h, 0, 0, 0, 'white', { edges: true, seg: 14 }); break;
    case 'treadmill': {
      kit.box(g, w, 0.18, d, 0, 0, 0.1, 'dark');
      parts.glow = kit.box(g, w - 0.2, 0.01, d - 0.4, 0, 0.18, 0.15, 'emissive', { color: '#2bff88', intensity: 0, edges: false });
      for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) kit.box(g, 0.05, h - 0.2, 0.05, x, 0.18, -d / 2 + 0.1, 'metal', { edges: false });
      kit.box(g, w, 0.1, 0.3, 0, h - 0.1, -d / 2 + 0.15, 'dark');
      break;
    }
    case 'exercise_bike': kit.box(g, 0.1, 0.1, d, 0, 0, 0, 'dark'); kit.cyl(g, 0.25, 0.25, 0.06, 0, 0.1, d / 2 - 0.3, 'metal', { edges: true }); kit.box(g, 0.06, 0.8, 0.06, 0, 0.1, -0.1, 'metal'); kit.box(g, 0.25, 0.06, 0.3, 0, 0.9, -0.1, 'dark'); kit.box(g, 0.45, 0.04, 0.04, 0, h - 0.05, d / 2 - 0.2, 'metal'); break;
    case 'weight_bench': kit.box(g, 0.3, 0.08, d, 0, 0.42, 0, 'dark'); for (const z of [-d / 2 + 0.15, d / 2 - 0.15]) kit.box(g, 0.4, 0.42, 0.06, 0, 0, z, 'metal'); kit.cyl(g, 0.015, 0.015, 1.4, 0, h + 0.4, -d / 2 + 0.2, 'metal').rotation.z = Math.PI / 2; break;
    case 'garden_table': {
      kit.box(g, w, 0.04, d, 0, h - 0.04, 0, 'wood');
      for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) leg(x, z, h - 0.04);
      for (const z of [-d / 2 - 0.25, d / 2 + 0.25]) kit.box(g, w * 0.9, 0.04, 0.35, 0, 0.44, z, 'wood');
      break;
    }
    case 'lounger': { kit.box(g, w, 0.08, d * 0.7, 0, 0.25, 0.3 * d / 2, 'white'); const b2 = kit.box(g, w, 0.08, d * 0.35, 0, 0.32, -d / 2 + 0.25, 'white'); b2.rotation.x = 0.6; for (const z of [-d / 2 + 0.2, d / 2 - 0.1]) kit.box(g, w, 0.25, 0.04, 0, 0, z, 'metal', { edges: false }); break; }
    case 'grill': {
      kit.box(g, w, 0.5, d, 0, 0.3, 0, 'black'); kit.box(g, w * 0.8, 0.3, d * 0.8, 0, 0.8, 0, 'black');
      for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) kit.box(g, 0.04, 0.3, 0.04, x, 0, 0, 'metal', { edges: false });
      parts.glow = kit.box(g, w * 0.7, 0.01, d * 0.7, 0, 0.81, 0, 'emissive', { color: '#ff3a00', intensity: 0, edges: false });
      parts.holo = new THREE.Vector3(0, h + 0.5, 0);
      break;
    }
    case 'trampoline': {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(w / 2, 0.05, 8, 40), kit.mat('metal')); ring.rotation.x = Math.PI / 2; ring.position.y = h; g.add(ring);
      const mat2 = new THREE.Mesh(new THREE.CircleGeometry(w / 2 - 0.1, 32), kit.mat('black')); mat2.rotation.x = -Math.PI / 2; mat2.position.y = h - 0.02; g.add(mat2);
      for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; kit.box(g, 0.04, h, 0.04, Math.cos(a) * (w / 2 - 0.05), 0, Math.sin(a) * (w / 2 - 0.05), 'metal', { edges: false }); }
      break;
    }
    case 'swing': {
      for (const x of [-w / 2, w / 2]) { const l1 = kit.box(g, 0.08, h * 1.05, 0.08, x, 0, -d / 2 + 0.2, 'wood'); l1.rotation.x = 0.3; const l2 = kit.box(g, 0.08, h * 1.05, 0.08, x, 0, d / 2 - 0.2, 'wood'); l2.rotation.x = -0.3; }
      kit.box(g, w + 0.1, 0.1, 0.1, 0, h, 0, 'wood');
      for (const x of [-0.3, 0.3]) kit.box(g, 0.01, h - 0.5, 0.01, x, 0.5, 0, 'metal', { edges: false });
      kit.box(g, 0.7, 0.04, 0.3, 0, 0.45, 0, 'red');
      break;
    }
    case 'garden_shed': case 'greenhouse': {
      const glass = f.kind === 'greenhouse';
      kit.box(g, w, h * 0.7, d, 0, 0, 0, glass ? 'glass' : 'wood', { edgeColor: glass ? '#2bff88' : undefined });
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.001, Math.hypot(w, 0.001) * 0.72, h * 0.3, 4, 1), glass ? kit.mat('glass') : kit.mat('dark'));
      roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, d / w); roof.position.y = h * 0.85; g.add(roof);
      if (!glass) { const pivot = new THREE.Group(); pivot.position.set(-0.45, 0, d / 2); g.add(pivot); kit.box(pivot, 0.9, 1.9, 0.04, 0.45, 0, 0.02, 'light_wood'); parts.door = pivot; parts.doorMax = 1.5; }
      else kit.box(g, w * 0.8, 0.6, d * 0.4, 0, 0, 0, 'leaf', { edges: true, edgeColor: '#2bff88' });
      break;
    }
    case 'pergola': {
      for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) kit.box(g, 0.12, h, 0.12, x, 0, z, 'wood');
      for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) kit.box(g, w, 0.15, 0.08, 0, h - 0.15, z, 'wood');
      const slats = new THREE.Group(); g.add(slats); parts.slats = [];
      for (let i = 0; i < 10; i++) { const sl = kit.box(slats, 0.18, 0.02, d - 0.1, 0, 0, 0, 'white'); sl.position.set(-w / 2 + 0.2 + (i * (w - 0.4)) / 9, h - 0.08, 0); parts.slats.push(sl); }
      break;
    }
    case 'lamp_post': {
      kit.cyl(g, 0.06, 0.08, h - 0.3, 0, 0, 0, 'dark', { edges: true });
      parts.shade = kit.box(g, 0.25, 0.3, 0.25, 0, h - 0.3, 0, 'emissive', { color: '#ffd6a0', intensity: 0.05 });
      parts.lightPos = new THREE.Vector3(0, h - 0.15, 0);
      break;
    }
    case 'fountain': {
      kit.cyl(g, w / 2, w / 2, 0.35, 0, 0, 0, 'white', { edges: true, seg: 24 });
      kit.cyl(g, 0.1, 0.12, h - 0.2, 0, 0.35, 0, 'white');
      parts.glow = kit.cyl(g, w / 2 - 0.05, w / 2 - 0.05, 0.01, 0, 0.32, 0, 'emissive', { color: '#00b4ff', intensity: 0.15, seg: 24 });
      parts.jet = kit.cyl(g, 0.02, 0.06, 0.6, 0, h - 0.05, 0, 'emissive', { color: '#9fe8ff', intensity: 0.8, seg: 8 });
      break;
    }
    case 'bike': {
      for (const z of [-d / 2 + 0.35, d / 2 - 0.35]) { const wh = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 6, 24), kit.mat('black')); wh.rotation.y = Math.PI / 2; wh.position.set(0, 0.35, z); g.add(wh); }
      kit.box(g, 0.04, 0.04, d - 0.7, 0, 0.6, 0, 'red', { ...fin, edges: false }); kit.box(g, 0.04, 0.5, 0.04, 0, 0.35, -0.15, 'red', { ...fin, edges: false });
      kit.box(g, 0.5, 0.03, 0.03, 0, h - 0.03, d / 2 - 0.4, 'metal', { edges: false });
      parts.whole = true;
      break;
    }
    case 'gate': {
      kit.box(g, 0.1, h + 0.2, 0.1, -w / 2 - 0.05, 0, 0, 'metal'); kit.box(g, 0.1, h + 0.2, 0.1, w / 2 + 0.05, 0, 0, 'metal');
      const pivot = new THREE.Group(); pivot.position.x = -w / 2; g.add(pivot);
      const leaf = new THREE.Group(); leaf.position.x = w / 2; pivot.add(leaf);
      kit.box(leaf, w, 0.06, 0.04, 0, h - 0.06, 0, 'metal'); kit.box(leaf, w, 0.06, 0.04, 0, 0.1, 0, 'metal');
      for (let i = 0; i <= 8; i++) kit.box(leaf, 0.025, h - 0.1, 0.025, -w / 2 + (i * w) / 8, 0.1, 0, 'metal', { edges: false });
      parts.door = pivot; parts.doorMax = -1.4; parts.doorFromCover = true;
      break;
    }
    case 'robot_mower': {
      const body = new THREE.Group(); g.add(body);
      kit.box(body, w, h * 0.6, d, 0, 0.08, 0, 'green', { edgeColor: '#2bff88' }); kit.box(body, w * 0.7, h * 0.3, d * 0.6, 0, 0.08 + h * 0.6, 0, 'dark');
      parts.mower = body;
      break;
    }
    case 'pergola_roof': {
      for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) for (const z of [-d / 2 + 0.08, 0, d / 2 - 0.08]) kit.box(g, 0.12, h - 0.15, 0.12, x, 0, z, 'wood');
      kit.box(g, w + 0.3, 0.15, d + 0.3, 0, h - 0.15, 0, 'glass', { edgeColor: kit.style.edge });
      break;
    }
    default: if (!build(kit, g, f, THREE, parts, fin)) kit.box(g, w, h, d, 0, 0, 0, 'base');
  }
  // carcass and fronts in two colours: a cabinet without separate fronts gets a thin front panel on its body
  if (fin0.bodies && f.frontColor && f.carcassColor && f.frontColor !== f.carcassColor && !fin0.st.fronts) {
    for (const b of fin0.bodies) {
      if (b.d > b.w) baseKit.box(b.parent, 0.01, b.h - 0.02, b.d - 0.02, b.x + b.w / 2 + 0.005, b.y + 0.01, b.z, 'white', { color: f.frontColor, edges: false });
      else baseKit.box(b.parent, b.w - 0.02, b.h - 0.02, 0.01, b.x, b.y + 0.01, b.z + b.d / 2 + 0.005, 'white', { color: f.frontColor, edges: false });
    }
  }
  return { group: g, parts };
}

function chair(kit, g, x, z, rot) {
  const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = rot; g.add(c);
  kit.box(c, 0.42, 0.04, 0.42, 0, 0.44, 0, 'wood');
  kit.box(c, 0.42, 0.42, 0.03, 0, 0.48, -0.2, 'wood');
  for (const lx of [-0.18, 0.18]) for (const lz of [-0.18, 0.18]) kit.box(c, 0.03, 0.44, 0.03, lx, 0, lz, 'metal', { edges: false });
}

let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.2)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace;
  return glowTex;
}
