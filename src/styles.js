// Visual styles. The editor and controls stay neon; the house wears the style.
// Signal colours (lights, open windows, alarms, running devices) stay readable in every style.

// ---------------------------------------------------------------- floors and pavings (1.20)
// Each entry: name, group (for the editor), default colour, painter (surfaces.js), size of one painted tile in metres,
// roughness. The painted structure is near-white, so the colour (default or the room's own) tints it.
export const FLOORS = {
  wood: { name: 'Holzdielen', group: 'Holz', color: '#b98b5e', paint: 'planks', size: 2.4, rough: 0.6 },
  oak: { name: 'Eiche-Dielen hell', group: 'Holz', color: '#c9a46c', paint: 'planks', size: 2.4, rough: 0.6 },
  laminate: { name: 'Laminat', group: 'Holz', color: '#c8a27a', paint: 'laminate', size: 2.4, rough: 0.45 },
  parquet: { name: 'Parkett Stab (Schiffsboden)', group: 'Parkett', color: '#b78a58', paint: 'staves', size: 1.0, rough: 0.5 },
  herringbone: { name: 'Parkett Fischgrät', group: 'Parkett', color: '#b07d4f', paint: 'chevron', size: 1.0, rough: 0.5 },
  basket: { name: 'Parkett Würfel', group: 'Parkett', color: '#bf9466', paint: 'basket', size: 0.8, rough: 0.5 },
  tiles: { name: 'Fliesen 30 × 30', group: 'Fliesen', color: '#d9d6cf', paint: 'tiles2', size: 0.6, rough: 0.35 },
  tiles60: { name: 'Fliesen 60 × 60', group: 'Fliesen', color: '#cfccc5', paint: 'tiles2', size: 1.2, rough: 0.3 },
  tiles_xl: { name: 'Großformat 120 × 60', group: 'Fliesen', color: '#c4c0b8', paint: 'tilesxl', size: 2.4, rough: 0.28 },
  hexagon: { name: 'Sechseck-Fliesen', group: 'Fliesen', color: '#e2dfd8', paint: 'hex', size: 0.6, rough: 0.35 },
  stone: { name: 'Naturstein', group: 'Stein & mehr', color: '#a7a29a', paint: 'flags', size: 1.6, rough: 0.7 },
  terrazzo: { name: 'Terrazzo', group: 'Stein & mehr', color: '#d4cfc6', paint: 'terrazzo', size: 1.0, rough: 0.4 },
  concrete: { name: 'Beton / Estrich', group: 'Stein & mehr', color: '#9a9a9a', paint: 'concrete', size: 2.0, rough: 0.8 },
  carpet: { name: 'Teppich', group: 'Stein & mehr', color: '#8a8f9c', paint: 'carpet', size: 0.5, rough: 1 },
};
export const PAVINGS = {
  slabs60: { name: 'Terrassenplatten 60 × 60', color: '#b9b4ab', paint: 'slabs', size: 1.2, rough: 0.75 },
  slabs_bond: { name: 'Platten im Verband 40 × 60', color: '#aaa49a', paint: 'slabsbond', size: 1.2, rough: 0.75 },
  deck: { name: 'Holzdeck', color: '#8a6b4a', paint: 'deck', size: 2.4, rough: 0.7 },
  cobble: { name: 'Pflaster', color: '#9c958c', paint: 'cobble', size: 1.0, rough: 0.85 },
  polygonal: { name: 'Polygonalplatten', color: '#b3a58f', paint: 'polygonal', size: 2.0, rough: 0.8 },
  gravel: { name: 'Kies', color: '#c9c2b5', paint: 'gravel', size: 0.8, rough: 1 },
};
// what a terrace, a path or a driveway is paved with when nothing was chosen
export const DEFAULT_PAVING = { terrace: 'slabs60', path: 'cobble', driveway: 'cobble', balcony: 'deck' };
const MATS = Object.fromEntries(Object.entries(FLOORS).map(([k, f]) => [k, f.color]));

