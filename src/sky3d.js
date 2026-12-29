// The real sky behind the house, painted like a backdrop (as NeonPlan 3.5.0 does): the horizon always lies in the
// picture – higher when the camera looks down –, and sun, sunset glow, stars, the moon and the clouds appear where
// they really are, seen from the direction the camera looks. Natural styles get the whole sky ("full"); the drawn and
// neon styles keep their own background and get the sky laid over it ("overlay").
// Free for everyone, settings.realSky (on by default); on the tablet level a still picture.
import * as THREE from 'three';
import { sunPosition, moonPosition, moonPhase, siderealAngle, starAmount } from './astro.js';
import { weatherEntity } from './logic.js';
export { sunPosition, moonPosition, moonPhase, starAmount };

const RAD = Math.PI / 180;
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgba = (c, a = 1) => 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + a + ')';
const hex = (h) => { const c = new THREE.Color(h); return [c.r * 255, c.g * 255, c.b * 255]; };
// daylight 0 (night) … 1 (day) and the golden hour around sunrise / sunset
export const daylight = (el) => (el == null ? 1 : clamp01((el + 8) / 18));
export const golden = (el) => (el == null ? 0 : clamp01(1 - Math.abs(el - 1) / 9));

// zenith and horizon colour from the sun and the clouds
export function skyColors(el, cloud = 0) {
  const d = daylight(el), g = golden(el);
  let zen = mix([6, 10, 24], [52, 112, 204], d), hor = mix([18, 26, 52], [172, 206, 240], d);
  zen = mix(zen, [74, 62, 124], g * 0.35); hor = mix(hor, [248, 150, 92], g * 0.7);
  const grey = mix([30, 34, 44], [170, 178, 190], d);
  return { zenith: mix(zen, grey, cloud * 0.75), horizon: mix(hor, grey, cloud * 0.6) };
}

// seeded random: stars and clouds keep their places
function rnd(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const STARS = (() => { const r = rnd(1977), out = []; for (let i = 0; i < 340; i++) out.push({ az: r() * 360, el: r() < 0.3 ? -r() * 32 : Math.asin(0.04 + 0.96 * r()) / RAD, size: r() < 0.08 ? 2 : 0.6 + r() * 0.9, tw: r() * Math.PI * 2 }); return out; })();
const CLOUDS = (() => { const r = rnd(4711); return Array.from({ length: 28 }, () => ({ az: r() * 360, el: 5 + r() * 28, w: 14 + r() * 24, h: 3 + r() * 4 })); })();

// ---------------------------------------------------------------- clouds that look like clouds (1.19)
// A cumulus: many overlapping puffs, the biggest in the middle, a flat soft base; lit from above (lit colour) and
// shadowed underneath (shade colour). Painted once per cloud, size and colour, then drawn as a picture.
const PUFFS = new Map();
function puffsOf(seed) {
  if (PUFFS.has(seed)) return PUFFS.get(seed);
  const r = rnd(seed * 7919 + 13), n = 9 + Math.floor(r() * 6), out = [];
  for (let j = 0; j < n; j++) {
    const u = j / (n - 1), bell = Math.sin(Math.PI * (0.1 + 0.8 * u)), rad = 0.09 + 0.15 * bell * (0.7 + r() * 0.5);
    out.push({ x: 0.1 + 0.8 * u + (r() - 0.5) * 0.06, y: 0.74 - rad * 0.75 - bell * 0.1 * r(), r: rad });
  }
  // a second, smaller row of towers on top in the middle
  for (let j = 0, m = 2 + Math.floor(r() * 4); j < m; j++) { const x = 0.3 + r() * 0.4, rad = 0.07 + r() * 0.1; out.push({ x, y: 0.42 - rad * 0.5 - r() * 0.08, r: rad }); }
  PUFFS.set(seed, out); return out;
}
const CLOUD_PICS = new Map();
export function cloudPicture(seed, w, lit, shade) {
  w = Math.max(16, Math.round(w / 8) * 8); const h = Math.round(w * 0.55);
  const key = seed + ':' + w + ':' + lit.map(Math.round).join(',') + ':' + shade.map(Math.round).join(',');
  if (CLOUD_PICS.has(key)) return CLOUD_PICS.get(key);
  if (CLOUD_PICS.size > 120) CLOUD_PICS.clear();
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); if (!x) return null;
  for (const p of puffsOf(seed)) {
    const px = p.x * w, py = p.y * h, pr = p.r * w;
    const g = x.createRadialGradient(px, py - pr * 0.15, 0, px, py, pr);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.62, 'rgba(255,255,255,0.92)'); g.addColorStop(0.85, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, pr, 0, Math.PI * 2); x.fill();
  }
  // light from above, shadow underneath – only where the puffs are
  x.globalCompositeOperation = 'source-atop';
  const v = x.createLinearGradient(0, h * 0.1, 0, h * 0.8); v.addColorStop(0, rgba(lit)); v.addColorStop(0.55, rgba(mix(lit, shade, 0.45))); v.addColorStop(1, rgba(shade));
  x.fillStyle = v; x.fillRect(0, 0, w, h);
  // a flat, soft base
  x.globalCompositeOperation = 'destination-out';
  const b = x.createLinearGradient(0, h * 0.7, 0, h * 0.86); b.addColorStop(0, 'rgba(0,0,0,0)'); b.addColorStop(1, 'rgba(0,0,0,1)');
  x.fillStyle = b; x.fillRect(0, h * 0.7, w, h * 0.3);
  x.globalCompositeOperation = 'source-over';
  CLOUD_PICS.set(key, c); return c;
}

