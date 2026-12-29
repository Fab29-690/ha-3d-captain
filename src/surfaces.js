// Bodenbeläge und Terrassenbeläge (1.20): planks, parquet, tiles, natural stone … painted once as seamless tiles.
// The picture is near-white (light and shade, joints darker), the floor's colour tints it – so every floor and every
// paving can have any colour. Also used as bump map: joints and grain show in the light.
// Catalog (names, default colours, sizes): FLOORS / PAVINGS in styles.js.
import * as THREE from 'three';

const S = 512; // canvas size in pixels for one tile of `size` metres
const rnd = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const hash = (str) => String(str).split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const grey = (v, a = 1) => `rgba(${Math.round(255 * v)},${Math.round(252 * v)},${Math.round(246 * v)},${a})`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// draws fn at the 9 positions around the tile, so shapes crossing an edge come back on the other side (seamless)
function wrap(W, H, fn) { for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) fn(dx, dy); }
function quad(x, pts, fill, stroke, lw) {
  x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]); x.closePath();
  if (fill) { x.fillStyle = fill; x.fill(); }
  if (stroke) { x.strokeStyle = stroke; x.lineWidth = lw || 1; x.stroke(); }
}
function speckle(x, W, H, r, n, size, a) { for (let i = 0; i < n; i++) { const v = 0.55 + r() * 0.6; x.fillStyle = grey(v, a * (0.4 + r() * 0.6)); const s = 0.5 + r() * size; x.fillRect(r() * W, r() * H, s, s); } }
// wood grain inside a rectangle (along its long side), a knot now and then
function grain(x, rx, ry, w, h, r, along = 'x', strength = 1) {
  x.save(); x.beginPath(); x.rect(rx, ry, w, h); x.clip();
  const L = along === 'x' ? w : h, D = along === 'x' ? h : w, n = Math.max(3, Math.round(D / 2.2));
  for (let i = 0; i < n; i++) {
    const off = (i + r() * 0.8) * (D / n), amp = 0.6 + r() * 2.2, freq = 0.004 + r() * 0.01, ph = r() * 6;
    x.strokeStyle = r() < 0.5 ? `rgba(70,50,30,${(0.05 + r() * 0.08) * strength})` : `rgba(255,250,240,${(0.04 + r() * 0.06) * strength})`; x.lineWidth = 0.6 + r() * 1.1;
    x.beginPath();
    for (let t = 0; t <= L; t += 6) { const d = off + Math.sin(t * freq * 6.28 + ph) * amp; if (along === 'x') (t ? x.lineTo(rx + t, ry + d) : x.moveTo(rx + t, ry + d)); else (t ? x.lineTo(rx + d, ry + t) : x.moveTo(rx + d, ry + t)); }
    x.stroke();
  }
  if (r() < 0.18 * strength) { const kx = rx + r() * w, ky = ry + r() * h, kr = 2 + r() * 4; const g = x.createRadialGradient(kx, ky, 0, kx, ky, kr * 2); g.addColorStop(0, 'rgba(60,40,25,0.45)'); g.addColorStop(1, 'rgba(60,40,25,0)'); x.fillStyle = g; x.beginPath(); x.ellipse(kx, ky, kr * (along === 'x' ? 2 : 1), kr * (along === 'x' ? 1 : 2), 0, 0, 7); x.fill(); }
  x.restore();
}
const joint = (a = 0.55) => `rgba(40,32,24,${a})`;