export const STYLES = {
  realistic: {
    name: 'Realistisch', bg: ['#3d4a61', '#5d6a84'], fog: '#4b5870', ground: '#737a86', lawn: '#3fa77e', paving: '#b9b4ab', water: '#4f9fd6',
    wall: '#f4f3f0', wallOpacity: 1, edge: '#3b414c', edgeOpacity: 0.45, floor: '#d9d3c8', floorMat: true, floorOpacity: 1,
    furniture: '#e7e3dc', furnitureEdge: '#6b7280', roof: '#8b4a38', roofOpacity: 1, ambient: 0.82, sun: 1.5, bloom: 0, bloomRadius: 0.3, bloomThreshold: 0.9,
    solid: true, text: '#1d2633', glow: 0.85, roomTint: 0.22, shadows: true, wallCap: '#2a2e36',
  },
  neon: {
    name: 'Neon', bg: ['#070b18', '#0e1631'], fog: '#0a1024', ground: '#080d1c', lawn: '#06140f', paving: '#0d0b1c', water: '#00384a',
    wall: '#14244d', wallOpacity: 0.3, edge: '#36e3ff', edgeOpacity: 0.75, floor: '#0d1531', floorMat: false, floorOpacity: 0.9,
    furniture: '#1b2d5e', furnitureEdge: '#5f7dff', roof: '#0d0b20', roofOpacity: 0.55, ambient: 0.35, sun: 0.0, bloom: 0.45, bloomRadius: 0.3, bloomThreshold: 0.7,
    solid: false, text: '#bff8ff', glow: 1.0, roomTint: 0.55,
  },
  blueprint: {
    name: 'Blueprint', bg: ['#0b2c66', '#123f88'], fog: '#0b2f66', ground: '#0c336e', lawn: '#0e3a78', paving: '#0f3f80', water: '#1a5aa8',
    wall: '#4677c0', wallOpacity: 0.42, edge: '#d6e7ff', edgeOpacity: 0.9, floor: '#2b5aa0', floorMat: false, floorOpacity: 0.85,
    furniture: '#3f70b8', furnitureEdge: '#d6e7ff', roof: '#14438a', roofOpacity: 0.35, ambient: 0.75, sun: 0.0, bloom: 0.25, bloomRadius: 0.3, bloomThreshold: 0.6,
    solid: false, text: '#ffffff', glow: 1.0, roomTint: 0.6,
  },
  day: {
    name: 'Tag', bg: ['#c3d1e3', '#e4ebf4'], fog: '#d9e2ee', ground: '#c7ced9', lawn: '#9fb9a3', paving: '#d2d4d8', water: '#5fb4e6',
    wall: '#a9b5c8', wallOpacity: 0.6, edge: '#3a4860', edgeOpacity: 0.6, floor: '#e2e6ec', floorMat: false, floorOpacity: 1,
    furniture: '#b9c1cf', furnitureEdge: '#4a5872', roof: '#a4553c', roofOpacity: 1, ambient: 0.85, sun: 1.2, bloom: 0, bloomRadius: 0.3, bloomThreshold: 0.85,
    solid: true, text: '#1d2633', glow: 0.8, roomTint: 0.3, shadows: true,
  },
  night: {
    name: 'Nacht / Fokus', bg: ['#000000', '#05070c'], fog: '#020305', ground: '#030405', lawn: '#040806', paving: '#07080b', water: '#021018',
    wall: '#0b0e14', wallOpacity: 0.6, edge: '#3a4a60', edgeOpacity: 0.6, floor: '#07090d', floorMat: false, floorOpacity: 1,
    furniture: '#0c0f15', furnitureEdge: '#26303f', roof: '#090b10', roofOpacity: 0.6, ambient: 0.12, sun: 0, bloom: 0.8, bloomRadius: 0.4, bloomThreshold: 0.45,
    solid: false, text: '#8fa2bb', glow: 1.6, roomTint: 1.0,
  },
  synthwave: {
    name: 'Synthwave', bg: ['#14002b', '#3d0056'], fog: '#2a003d', ground: '#12001f', lawn: '#16002a', paving: '#1c0030', water: '#3a0066',
    wall: '#2a0640', wallOpacity: 0.35, edge: '#ff3fd8', edgeOpacity: 1, floor: '#1a0430', floorMat: false, floorOpacity: 0.9,
    furniture: '#24083c', furnitureEdge: '#ffb13b', roof: '#20063a', roofOpacity: 0.5, ambient: 0.35, sun: 0, bloom: 0.85, bloomRadius: 0.4, bloomThreshold: 0.5,
    solid: false, text: '#ffd1f6', glow: 1.4, roomTint: 0.9, grid: '#ff3fd8',
  },
  homely: {
    name: 'Wohnlich', bg: ['#ebe8e3', '#f5f3ef'], fog: '#efece7', ground: '#dcd8d0', lawn: '#8dbb6a', paving: '#cbc2b2', water: '#5aaee0',
    wall: '#f7f5f1', wallOpacity: 1, edge: '#c9c3b9', edgeOpacity: 0.35, floor: '#d9c4a6', floorMat: true, floorOpacity: 1,
    furniture: '#eeeae3', furnitureEdge: '#b9b0a2', roof: '#8c4a35', roofOpacity: 1, ambient: 0.8, sun: 1.3, bloom: 0, bloomRadius: 0.4, bloomThreshold: 0.8,
    solid: true, text: '#3a2f25', glow: 0.9, roomTint: 0.35, shadows: true, warm: true, wallCap: '#2a2e36',
  },
  homely_evening: {
    name: 'Wohnlich Abend', bg: ['#1b1626', '#3a2a2e'], fog: '#241b22', ground: '#2a2420', lawn: '#25331f', paving: '#332c26', water: '#1d3a52',
    wall: '#5a4d43', wallOpacity: 1, edge: '#7a6553', edgeOpacity: 0.3, floor: '#6b5440', floorMat: true, floorOpacity: 1,
    furniture: '#5e4c3c', furnitureEdge: '#7a6553', roof: '#3d2620', roofOpacity: 1, ambient: 0.28, sun: 0.2, bloom: 0.5, bloomRadius: 0.35, bloomThreshold: 0.6,
    solid: true, text: '#ffe2c2', glow: 1.3, roomTint: 0.8, warm: true, wallCap: '#1c1a1a',
  },
  winter_evening: {
    name: 'Winterabend', bg: ['#0f1a2e', '#2b3a55'], fog: '#1c2940', ground: '#dfe8f2', lawn: '#e8eef5', paving: '#c7d2de', water: '#6a8fb5',
    wall: '#4f5866', wallOpacity: 1, edge: '#9fb6d4', edgeOpacity: 0.4, floor: '#6b5a4a', floorMat: true, floorOpacity: 1,
    furniture: '#5a4e45', furnitureEdge: '#8fa3bd', roof: '#f2f6fb', roofOpacity: 1, ambient: 0.35, sun: 0.15, bloom: 0.5, bloomRadius: 0.35, bloomThreshold: 0.6,
    solid: true, text: '#e9f2ff', glow: 1.35, roomTint: 0.8, warm: true,
  },
  architect: {
    name: 'Architekturmodell', bg: ['#e8e6e1', '#f3f2ef'], fog: '#f2f1ee', ground: '#e4e2dd', lawn: '#dcdcd4', paving: '#e9e7e2', water: '#cfdfe8',
    wall: '#ffffff', wallOpacity: 1, edge: '#b5b5b5', edgeOpacity: 0.55, floor: '#f4f2ee', floorMat: false, floorOpacity: 1,
    furniture: '#eeeeee', furnitureEdge: '#b0b0b0', roof: '#ffffff', roofOpacity: 1, ambient: 0.9, sun: 1.1, bloom: 0, bloomRadius: 0.3, bloomThreshold: 0.9,
    solid: true, text: '#333333', glow: 0.7, roomTint: 0.2, shadows: true,
  },
  pastel: {
    name: 'Pastell', bg: ['#fde8f1', '#e6f0ff'], fog: '#f5ecf8', ground: '#e9e3f2', lawn: '#c9ecd2', paving: '#efe6f2', water: '#b9e0f5',
    wall: '#fff7fb', wallOpacity: 1, edge: '#c79ad6', edgeOpacity: 0.5, floor: '#f6e8f0', floorMat: false, floorOpacity: 1,
    furniture: '#e8d9f2', furnitureEdge: '#b98fd0', roof: '#f3b5c9', roofOpacity: 1, ambient: 0.85, sun: 1.2, bloom: 0, bloomRadius: 0.4, bloomThreshold: 0.8,
    solid: true, text: '#5a3d6b', glow: 0.9, roomTint: 0.3, shadows: true,
  },
  warm: {
    name: 'Warm / Holz & Papier', bg: ['#efe3cf', '#f8f0e2'], fog: '#f2e8d8', ground: '#d9c9ad', lawn: '#b5c48a', paving: '#d8c8aa', water: '#7fb2c8',
    wall: '#f7efe1', wallOpacity: 1, edge: '#a5835c', edgeOpacity: 0.45, floor: '#c79a68', floorMat: true, floorOpacity: 1,
    furniture: '#b8875a', furnitureEdge: '#8c6642', roof: '#9c5b38', roofOpacity: 1, ambient: 0.75, sun: 1.4, bloom: 0, bloomRadius: 0.4, bloomThreshold: 0.8,
    solid: true, text: '#4a3420', glow: 1.0, roomTint: 0.35, shadows: true, warm: true,
  },
};