// what the weather entity says: cloud cover 0…1 and wind 0…1
export function skyWeather(client, settings) {
  const id = client && weatherEntity(client, settings), s = id && client.states[id];
  if (!s) return { cloud: 0.2, wind: 0.2, kind: null };
  const a = s.attributes || {};
  const byState = { sunny: 0.05, 'clear-night': 0.05, partlycloudy: 0.4, cloudy: 0.8, fog: 0.9, rainy: 0.85, pouring: 0.95, 'lightning-rainy': 0.9, lightning: 0.85, snowy: 0.85, 'snowy-rainy': 0.9, hail: 0.9, windy: 0.3, 'windy-variant': 0.6, exceptional: 0.7 };
  const cov = a.cloud_coverage != null && isFinite(+a.cloud_coverage) ? clamp01(+a.cloud_coverage / 100) : byState[s.state] ?? 0.3;
  const ws = parseFloat(a.wind_speed);
  return { cloud: cov, wind: isFinite(ws) ? clamp01(ws / 50) : s.state === 'windy' ? 0.6 : 0.2, kind: s.state };
}

export class Sky {
  constructor(sc) {
    this.sc = sc;
    this.canvas = document.createElement('canvas'); this.canvas.width = 2; this.canvas.height = 2;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace;
    this.t0 = performance.now(); this.v = new THREE.Vector3(); this.key = ''; this.input = null; this.info = {};
  }
  dispose() { this.texture.dispose(); }