// boards of `bw` metres in rows; random lengths between minL and maxL (metres), staggered
function boards(x, W, H, ppm, r, bw, minL, maxL, gap, grainStrength, varTone) {
  const rows = Math.round(H / (bw * ppm)), rh = H / rows;
  for (let j = 0; j < rows; j++) {
    let pos = r() * maxL * ppm; const start = pos;
    while (pos < start + W) {
      const L = Math.min((minL + r() * (maxL - minL)) * ppm, start + W - pos), v = 1 - varTone / 2 + r() * varTone;
      wrap(W, 0, (dx) => {
        const bx = pos + dx, by = j * rh;
        x.fillStyle = grey(v); x.fillRect(bx, by, L, rh);
        grain(x, bx, by, L, rh, rnd(hash(j + ':' + Math.round(pos))), 'x', grainStrength);
        x.fillStyle = joint(); x.fillRect(bx, by + rh - gap, L, gap); x.fillRect(bx + L - gap, by, gap, rh);
      });
      pos += L;
    }
  }
}

// one painter per structure: (ctx, width, height, pixels per metre, random) → paints the tile
const PAINT = {
  planks: (x, W, H, ppm, r) => boards(x, W, H, ppm, r, 0.2, 0.9, 2.4, 2, 1, 0.22),
  laminate: (x, W, H, ppm, r) => boards(x, W, H, ppm, r, 0.19, 1.2, 1.2, 1.5, 0.6, 0.12),
  deck: (x, W, H, ppm, r) => {
    x.fillStyle = 'rgba(30,24,18,1)'; x.fillRect(0, 0, W, H); // the dark gaps between deck boards
    const bw = 0.145 * ppm, gap = 0.008 * ppm, rows = Math.round(H / bw), rh = H / rows;
    for (let j = 0; j < rows; j++) {
      const v = 0.8 + r() * 0.22, cut = r() * W;
      for (const [a, b] of [[0, cut], [cut, W]]) {
        x.fillStyle = grey(v + (r() - 0.5) * 0.05); x.fillRect(a + 1, j * rh + gap / 2, b - a - 2, rh - gap);
        grain(x, a, j * rh, b - a, rh, r, 'x', 1.2);
        for (let k = 0; k < 2; k++) { x.fillStyle = 'rgba(40,30,20,0.6)'; x.beginPath(); x.arc(a + 8 + k * 6, j * rh + rh * (0.3 + k * 0.4), 1.6, 0, 7); x.fill(); } // screws
      }
    }
  },
  staves: (x, W, H, ppm, r) => {
    const sw = 0.07 * ppm, sl = 0.5 * ppm, rows = Math.round(H / sw), rh = H / rows;
    for (let j = 0; j < rows; j++) { const off = Math.floor(r() * 4) * sl / 4; for (let i = -1; i <= W / sl; i++) { const bx = i * sl + off, v = 0.78 + r() * 0.24; wrap(W, 0, (dx) => { x.fillStyle = grey(v); x.fillRect(bx + dx, j * rh, sl, rh); grain(x, bx + dx, j * rh, sl, rh, rnd(hash('s' + j + ':' + i)), 'x', 0.8); x.fillStyle = joint(0.45); x.fillRect(bx + dx, j * rh + rh - 1.2, sl, 1.2); x.fillRect(bx + dx + sl - 1.2, j * rh, 1.2, rh); }); } }
  },
  // Fischgrät as columns of slanted staves (chevron): alternating direction column by column
  chevron: (x, W, H, ppm, r) => {
    const cols = 8, c = W / cols, rows = 14, s = H / rows;
    for (let k = 0; k < cols; k++) { const dir = k % 2 ? -1 : 1, x0 = k * c; for (let j = -2; j <= rows + 1; j++) { const y = j * s, v = 0.78 + r() * 0.24; const pts = [[x0, y], [x0 + c, y + dir * c * 0.5], [x0 + c, y + dir * c * 0.5 + s], [x0, y + s]]; wrap(0, H, (dx, dy) => { const p = pts.map(([a, b]) => [a, b + dy]); quad(x, p, grey(v), joint(0.5), 1.2); x.save(); x.beginPath(); x.moveTo(p[0][0], p[0][1]); p.slice(1).forEach((q) => x.lineTo(q[0], q[1])); x.closePath(); x.clip(); grain(x, x0, y + dy - c, c, s + 2 * c, rnd(hash('c' + k + ':' + j)), 'x', 0.5); x.restore(); }); } }
  },
  basket: (x, W, H, ppm, r) => {
    const cell = 0.2 * ppm, n = Math.round(W / cell), st = 4;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const horiz = (i + j) % 2 === 0; for (let k = 0; k < st; k++) { const v = 0.78 + r() * 0.24, w = cell / st; const [rx, ry, rw, rh] = horiz ? [i * cell, j * cell + k * w, cell, w] : [i * cell + k * w, j * cell, w, cell]; x.fillStyle = grey(v); x.fillRect(rx, ry, rw, rh); grain(x, rx, ry, rw, rh, r, horiz ? 'x' : 'y', 0.6); x.strokeStyle = joint(0.45); x.lineWidth = 1.2; x.strokeRect(rx, ry, rw, rh); } }
  },
  tiles2: (x, W, H, ppm, r) => tiles(x, W, H, r, 2, 2, 0, 0.004 * ppm),
  slabs: (x, W, H, ppm, r) => tiles(x, W, H, r, 2, 2, 0, 0.007 * ppm, true),
  tilesxl: (x, W, H, ppm, r) => tiles(x, W, H, r, 2, 4, 0.5, 0.003 * ppm, false, true),
  slabsbond: (x, W, H, ppm, r) => tiles(x, W, H, r, 2, 3, 0.5, 0.008 * ppm, true),
  cobble: (x, W, H, ppm, r) => {
    x.fillStyle = grey(0.62); x.fillRect(0, 0, W, H); // sand in the joints
    const pw = 0.2 * ppm, ph = 0.1 * ppm, g = 0.006 * ppm, rows = Math.round(H / ph), cols = Math.round(W / pw);
    for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) { const bx = i * pw + (j % 2) * pw / 2, by = j * ph, v = 0.78 + r() * 0.26; wrap(W, 0, (dx) => { x.fillStyle = grey(v); roundRect(x, bx + dx + g / 2, by + g / 2, pw - g, ph - g, 3); x.fill(); x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 1; x.stroke(); }); }
    speckle(x, W, H, r, 2500, 1.5, 0.35);
  },
  polygonal: (x, W, H, ppm, r) => {
    x.fillStyle = grey(0.55); x.fillRect(0, 0, W, H);
    const n = 5, cw = W / n, ch = H / n, P = [];
    for (let i = 0; i < n; i++) { P[i] = []; for (let j = 0; j < n; j++) P[i][j] = [i * cw + (r() - 0.5) * cw * 0.6, j * ch + (r() - 0.5) * ch * 0.6]; }
    const at = (i, j) => { const ii = ((i % n) + n) % n, jj = ((j % n) + n) % n; return [P[ii][jj][0] + Math.floor(i / n) * W, P[ii][jj][1] + Math.floor(j / n) * H]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 0.76 + r() * 0.28, pts = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; wrap(W, H, (dx, dy) => quad(x, pts.map(([a, b]) => [a + dx, b + dy]), grey(v), 'rgba(60,52,44,0.85)', 0.012 * ppm)); }
    speckle(x, W, H, r, 3000, 1.6, 0.35);
  },
  gravel: (x, W, H, ppm, r) => { x.fillStyle = grey(0.7); x.fillRect(0, 0, W, H); for (let i = 0; i < 4200; i++) { const v = 0.55 + r() * 0.55, px = r() * W, py = r() * H, s = 2 + r() * 4.5, a = r() * 3; wrap(W, H, (dx, dy) => { if (px + dx < -10 || px + dx > W + 10 || py + dy < -10 || py + dy > H + 10) return; x.fillStyle = grey(v); x.beginPath(); x.ellipse(px + dx, py + dy, s, s * 0.7, a, 0, 7); x.fill(); x.strokeStyle = 'rgba(30,26,20,0.25)'; x.lineWidth = 0.7; x.stroke(); }); } },
  flags: (x, W, H, ppm, r) => {
    x.fillStyle = joint(0.7); x.fillRect(0, 0, W, H);
    const g = 0.006 * ppm; let y = 0; const hs = []; while (y < H - 1) { const h = Math.min(H - y, (0.3 + r() * 0.35) * ppm); hs.push([y, h]); y += h; }
    if (hs.length > 1 && hs[hs.length - 1][1] < 0.2 * ppm) { const [ly, lh] = hs.pop(); hs[hs.length - 1][1] += lh; }
    for (const [yy, h] of hs) { let xx = r() * W * 0.3; const st = xx; while (xx < st + W - 1) { const w = Math.min(st + W - xx, (0.35 + r() * 0.5) * ppm), v = 0.72 + r() * 0.3; wrap(W, 0, (dx) => { x.fillStyle = grey(v); x.fillRect(xx + dx + g / 2, yy + g / 2, w - g, h - g); }); xx += w; } }
    speckle(x, W, H, r, 5000, 1.8, 0.4);
  },
  terrazzo: (x, W, H, ppm, r) => { x.fillStyle = grey(0.95); x.fillRect(0, 0, W, H); for (let i = 0; i < 1600; i++) { const v = 0.35 + r() * 0.6, px = r() * W, py = r() * H, s = 1.5 + r() * 6; const pts = Array.from({ length: 5 }, (_, k) => [px + Math.cos(k * 1.26 + r()) * s, py + Math.sin(k * 1.26 + r()) * s]); wrap(W, H, (dx, dy) => quad(x, pts.map(([a, b]) => [a + dx, b + dy]), grey(v, 0.9))); } },
  concrete: (x, W, H, ppm, r) => { x.fillStyle = grey(0.88); x.fillRect(0, 0, W, H); for (let i = 0; i < 60; i++) { const px = r() * W, py = r() * H, rad = 30 + r() * 90, l = r() < 0.5; wrap(W, H, (dx, dy) => { const g = x.createRadialGradient(px + dx, py + dy, 0, px + dx, py + dy, rad); g.addColorStop(0, l ? 'rgba(255,255,255,0.12)' : 'rgba(70,70,70,0.1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(px + dx - rad, py + dy - rad, rad * 2, rad * 2); }); } speckle(x, W, H, r, 6000, 1.4, 0.3); },
  carpet: (x, W, H, ppm, r) => { x.fillStyle = grey(0.85); x.fillRect(0, 0, W, H); for (let i = 0; i < 16000; i++) { const v = 0.6 + r() * 0.5, px = r() * W, py = r() * H, a = r() * 6.28, l = 1.5 + r() * 2.5; x.strokeStyle = grey(v, 0.5); x.lineWidth = 0.8; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); x.stroke(); } },
  hex: (x, W, H, ppm, r) => {
    x.fillStyle = joint(0.5); x.fillRect(0, 0, W, H);
    const R = W / (2 * Math.sqrt(3)), hw = Math.sqrt(3) * R, g = 0.004 * ppm;
    for (let row = -1; row <= 2; row++) for (let col = -1; col <= 2; col++) { const cx = col * hw + (row % 2 ? hw / 2 : 0), cy = row * 1.5 * R, v = 0.86 + r() * 0.14; const pts = Array.from({ length: 6 }, (_, k) => { const a = Math.PI / 6 + (k * Math.PI) / 3; return [cx + Math.cos(a) * (R - g), cy + Math.sin(a) * (R - g)]; }); quad(x, pts, grey(v)); }
    speckle(x, W, H, r, 1200, 1.2, 0.2);
  },
};
function roundRect(x, a, b, w, h, rad) { x.beginPath(); x.moveTo(a + rad, b); x.arcTo(a + w, b, a + w, b + h, rad); x.arcTo(a + w, b + h, a, b + h, rad); x.arcTo(a, b + h, a, b, rad); x.arcTo(a, b, a + w, b, rad); x.closePath(); }
// cols × rows tiles or slabs with grout; `shift` moves every second row by that part of a tile (running bond)
function tiles(x, W, H, r, cols, rows, shift, grout, rough, veins) {
  x.fillStyle = rough ? 'rgba(62,57,50,1)' : 'rgba(118,114,108,1)'; x.fillRect(0, 0, W, H);
  grout = Math.max(rough ? 4 : 4.5, grout); // joints that still show from a few metres away
  const tw = W / cols, th = H / rows;
  for (let j = 0; j < rows; j++) for (let i = -1; i <= cols; i++) {
    const bx = i * tw + (j % 2 ? shift * tw : 0), by = j * th, v = 0.9 + r() * 0.1;
    wrap(W, 0, (dx) => {
      const ax = bx + dx + grout / 2, ay = by + grout / 2, aw = tw - grout, ah = th - grout;
      if (ax > W || ax + aw < 0) return;
      x.fillStyle = grey(v); x.fillRect(ax, ay, aw, ah);
      x.save(); x.beginPath(); x.rect(ax, ay, aw, ah); x.clip();
      const rr = rnd(hash(i + ':' + j));
      if (rough) speckle(x, W, H, rr, 900, 1.6, 0.35);
      else { for (let k = 0; k < 6; k++) { const px = ax + rr() * aw, py = ay + rr() * ah, rad = 20 + rr() * 60, g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(${rr() < 0.5 ? '255,255,255' : '120,116,110'},0.06)`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(ax, ay, aw, ah); } }
      if (veins) for (let k = 0; k < 3; k++) { x.strokeStyle = 'rgba(110,104,96,0.18)'; x.lineWidth = 0.6 + rr(); x.beginPath(); let px = ax + rr() * aw, py = ay; x.moveTo(px, py); while (py < ay + ah) { px += (rr() - 0.5) * 18; py += 8 + rr() * 10; x.lineTo(px, py); } x.stroke(); }
      x.restore();
      x.strokeStyle = 'rgba(255,255,255,0.25)'; x.lineWidth = 1; x.beginPath(); x.moveTo(ax, ay + ah); x.lineTo(ax, ay); x.lineTo(ax + aw, ay); x.stroke(); // a faint bevel
    });
  }
}

// ---------------------------------------------------------------- pictures and textures
const CANVAS = new Map(), TEX = new Map();
export function surfaceCanvas(entry) {
  if (!entry || !PAINT[entry.paint] || typeof document === 'undefined') return null;
  const key = entry.paint + ':' + entry.size;
  if (CANVAS.has(key)) return CANVAS.get(key);
  const c = document.createElement('canvas');
  c.width = S; c.height = entry.paint === 'hex' ? Math.round(S * (1.5 * 2) / (2 * Math.sqrt(3))) : S;
  const x = c.getContext('2d'); if (!x) return null;
  PAINT[entry.paint](x, c.width, c.height, S / entry.size, rnd(hash(key)));
  CANVAS.set(key, c); return c;
}
// a texture for a floor or paving: UVs of the floors are in metres, so repeat = 1 / tile size; rot = laying direction (°)
export function surfaceTexture(entry, rot = 0) {
  const c = surfaceCanvas(entry); if (!c) return null;
  const key = entry.paint + ':' + entry.size + ':' + (rot || 0);
  if (TEX.has(key)) return TEX.get(key);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.repeat.set(1 / entry.size, 1 / (entry.size * c.height / c.width));
  t.rotation = ((rot || 0) * Math.PI) / 180;
  TEX.set(key, t); return t;
}
// a small picture for the editor (the structure in its colour)
export function surfaceSwatch(entry) { const c = surfaceCanvas(entry); try { return c ? c.toDataURL('image/jpeg', 0.8) : ''; } catch (e) { return ''; } }