export function floorColor(style, mat) {
  if (style.floorMat && mat && MATS[mat]) {
    // darken material colours for evening styles
    if (style.ambient < 0.4) return shade(MATS[mat], -0.45);
    return MATS[mat];
  }
  return style.floor;
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (c) => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt);
  r = f(r); g = f(g); b = f(b);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

export function resolveStyle(settings, sunState, helperState) {
  const all = { ...STYLES, ...(settings.customStyles || {}) };
  let key = settings.style;
  const byTime = settings.autoStyle && settings.styleSwitch === 'time';
  if (byTime) {
    const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
    const hm = (s, d) => { const [h, mi] = String(s || d).split(':').map(Number); return h * 60 + (mi || 0); };
    const n0 = hm(settings.nightFrom, '23:00'), d0 = hm(settings.dayFrom, '06:30'), e0 = hm(settings.eveningFrom, '18:00');
    key = (m >= n0 || m < d0) ? settings.nightStyle : m >= e0 ? settings.eveningStyle : settings.dayStyle;
  } else if (settings.autoStyle && sunState) {
    const el = sunState.attributes && sunState.attributes.elevation;
    if (sunState.state === 'above_horizon' && (el == null || el > 6)) key = settings.dayStyle;
    else if (sunState.state === 'above_horizon' || (el != null && el > -8)) key = settings.eveningStyle;
    else key = settings.nightStyle;
  }
  if (helperState && helperState.state) {
    const v = String(helperState.state).toLowerCase();
    const hit = Object.entries(all).find(([k, st]) => k.toLowerCase() === v || String(st.name || '').toLowerCase() === v);
    if (hit) key = hit[0];
  }
  const s = all[key] || STYLES.neon;
  const out = { ...STYLES.neon, ...s, key };
  if (settings.accent && !s.solid) out.edge = settings.accent;
  return out;
}