  // the inputs that change slowly: sun, moon, weather, style (called on every state change)
  update(now = Date.now()) {
    const sc = this.sc, s = sc.style || {}, st = (sc.client && sc.client.states) || {}, cfg = (sc.client && sc.client.config) || {};
    const lat = cfg.latitude ?? 52.52, lng = cfg.longitude ?? 13.4;
    const sunS = st['sun.sun'];
    let sun = sunPosition(now, lat, lng);
    if (sunS && sunS.attributes && sunS.attributes.elevation != null) sun = { az: +sunS.attributes.azimuth, el: +sunS.attributes.elevation };
    const w = sc.settings && sc.settings.weatherPreview ? skyWeather({ states: { 'weather.x': { state: sc.settings.weatherPreview, attributes: {} } } }, null) : skyWeather(sc.client, sc.settings);
    const moon = moonPosition(now, lat, lng), ph = moonPhase(now);
    this.input = { sun, moon, phase: ph, cloud: w.cloud, wind: w.wind, full: !!s.solid, bg: s.bg || ['#05021a', '#0b0730'], north: (sc.north || 0) / RAD, sidereal: siderealAngle(now, lng) / RAD };
    const stars = (1 - clamp01((daylight(sun.el) - 0.1) / 0.35)) * (1 - w.cloud * 0.6);
    this.info = { sunEl: Math.round(sun.el), moonEl: Math.round(moon.el), phase: +ph.phase.toFixed(2), stars: +clamp01(stars).toFixed(2), cloud: +w.cloud.toFixed(2) };
    if (sc.container && sc.container.dataset) sc.container.dataset.sky = 'sun ' + this.info.sunEl + '° · moon ' + this.info.moonEl + '° ' + this.info.phase + ' · stars ' + this.info.stars + ' · clouds ' + this.info.cloud;
    this.key = '';
  }
  // twinkling stars and drifting clouds want a new picture now and then (not on the tablet level)
  get animating() { const i = this.input; return !!i && (i.cloud > 0.05 || daylight(i.sun.el) < 0.4); }

  // where the camera looks: compass direction and where the horizon lies on the picture
  _frame(H) {
    const d = this.sc.camera.getWorldDirection(this.v);
    const lookAz = Math.atan2(d.x, -d.z) / RAD + (this.input ? this.input.north : 0);
    const down = Math.asin(Math.min(1, Math.max(-1, -d.y))), s = clamp01(down / (Math.PI / 2));
    return { lookAz, horizonY: H * (this.input && this.input.full ? 0.6 + 0.3 * s : 0.42 + 0.2 * s) };
  }
  _onScreen(az, el, W, f, low = -5) {
    const da = ((az - f.lookAz) % 360 + 540) % 360 - 180, half = 55;
    if (Math.abs(da) > half + 12) return null;
    return [W / 2 + (da / half) * (W / 2), f.horizonY - (Math.max(low, el) / 75) * f.horizonY];
  }

  // paints the picture when the view or the time moved on; returns true when it changed
  draw(force = false) {
    const e = this.input; if (!e) return false;
    const el = this.sc.renderer && this.sc.renderer.domElement;
    const scale = this.sc.quality === 'low' ? 0.5 : 0.75;
    const W = Math.max(2, Math.round(((el && el.clientWidth) || 600) * scale)), H = Math.max(2, Math.round(((el && el.clientHeight) || 400) * scale));
    const f = this._frame(H);
    const t = (performance.now() - this.t0) / 1000;
    const key = [W, H, Math.round(f.lookAz * 2), Math.round(f.horizonY), this.still ? 0 : Math.floor(t * 4)].join(':');
    if (!force && key === this.key) return false;
    this.key = key;
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; this.texture.dispose(); this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace; if (this.sc.scene.background !== this.texture) this.sc.scene.background = this.texture; }
    const x = this.ctx, hy = f.horizonY, sunEl = e.sun.el, day = daylight(sunEl), gold = golden(sunEl), px = W / 900;
    x.clearRect(0, 0, W, H);
    if (e.full) {
      const c = skyColors(sunEl, e.cloud);
      let g = x.createLinearGradient(0, 0, 0, Math.max(1, hy)); g.addColorStop(0, rgba(c.zenith)); g.addColorStop(1, rgba(c.horizon));
      x.fillStyle = g; x.fillRect(0, 0, W, Math.max(0, hy));
      g = x.createLinearGradient(0, hy, 0, H); g.addColorStop(0, rgba(c.horizon)); g.addColorStop(1, rgba(mix(c.horizon, [20, 24, 30], 0.55 + 0.25 * (1 - day))));
      x.fillStyle = g; x.fillRect(0, Math.max(0, hy), W, H);
    } else {
      // the style's own background, with a breath of real sky over it
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, rgba(hex(e.bg[1]))); g.addColorStop(1, rgba(hex(e.bg[0])));
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      if (day > 0.05) {
        const k = day * (1 - e.cloud * 0.4), b = x.createLinearGradient(0, 0, 0, hy + H * 0.08);
        b.addColorStop(0, 'rgba(90,175,255,' + 0.34 * k + ')'); b.addColorStop(0.45, 'rgba(80,165,255,' + 0.12 * k + ')'); b.addColorStop(0.85, 'rgba(130,205,255,' + 0.3 * k + ')'); b.addColorStop(1, 'rgba(130,205,255,0)');
        x.fillStyle = b; x.fillRect(0, 0, W, hy + H * 0.08);
      }
    }
    // sunset glow
    if (gold > 0.02) {
      const p = this._onScreen(e.sun.az, Math.max(-2, sunEl), W, f);
      if (p) { const r = Math.max(W, H) * 0.55, a = gold * (e.full ? 0.55 : 0.35) * (1 - e.cloud * 0.7), g = x.createRadialGradient(p[0], p[1], 0, p[0], p[1], r); g.addColorStop(0, 'rgba(255,170,95,' + a + ')'); g.addColorStop(0.4, 'rgba(255,120,90,' + a * 0.45 + ')'); g.addColorStop(1, 'rgba(255,120,90,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    }
    // stars: turn with the earth, twinkle, fade with daylight and clouds
    const starA = clamp01((0.45 - day) / 0.35) * (1 - e.cloud * 0.6);
    let starsDrawn = 0;
    if (starA > 0.02) for (const s of STARS) {
      // natural styles: only above the horizon; the drawn styles have stars all over their dark background (like NeonPlan)
      if (e.full && s.el < 0) continue;
      const p = this._onScreen(s.az + e.sidereal, s.el, W, f, -40); if (!p || p[1] > (e.full ? hy : H)) continue;
      const tw = this.still ? 0.9 : 0.7 + 0.3 * Math.sin(t * 1.7 + s.tw);
      const a = Math.min(1, starA * tw * (0.6 + 0.4 * Math.min(1, Math.abs(s.el) / 20))), r = Math.max(0.6, (s.size + 0.6) * px * 1.4);
      x.fillStyle = 'rgba(230,238,255,' + a + ')'; x.beginPath(); x.arc(p[0], p[1], r / 2 + 0.3, 0, Math.PI * 2); x.fill();
      if (s.size > 1.5) { const g = x.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * 3); g.addColorStop(0, 'rgba(190,215,255,' + a * 0.45 + ')'); g.addColorStop(1, 'rgba(190,215,255,0)'); x.fillStyle = g; x.fillRect(p[0] - r * 3, p[1] - r * 3, r * 6, r * 6); }
      starsDrawn++;
    }
    // the moon at its real place and in its real phase
    let moonOn = false;
    if (e.moon.el > -2 && e.phase.fraction > 0.03 && e.cloud < 0.97 && day < 0.7) {
      const p = this._onScreen(e.moon.az, Math.max(4, e.moon.el), W, f);
      if (p) { this._moon(x, p[0], p[1], 13 * px * 1.3, e.phase.phase, (1 - day * 1.2) * (1 - e.cloud * 0.6)); moonOn = true; }
    }
    // the sun: a disc with its glow, as long as it is up and the clouds let it through
    let sunOn = false;
    if (sunEl > -1 && e.cloud < 0.9) {
      const p = this._onScreen(e.sun.az, Math.max(1, sunEl), W, f);
      if (p) {
        const b = Math.min(1, day * 1.4) * (1 - e.cloud * 0.8), r = Math.max(W, H) * 0.3, g = x.createRadialGradient(p[0], p[1], 0, p[0], p[1], r);
        g.addColorStop(0, 'rgba(255,236,180,' + 0.45 * b + ')'); g.addColorStop(0.12, 'rgba(255,214,140,' + 0.22 * b + ')'); g.addColorStop(1, 'rgba(255,200,120,0)');
        x.fillStyle = g; x.fillRect(p[0] - r, p[1] - r, r * 2, r * 2);
        x.fillStyle = 'rgba(255,248,225,' + 0.95 * b + ')'; x.beginPath(); x.arc(p[0], p[1], 11 * px * 1.3, 0, Math.PI * 2); x.fill();
        sunOn = b > 0.1;
      }
    }
    // clouds: as many as the weather says, drifting with the wind, white by day, rosy at sunset, grey at night
    let cloudsDrawn = 0;
    if (e.cloud > 0.04) {
      const n = Math.round(CLOUDS.length * Math.min(1, e.cloud * 1.15)), drift = this.still ? 0 : (t * (0.4 + e.wind * 2.5)) % 360;
      // 1.19: real cumulus pictures (cloudPicture) – lit from above, shadowed and flat underneath – instead of blurry blobs;
      // white by day, rosy at sunset, blue-grey at night, darker and greyer the more overcast it is
      const lit = mix(mix(mix([96, 108, 140], [255, 255, 255], day), [255, 196, 150], gold * 0.7), [200, 204, 212], e.cloud > 0.75 ? (e.cloud - 0.75) * 2.4 : 0);
      const shade = mix(mix(mix([52, 58, 82], [168, 178, 196], day), [190, 120, 120], gold * 0.5), [120, 126, 138], e.cloud > 0.75 ? (e.cloud - 0.75) * 2.4 : 0);
      const alpha = (e.full ? 0.92 : day < 0.3 ? 0.55 : 0.45) * Math.min(1, e.cloud * 1.6);
      x.save(); x.globalAlpha = alpha;
      for (let i = 0; i < n; i++) {
        const c = CLOUDS[i], p = this._onScreen(c.az + drift, c.el, W, f);
        if (!p || p[1] > hy + 4) continue;
        const q = this._onScreen(c.az + drift + c.w / 2, c.el, W, f), w = (q ? Math.max(24 * px, Math.abs(q[0] - p[0])) : 60 * px) * 2.2;
        const pic = cloudPicture(i, w, lit, shade); if (!pic) continue;
        // clouds near the horizon are further away: flatter and fainter
        const flat = 0.55 + 0.45 * clamp01(c.el / 25), hh = pic.height * (w / pic.width) * flat;
        x.globalAlpha = alpha * (0.55 + 0.45 * clamp01(c.el / 12));
        x.drawImage(pic, p[0] - w / 2, p[1] - hh * 0.75, w, hh);
        cloudsDrawn++;
      }
      x.restore();
    }
    this.texture.needsUpdate = true;
    this.seen = { sun: sunOn, moon: moonOn, stars: starsDrawn, clouds: cloudsDrawn };
    if (this.sc.container && this.sc.container.dataset) this.sc.container.dataset.skyView = 'sun:' + (sunOn ? 1 : 0) + ' moon:' + (moonOn ? 1 : 0) + ' stars:' + starsDrawn + ' clouds:' + cloudsDrawn;
    return true;
  }

  _moon(x, cx, cy, r, phase, alpha) {
    if (alpha <= 0.02) return;
    x.save();
    const g = x.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 4); g.addColorStop(0, 'rgba(200,215,255,' + 0.25 * alpha + ')'); g.addColorStop(1, 'rgba(200,215,255,0)');
    x.fillStyle = g; x.fillRect(cx - r * 4, cy - r * 4, r * 8, r * 8);
    x.globalAlpha = alpha;
    x.fillStyle = 'rgba(60,66,90,0.55)'; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
    // lit part: right half waxing, left half waning; the terminator is an ellipse
    const waxing = phase < 0.5, k = Math.cos(phase * 2 * Math.PI);
    x.fillStyle = '#f4efd8'; x.beginPath();
    x.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, !waxing);
    x.ellipse(cx, cy, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, (k > 0) === waxing);
    x.fill();
    x.fillStyle = 'rgba(160,150,120,0.25)';
    for (const [dx, dy, rr] of [[-0.25, -0.2, 0.16], [0.18, 0.12, 0.12], [-0.05, 0.3, 0.09]]) { x.beginPath(); x.arc(cx + dx * r, cy + dy * r, rr * r, 0, Math.PI * 2); x.fill(); }
    x.restore();
  }
}