export function allStyles(settings) { return { ...STYLES, ...((settings && settings.customStyles) || {}) }; }

export function styleByKey(settings, key) {
  const all = allStyles(settings);
  const s = all[key];
  if (!s) return null;
  const out = { ...STYLES.neon, ...s, key };
  if (settings.accent && !s.solid) out.edge = settings.accent;
  return out;
}

// ---------------------------------------------------------------- menus (1.14): Liquid Glass or frosted glass, dark/light/own colour
// settings: menuGlass 'liquid' (default) | 'frosted' · menuTheme 'dark' (default) | 'light' | 'auto' (follows the design)
// menuColor '#rrggbb' (own colour, light or dark text follows it) · menuTint '#rrggbb' (selected items)
// menuClear 0–90 (% see-through; default 55 for Liquid Glass, 25 for frosted)
const rgbOf = (hex) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const lum = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
export function menuLook(settings = {}, style = {}) {
  const liquid = settings.menuGlass !== 'frosted';
  const own = rgbOf(settings.menuColor);
  const theme = settings.menuTheme || 'dark';
  const bg = rgbOf(style && style.bg && style.bg[1]);
  const light = own ? lum(own) > 0.55 : theme === 'light' || (theme === 'auto' && !!style.solid && !!bg && lum(bg) > 0.5);
  const clear = Math.max(0, Math.min(90, settings.menuClear != null && settings.menuClear !== '' ? +settings.menuClear : liquid ? 55 : 25));
  const alpha = Math.round((1 - clear / 100) * 100) / 100;
  const rgb = own || (light ? [246, 246, 248] : [30, 30, 34]);
  const vars = { '--ap-rgb': rgb.join(', '), '--ap-alpha': String(alpha) };
  if (rgbOf(settings.menuTint)) vars['--ap-tint'] = settings.menuTint;
  return { light, liquid, alpha, clear, vars, cls: (light ? ' fx-ui-light' : ' fx-ui-dark') + (liquid ? ' fx-liquid' : '') };
}
