// 3D side of the extension modules: weather, energy flow, holograms, live screens, info tags,
// underfloor heating, motion pins. Driven by HouseScene (build / update / animate).
import * as THREE from 'three';
import { glowTexture } from './furniture3d.js';
import { cloudPicture } from './sky3d.js';
import { domainOf, isOn, isCharging, formatState, roomEntities, weatherEntity, pvPower } from './logic.js';
import { planBounds, polyLabelPoint, bounds, pointInPoly } from './model.js';
import { Fun } from './fun3d.js';
import { CamFigures, Notes } from './pro3d.js';
import { isCar } from './Furniture.js';
import { sort } from './household.js';
import { tr } from './i18n.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const APP_COLORS = { netflix: '#e50914', youtube: '#ff0000', 'disney': '#113ccf', prime: '#00a8e1', spotify: '#1db954', ard: '#0a3c78', zdf: '#fa7d19', plex: '#e5a00d', twitch: '#9146ff', 'apple tv': '#cccccc', magenta: '#e20074', joyn: '#ff2e5b', 'waipu': '#00e5ff' };

export const MODULES = {
  cockpit: { name: 'Kamera-Cockpit', icon: '🎥', desc: 'Durch Kameras schauen, Kamerawand, Bewegungsspur, Live-Regie – und was eine Kamera sieht (Person, Auto, Tier), steht als Figur auf dem Grundstück; mit Frigate genau dort, wo es ist' },
  weather: { name: 'Wetter draußen', icon: '🌦', desc: 'Regen, Schnee, Nebel, Wolken, Gewitter, Sonne und Mond ums Haus' },
  screens: { name: 'Live-Bildschirme', icon: '🖥', desc: 'Cover und App-Farben auf Fernsehern, Kamerabilder auf Bildschirmen' },
  energy: { name: 'Energie Pro', icon: '⚡', desc: 'Energie fließt durch leuchtende Kabel, Tageskurven als Hologramm, Autarkie' },
  sound: { name: 'Sound & Kino', icon: '🎵', desc: 'Lautsprecher pulsieren, Now-Playing-Karten, Sender und Playlists – Musik folgt dir von Raum zu Raum (Music Assistant)' },
  car: { name: 'Auto Pro', icon: '🚗', desc: 'Ladestand, Reichweite, Schloss und Klima am Auto' },
  timetravel: { name: 'Zeitreise', icon: '⏪', desc: 'Die letzten 24 Stunden oder 7 Tage abspielen, „Während du weg warst“' },
  household: { name: 'Haushalt Pro', icon: '🧺', desc: 'Mülltermine, Post im Briefkasten, durstige Pflanzen, Restlaufzeiten – Saugroboter: eine Stelle im 3D antippen, dort wird gesaugt' },
  heat: { name: 'Wärme Pro', icon: '♨️', desc: 'Wärmepumpe mit Zustand, COP und Vorlauf, Warmwasser, Fußbodenheizkreise' },
  presence: { name: 'Live-Anwesenheit', icon: '🧑‍🤝‍🧑', desc: 'Jede Person und jedes Haustier läuft in den Raum, den ihr Bluetooth-Tracker meldet (Bermuda, ESPresense, Raum-Sensoren)' },
  fun: { name: 'Spaß-Pakete', icon: '🎉', desc: 'Halloween mit Kürbissen und Fledermäusen, Weihnachten mit Lichterketten und Baum, Silvester-Feuerwerk' },
};

// --------------------------------------------------------------------------- tags
// a camera-facing label drawn on a canvas; redraws only when the text changes
export class Tag {
  constructor(parent, pos, mats, opts = {}) {
    this.canvas = document.createElement('canvas'); this.canvas.width = 512; this.canvas.height = 160;
    // shown as a crisp HTML card that follows an invisible anchor in the scene
    this.sprite = new THREE.Object3D(); this.sprite.position.copy(pos); this.sprite.visible = false; this.sprite.raycast = () => {};
    parent.add(this.sprite);
    this.el = document.createElement('div'); this.el.className = 'np-tag'; this.el.appendChild(this.canvas);
    this.label = null; this.key = '';
  }
  _attach() {
    if (this.label && this.el.isConnected) return;
    this.label = null;
    let r = this.sprite; while (r.parent) r = r.parent;
    const hs = r.userData && r.userData.hs; if (!hs) return;
    // hidden until the next frame places it – otherwise it flashes in the top left corner (NeonPlan 3.5.2: glass cards all over)
    this.el.style.display = 'none'; hs.labelLayer.appendChild(this.el); hs.dirty = true;
    this.label = { el: this.el, anchor: this.sprite, text: '', tag: true }; hs.labels.push(this.label);
  }
  set(lines, color = '#00e5ff', chart = null) {
    if (!lines || !lines.length) { this.sprite.visible = false; return; }
    lines = lines.map((l) => tr(l));
    const key = lines.join('|') + color + (chart ? chart.key : '');
    this.sprite.visible = true; this._attach();
    if (key === this.key) return;
    this.key = key;
    const h = chart ? 300 : 70 + lines.length * 44;
    this.canvas.height = h;
    const x = this.canvas.getContext('2d');
    x.clearRect(0, 0, 512, h);
    x.fillStyle = 'rgba(6,4,22,0.82)'; x.strokeStyle = color; x.lineWidth = 4;
    roundRect(x, 4, 4, 504, h - 8, 22); x.fill(); x.stroke();
    x.shadowColor = color; x.shadowBlur = 12; x.fillStyle = '#ffffff'; x.font = '600 36px system-ui, sans-serif';
    lines.forEach((l, i) => { x.fillStyle = i === 0 ? '#ffffff' : '#cfe8ff'; x.font = (i === 0 ? '600 ' : '400 ') + (i === 0 ? 36 : 30) + 'px system-ui, sans-serif'; x.fillText(String(l).slice(0, 30), 24, 52 + i * 42); });
    x.shadowBlur = 0;
    if (chart) drawChart(x, chart, 24, 52 + lines.length * 42 - 10, 464, h - (52 + lines.length * 42) - 10, color);
    this.el.classList.toggle('chart', !!chart);
  }
  // buttons under the card, e.g. ⏮ ⏸ ⏭ on a speaker or 🔒 ❄ on the car; key = when to redraw
  buttons(list, key) {
    if (key === this.btnKey) return; this.btnKey = key;
    if (this.btns) this.btns.remove(); this.btns = null;
    this.el.classList.toggle('btns', !!(list && list.length));
    if (!list || !list.length) return;
    const row = document.createElement('div'); row.className = 'np-tagbtns';
    for (const b of list) {
      const el = document.createElement('button'); el.textContent = b.icon; el.title = tr(b.title); if (b.cls) el.className = b.cls;
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('click', (e) => { e.stopPropagation(); b.fn(el); });
      row.appendChild(el);
    }
    this.el.appendChild(row); this.btns = row;
  }
}
function roundRect(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function drawChart(x, chart, left, top, w, h, color) {
  const pts = chart.points; if (!pts || pts.length < 2) return;
  const t0 = pts[0][0], t1 = pts[pts.length - 1][0];
  let lo = Infinity, hi = -Infinity; for (const [, v] of pts) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (hi - lo < 1e-6) hi = lo + 1;
  x.strokeStyle = color; x.lineWidth = 4; x.shadowColor = color; x.shadowBlur = 14;
  x.beginPath();
  pts.forEach(([t, v], i) => { const px = left + ((t - t0) / (t1 - t0 || 1)) * w, py = top + h - ((v - lo) / (hi - lo)) * h; i ? x.lineTo(px, py) : x.moveTo(px, py); });
  x.stroke(); x.shadowBlur = 0;
  x.lineTo(left + w, top + h); x.lineTo(left, top + h); x.closePath(); x.fillStyle = color + '33'; x.fill();
  x.fillStyle = '#8aa0c0'; x.font = '24px system-ui'; x.fillText(Math.round(hi).toLocaleString('de-DE') + (chart.unit || ''), left + w - 140, top + 22);
}

// --------------------------------------------------------------------------- module layer
export class Addons {
  constructor(sc) { this.sc = sc; this.on = {}; this.history = {}; this.pins = []; this.textures = new Map(); this.histAsk = 0; }

  get settings() { return this.sc.settings; }
  get cfg() { return this.settings.addon || {}; }
  enabled(k) { const m = this.settings.modules || {}; return m[k] !== false; }

  // called at the end of HouseScene.rebuild()
  build() {
    const sc = this.sc;
    this.group = new THREE.Group(); sc.root.add(this.group);
    this.tags = []; this.cables = []; this.floorLoops = []; this.weather = null; this.textures.clear();
    if (this.enabled('weather')) this._buildWeather();
    this._buildFloorLoops();
    this._buildTags();
    if (this.enabled('energy')) this._buildEnergy();
    this.pinGroup = new THREE.Group(); this.group.add(this.pinGroup);
    this.fun = this.fun || new Fun(this, Tag);
    this.fun.build(this.group);
    // Kamera-Cockpit: figures of what the cameras see · Klang & Kino: notes between speakers
    this.camFigures = this.enabled('cockpit') && this.cfg.cockpit && this.cfg.cockpit.figures === false ? null : this.enabled('cockpit') ? new CamFigures(this) : null;
    this.notes = new Notes(this);
  }
  flyNotes(from, to) { return this.enabled('sound') && this.notes ? this.notes.fly(from, to) : false; }

  _mk(parent, pos) { const t = new Tag(parent, pos, this.sc.mats); this.tags.push(t); return t; }

  // which media player a screen or speaker shows: chosen one, its own entity, or (like NextFloor) the nearest
  // media player within reach – the soundbar under the TV, a receiver next to it. 'none' switches it off.
  _mediaFor(d) {
    const f = d.f; if (!f || f.media === 'none') return null;
    if (f.media) return f.media;
    if (domainOf(f.entity) === 'media_player') return f.entity;
    return null; // screens without their own player look around in _buildTags (room TVs, nearest player)
  }
  // media players in the HA area of the room the TV stands in, not used by anything else in the plan (NextFloor):
  // device_class tv first, then names like TV / Fernseher / Chromecast, then the rest
  _roomTvs(d) {
    const f = d.f, c = this.sc.client, plan = d.plan;
    if (f.kind !== 'tv' || !plan || !c || !c.entitiesOfArea) return [];
    const room = (plan.rooms || []).find((r) => r.floorId === f.floorId && r.area && r.points && r.points.length >= 3 && pointInPoly([f.x || 0, f.y || 0], r.points));
    if (!room) return [];
    const used = new Set([...(plan.devices || []), ...(plan.furniture || [])].filter((o) => o !== f).flatMap((o) => [o.entity, o.media]).filter(Boolean));
    const re = /\b(tv|fernseh|television|fire ?tv|apple ?tv|chromecast|shield)/i;
    const rank = (e) => { const s = c.states[e], a = (s && s.attributes) || {}; return a.device_class === 'tv' ? 0 : re.test(e + ' ' + (a.friendly_name || '')) ? 1 : 2; };
    return roomEntities(c, room).filter((e) => domainOf(e) === 'media_player' && !used.has(e)).sort((a, b) => rank(a) - rank(b));
  }

  // nearest other media player within reach of a screen (soundbar under the TV, receiver next to it)
  _nearMedia(d, skip) {
    const f = d.f;
    if (!d.parts || !d.parts.screen || !d.plan) return null;
    const reach = Math.max(2, f.w || 1); let best = null, bd = Infinity;
    for (const o of [...(d.plan.devices || []), ...(d.plan.furniture || [])]) {
      if (o === f || o.floorId !== f.floorId || domainOf(o.entity) !== 'media_player' || o.entity === skip) continue;
      const dist = Math.hypot((o.x || 0) - (f.x || 0), (o.y || 0) - (f.y || 0));
      if (dist < reach && dist < bd) { bd = dist; best = o.entity; }
    }
    return best;
  }

  _buildTags() {
    const sc = this.sc, claimed = new Set(), roomTvOf = new Map();
    // a TV found in the room belongs to one screen only (NextFloor binds it once); the biggest screen gets it first
    const screens = sc.dyn.filter((d) => d.kind === 'furniture' && d.parts.screen && !d.f.media).sort((a, b) => (b.f.w || 0) - (a.f.w || 0));
    for (const d of screens) {
      const own = domainOf(d.f.entity) === 'media_player' ? d.f.entity : null;
      const e = this._roomTvs(d).find((x) => !claimed.has(x) && x !== own);
      if (e) { claimed.add(e); roomTvOf.set(d, e); }
    }
    for (const d of sc.dyn) {
      if (d.kind === 'furniture') {
        d.media = this._mediaFor(d);
        // more players the screen may show, tried in order when the first one is off or unavailable:
        // TVs in the room's HA area (like NextFloor: device_class tv first), then the player next to it (soundbar)
        const roomTv = roomTvOf.get(d) || null;
        d.mediaAlts = d.f.media || !d.parts.screen ? [] : [...new Set([roomTv, this._nearMedia(d, d.media)])].filter((e) => e && e !== d.media);
        if (!d.media && d.mediaAlts.length) d.media = d.mediaAlts.shift();
        // a problem with the glow must never stop the app – then that screen simply has no picture
        if (d.parts.screen && this.enabled('screens')) { try { this._buildScreen(d); } catch (e) { d.amb = null; d.pic = null; } }
        const f = d.f, k = f.kind, top = V3(0, (f.h || 1) + 0.45, 0);
        const holoAt = d.parts.holo ? d.parts.holo.clone() : top;
        if (this.enabled('car') && isCar(k)) d.tagCar = this._mk(d.group, V3(0, f.h + 0.8, 0));
        if (this.enabled('household') && (k === 'plant' || (f.timeEntity && !sort(k)))) d.tagHouse = this._mk(d.group, holoAt);
        if (this.enabled('heat') && (k === 'heatpump' || k === 'hot_water_tank')) d.tagHeat = this._mk(d.group, holoAt);
        if (this.enabled('sound') && ['tv', 'speaker', 'soundbar', 'smart_speaker'].includes(k) && d.media && (k !== 'tv' || f.media || domainOf(f.entity) === 'media_player')) d.tagSound = this._mk(d.group, V3(0, f.h + 0.5, 0));
        if (this.enabled('energy') && ['inverter', 'battery', 'wallbox', 'grid_meter', 'gas_meter', 'water_meter'].includes(k)) d.tagEnergy = this._mk(d.group, V3(0, f.h + 0.55, 0));
      } else if (d.kind === 'device' && d.d.kind === 'media' && this.enabled('sound')) {
        const fg = sc.floorGroups.get(d.plan.id + ':' + d.floor.id);
        d.tagSound = this._mk(fg, V3(d.d.x, sc._deviceZ(d.floor, d.d) + 0.5, d.d.y));
      }
    }
  }

  // ------------------------------------------------------------------ weather
  _buildWeather() {
    const plan = this.sc.activePlan; if (!plan) return;
    const b = planBounds(plan); const cx = (b.minX + b.maxX) / 2, cz = (b.minY + b.maxY) / 2;
    const W = { cx, cz, group: new THREE.Group() }; this.group.add(W.group);
    const n = this.sc.quality === 'low' ? 450 : this.sc.quality === 'medium' ? 1600 : 3200;
    // light designs (beige, white) need darker rain and bigger flakes, or the weather is invisible
    const light = !!(this.sc.style && this.sc.style.solid);
    const rpos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) { const x = cx + (Math.random() - 0.5) * 50, y = Math.random() * 22, z = cz + (Math.random() - 0.5) * 50; rpos.set([x, y, z, x + 0.05, y - 0.55, z], i * 6); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rpos, 3));
    W.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: light ? '#4f6f92' : '#9fd8ff', transparent: true, opacity: light ? 0.6 : 0.5 })); this.sc.mats.push(W.rain.material);
    W.rain.visible = false; W.rain.raycast = () => {}; W.group.add(W.rain);
    const spos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) spos.set([cx + (Math.random() - 0.5) * 50, Math.random() * 22, cz + (Math.random() - 0.5) * 50], i * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(spos, 3));
    W.snow = new THREE.Points(sg, new THREE.PointsMaterial({ map: glowTexture(), color: light ? '#f7fbff' : '#ffffff', size: light ? 0.22 : 0.16, transparent: true, opacity: 0.95, depthWrite: false })); this.sc.mats.push(W.snow.material);
    W.snow.visible = false; W.snow.raycast = () => {}; W.group.add(W.snow);
    // 1.19: clouds are cumulus pictures high in the sky (45–70 m, spread far), not glowing blobs just above the roof.
    // With the real sky they are painted into the sky instead (sky3d), so these stay hidden then.
    W.clouds = []; W.span = 140;
    for (let i = 0; i < 10; i++) {
      const pic = cloudPicture(i + 3, 256, [255, 255, 255], [178, 186, 200]);
      const tex = pic ? new THREE.CanvasTexture(pic) : glowTexture(); if (pic) tex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.SpriteMaterial({ map: tex, color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, fog: false }); this.sc.mats.push(m);
      const sp = new THREE.Sprite(m); const w = 34 + Math.random() * 30; sp.scale.set(w, w * 0.5, 1);
      sp.position.set(cx + (Math.random() - 0.5) * W.span * 2, 45 + Math.random() * 25, cz + (Math.random() - 0.5) * W.span * 2); sp.raycast = () => {};
      W.group.add(sp); W.clouds.push(sp);
    }
    const mm = new THREE.SpriteMaterial({ map: moonTexture(), transparent: true, depthWrite: false }); this.sc.mats.push(mm);
    W.moon = new THREE.Sprite(mm); W.moon.scale.setScalar(2.4); W.moon.visible = false; W.moon.raycast = () => {}; W.group.add(W.moon);
    W.flash = 0; W.next = 3;
    this.weather = W;
  }

  _updateWeather() {
    const W = this.weather; if (!W) return;
    // the tablet views have a quiet sky of their own (Weather.jsx)
    if (this.sc.settings.tablet) { for (const o of [W.rain, W.snow, W.moon, ...W.clouds]) o.visible = false; W.active = W.lightning = false; return; }
    const c = this.sc.client; const cfg = this.cfg.weather || {};
    const ent = weatherEntity(c, this.settings);
    const w = ent && c.states[ent];
    // a preview from the display menu wins over the real weather (not saved)
    const st = this.settings.weatherPreview || (w ? w.state : 'sunny');
    W.kind = st;
    W.rain.visible = cfg.rain !== false && ['rainy', 'pouring', 'lightning-rainy', 'snowy-rainy', 'hail'].includes(st);
    W.rainSpeed = st === 'pouring' || st === 'hail' ? 26 : 16;
    W.snow.visible = cfg.snow !== false && ['snowy', 'snowy-rainy'].includes(st);
    W.lightning = cfg.lightning !== false && ['lightning', 'lightning-rainy'].includes(st);
    const cloudy0 = { cloudy: 0.55, partlycloudy: 0.3, rainy: 0.6, pouring: 0.7, 'lightning-rainy': 0.75, lightning: 0.7, snowy: 0.5, fog: 0.4, windy: 0.25, 'snowy-rainy': 0.6, hail: 0.6 }[st] || 0;
    const dark = !this.sc.style.solid;
    // real weather: cloud cover in % and the wind (bearing = where it comes from) when the weather entity has them
    const wa = (!this.settings.weatherPreview && w && w.attributes) || {};
    const cov = wa.cloud_coverage != null && isFinite(+wa.cloud_coverage) ? Math.max(0, Math.min(1, +wa.cloud_coverage / 100)) : null;
    const cloudy = cfg.clouds === false ? 0 : cov != null ? Math.max(cloudy0 * 0.6, cov * 0.75) : cloudy0;
    W.cover = cloudy;
    for (const cl of W.clouds) { cl.visible = !this.sc.sky && cloudy > 0.02; cl.material.opacity = cloudy * (dark ? 0.45 : 0.95); cl.material.color.set(dark ? '#7a7fa8' : st === 'pouring' || W.lightning ? '#9aa1ae' : '#ffffff'); }
    const ws = parseFloat(wa.wind_speed), wb = parseFloat(wa.wind_bearing);
    W.wind = isFinite(ws) ? Math.min(4, 0.3 + ws / 12) : st === 'windy' ? 3 : 0.6;
    // clouds drift with the wind: it blows from its bearing towards the opposite side
    const to = this.sc._sunDir(isFinite(wb) ? (wb + 180) % 360 : 90, 0);
    W.windDir = [to.x, to.z];
    if (this.sc.scene.fog) {
      const fog = st === 'fog' && cfg.fog !== false ? [2, 26] : cloudy > 0.5 ? [35, 160] : [60, 220];
      this.sc.scene.fog.near = fog[0]; this.sc.scene.fog.far = fog[1];
    }
    const sun = c.states['sun.sun'];
    const night = sun ? sun.state === 'below_horizon' : false;
    W.moon.visible = cfg.sky !== false && !this.sc.sky && night && cloudy < 0.6 && this.sc.view.mode === 'house';
    if (W.moon.visible) {
      const az = ((sun.attributes.azimuth ?? 0) + 180) % 360; // the moon sits roughly opposite the sun
      const dir = this.sc._sunDir(az, 35); W.moon.position.set(W.cx, 0, W.cz).addScaledVector(dir, (this.sc.sunR || 14) * 1.1);
    }
    W.active = W.rain.visible || W.snow.visible || W.lightning || cloudy > 0;
    // for checks (card.test): what the weather entity says and what falls – snow only ever comes from here
    const box = this.sc.container; if (box && box.dataset) box.dataset.weather = (ent || '-') + ':' + st + (W.rain.visible ? ' rain' : '') + (W.snow.visible ? ' snow' : '') + (W.lightning ? ' lightning' : '');
  }

  _animWeather(dt, t) {
    const W = this.weather; if (!W || !W.active) return false;
    if (W.rain.visible) {
      const p = W.rain.geometry.attributes.position; const sp = W.rainSpeed * dt;
      for (let i = 0; i < p.count; i += 2) { let y = p.getY(i) - sp; if (y < 0) y += 22; p.setY(i, y); p.setY(i + 1, y - 0.55); }
      p.needsUpdate = true;
    }
    if (W.snow.visible) {
      const p = W.snow.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * 1.1; if (y < 0) y = 20 + Math.random() * 2; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.2 * W.wind); }
      p.needsUpdate = true;
    }
    const wd = W.windDir || [1, 0];
    for (const cl of W.clouds) {
      cl.position.x += dt * W.wind * wd[0]; cl.position.z += dt * W.wind * wd[1];
      if (cl.position.x > W.cx + W.span) cl.position.x = W.cx - W.span; else if (cl.position.x < W.cx - W.span) cl.position.x = W.cx + W.span;
      if (cl.position.z > W.cz + W.span) cl.position.z = W.cz - W.span; else if (cl.position.z < W.cz - W.span) cl.position.z = W.cz + W.span;
    }
    if (W.lightning) {
      W.next -= dt;
      if (W.next < 0) { W.flash = 0.35; W.next = 2 + Math.random() * 7; }
      if (W.flash > 0) { W.flash -= dt; const k = W.flash > 0 && Math.sin(W.flash * 60) > 0 ? 3.5 : 0; if (this.sc.hemi) this.sc.hemi.intensity = this.sc.style.ambient + k; }
      else if (this.sc.hemi) this.sc.hemi.intensity = this.sc.style.ambient * (this.sc.style.solid ? 1.1 : 0.8);
    }
    return true;
  }

  // ------------------------------------------------------------------ energy
  // PV for the plant: comes from pvPower(), which falls back to the strings
  _energyEntities() {
    const c = this.sc.client, e = { ...(this.cfg.energy || {}) };
    const find = (re, dc = 'power') => Object.keys(c.states).find((id) => id.startsWith('sensor.') && re.test(id + ' ' + c.name(id)) && (!dc || c.states[id].attributes.device_class === dc));
    const pw = (this.prefs && this.prefs.power) || {};
    e.pv = e.pv || pw.pv; e.grid = e.grid || pw.grid; e.battery = e.battery || pw.battery;
    e.pv = e.pv || find(/pv|solar|photovolt/i);
    e.grid = e.grid || find(/grid|netz|bezug/i);
    e.battery = e.battery || find(/batter|akku|speicher/i);
    e.batterySoc = e.batterySoc || find(/batter|akku|speicher/i, 'battery');
    e.home = e.home || find(/haus|home|verbrauch|house|load/i);
    e.wallbox = e.wallbox || find(/wallbox|charger|lade/i);
    return e;
  }

  _buildEnergy() {
    const sc = this.sc, plan = sc.activePlan; if (!plan) return;
    const world = (planId, floorId, x, y, h = 0.05) => { const g = sc.floorGroups.get(planId + ':' + floorId); const v = V3(x, h, y); if (g) g.localToWorld(v); return v; };
    sc.root.updateMatrixWorld(true);
    const nodes = {};
    for (const d of sc.dyn) if (d.kind === 'furniture' && d.plan.id === plan.id) {
      const k = d.f.kind;
      const pos = d.group.getWorldPosition(V3()); pos.y += 0.4;
      if (k === 'inverter') nodes.inverter = pos; if (k === 'battery') nodes.battery = pos; if (k === 'wallbox') nodes.wallbox = pos; if (k === 'grid_meter') nodes.grid = pos;
      if (k === 'solar' && !nodes.pv) nodes.pv = pos;
    }
    const roofSolar = sc.pickables.find((o) => o.userData.type === 'roof');
    if (roofSolar && !nodes.pv) { roofSolar.geometry.computeBoundingBox(); nodes.pv = roofSolar.geometry.boundingBox.getCenter(V3()); roofSolar.localToWorld(nodes.pv); }
    const b = planBounds(plan, plan.floors.slice().sort((a, x) => a.level - x.level)[0].id);
    const home = world(plan.id, plan.floors.slice().sort((a, x) => a.level - x.level)[0].id, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, 1.2);
    nodes.home = home;
    if (!nodes.inverter) nodes.inverter = home.clone().add(V3(0.6, -0.6, 0.6));
    if (!nodes.grid) nodes.grid = world(plan.id, plan.floors[0].id, b.maxX + 0.5, b.maxY + 0.5, 0.4);
    this.nodes = nodes;
    const ent = this._energyEntities(); this.energy = ent;
    const route = (a, b2) => {
      const mid = a.clone().lerp(b2, 0.5); mid.y = Math.max(a.y, b2.y) + 0.6;
      return new THREE.CatmullRomCurve3([a, a.clone().lerp(mid, 0.5).setY(mid.y), mid, b2.clone().lerp(mid, 0.5).setY(mid.y), b2]);
    };
    const add = (name, from, to, color) => {
      if (!nodes[from] || !nodes[to]) return;
      const curve = route(nodes[from], nodes[to]);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.025, 6, false), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false }));
      sc.mats.push(tube.material); tube.raycast = () => {}; this.group.add(tube);
      const pulses = [];
      for (let i = 0; i < 6; i++) {
        const m = new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); sc.mats.push(m);
        const sp = new THREE.Sprite(m); sp.scale.setScalar(0.35); sp.raycast = () => {}; this.group.add(sp); pulses.push({ sp, u: i / 6 });
      }
      this.cables.push({ name, curve, tube, pulses, color, flow: 0 });
    };
    add('pv', 'pv', 'inverter', '#ffd60a');
    add('house', 'inverter', 'home', '#00e5ff');
    add('battery', 'inverter', 'battery', '#2bff88');
    add('grid', 'grid', 'home', '#ff3fd8');
    add('wallbox', 'home', 'wallbox', '#7a5cff');
    // holograms of the day curves
    this.holo = {};
    if (nodes.inverter && ent.pv) this.holo.pv = { tag: this._mk(this.group, nodes.inverter.clone().add(V3(0, 1.4, 0))), entity: ent.pv, title: '☀ PV heute', color: '#ffd60a', unit: ' W' };
    if (nodes.battery && (ent.batterySoc || ent.battery)) this.holo.bat = { tag: this._mk(this.group, nodes.battery.clone().add(V3(0, 1.6, 0))), entity: ent.batterySoc || ent.battery, title: '🔋 Speicher heute', color: '#2bff88', unit: ent.batterySoc ? ' %' : ' W' };
  }

  _updateEnergy() {
    if (!this.cables.length) return;
    const c = this.sc.client, e = this.energy, v = (id) => (id && c.states[id] ? parseFloat(c.states[id].state) || 0 : 0);
    const pvr = pvPower(c, e);
    const pv = pvr.value, grid = v(e.grid), bat = v(e.battery), wb = v(e.wallbox);
    this.pvFromStrings = pvr.fromStrings;
    const home = e.home ? v(e.home) : Math.max(0, pv + grid - bat);
    const flows = { pv: pv, house: Math.max(0, pv - bat), battery: bat, grid: grid, wallbox: wb };
    for (const cb of this.cables) {
      cb.flow = flows[cb.name] || 0;
      const on = Math.abs(cb.flow) > 15, show = this.settings.flowLines !== false;
      cb.tube.visible = show;
      cb.tube.material.opacity = on ? 0.45 : 0.08;
      cb.speed = on ? Math.min(1.2, 0.15 + Math.abs(cb.flow) / 4000) * Math.sign(cb.flow) : 0;
      for (const p of cb.pulses) p.sp.visible = on && show;
      if (!show) cb.speed = 0;
    }
    this.energyNow = { pv, grid, bat, home, wb };
    for (const k in this.holo || {}) {
      const h = this.holo[k]; const pts = this.history[h.entity];
      h.tag.set([h.title, k === 'pv' && pvr.fromStrings ? Math.round(pv) + ' W' : formatState(c, h.entity)], h.color, pts && pts.length > 1 ? { points: pts, key: pts.length + ':' + pts[pts.length - 1][1], unit: h.unit } : null);
    }
  }

  _animEnergy(dt) {
    let any = false;
    for (const cb of this.cables) {
      if (!cb.speed) continue;
      any = true;
      for (const p of cb.pulses) { p.u = (p.u + cb.speed * dt * 0.4 + 1) % 1; p.sp.position.copy(cb.curve.getPointAt(p.u)); }
    }
    return any;
  }

  // ------------------------------------------------------------------ underfloor heating loops
  _buildFloorLoops() {
    const sc = this.sc;
    for (const e of sc.rooms.values()) {
      if (!e.room.underfloor) continue;
      const b = bounds(e.room.points); const pts = [];
      const step = 0.35; let dir = 1;
      for (let x = b.minX + 0.25; x < b.maxX - 0.2; x += step) {
        const ys = dir > 0 ? [b.minY + 0.25, b.maxY - 0.25] : [b.maxY - 0.25, b.minY + 0.25];
        for (const y of ys) if (pointInPoly([x, y], e.room.points)) pts.push(V3(x, 0.03, y));
        dir = -dir;
      }
      if (pts.length < 2) continue;
      const m = new THREE.LineBasicMaterial({ color: '#ff5a1f', transparent: true, opacity: 0 }); sc.mats.push(m);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), m); line.raycast = () => {};
      sc.floorGroups.get(e.plan.id + ':' + e.floor.id).add(line);
      this.floorLoops.push({ e, line });
    }
  }

  // ------------------------------------------------------------------ live screens
  _screenTexture(url, refreshMs) {
    const now = Date.now();
    let t = this.textures.get(url);
    if (t && (!refreshMs || now - t.at < refreshMs)) return t.tex;
    const tex = t ? t.tex : null;
    const loader = new THREE.TextureLoader(); loader.setCrossOrigin('anonymous');
    const full = url + (refreshMs ? (url.includes('?') ? '&' : '?') + '_t=' + now : '');
    loader.load(full, (nt) => { nt.colorSpace = THREE.SRGBColorSpace; const old = this.textures.get(url); this.textures.set(url, { tex: nt, at: Date.now() }); if (old && old.tex && old.tex !== nt) old.tex.dispose(); this.sc.updateStates(); }, undefined, () => {});
    this.textures.set(url, { tex, at: now });
    return tex;
  }

  // what a media player is doing, the way NextFloor reads it: playing / paused, or "on" with something to show
  static mediaInfo(so) {
    if (!so) return null;
    const a = so.attributes || {}, txt = (k) => (typeof a[k] === 'string' && a[k] ? a[k] : '');
    const app = txt('app_name') || txt('source') || txt('app_id');
    const active = so.state === 'playing' || so.state === 'paused' || (so.state === 'on' && !!(txt('media_title') || txt('media_channel') || app));
    if (!active) return null;
    let color = '#4aa8ff'; const low = app.toLowerCase(); for (const k in APP_COLORS) if (low.includes(k)) color = APP_COLORS[k];
    return { playing: so.state === 'playing' || so.state === 'on', paused: so.state === 'paused', title: txt('media_title') || txt('media_channel') || app || '', sub: txt('media_artist') || txt('media_series_title') || txt('media_album_name'), app, picture: txt('entity_picture'), color };
  }

  _updateScreen(d) {
    const scr = d.parts.screen; if (!scr) return;
    const c = this.sc.client, f = d.f;
    let tex = null, glow = null, shown = null;
    if (f.screenCamera && c.states[f.screenCamera] && c.states[f.screenCamera].attributes.entity_picture) tex = this._screenTexture(c.imageUrl(c.states[f.screenCamera].attributes.entity_picture), 10000);
    else {
      // own player first; if that is off, the one next to it (like the soundbar under the TV)
      for (const e of [d.media, ...(d.mediaAlts || [])]) {
        const m = e ? Addons.mediaInfo(c.states[e]) : null;
        if (m) { tex = this._mediaCanvas(d, m); glow = m; shown = e; break; }
      }
    }
    // like NextFloor: the picture sits on its own unlit plane in front of the panel, so no design or
    // tone mapping can dim it; the panel itself stays dark
    const pic = d.pic;
    if (pic) {
      if (tex !== pic.material.map) { pic.material.map = tex; pic.material.needsUpdate = true; }
      pic.visible = !!tex;
      scr.material.emissiveIntensity = 0;
    } else {
      if (tex !== scr.material.emissiveMap) { scr.material.emissiveMap = tex; scr.material.map = tex; scr.material.needsUpdate = true; }
      scr.material.emissive.set('#ffffff');
      scr.material.emissiveIntensity = tex ? 0.95 : 0;
    }
    d.mediaNow = glow; d.mediaShown = shown;
    // for checks (tests, debugging): which screen shows what – an attribute on the 3D view, nothing visible
    const box = this.sc.container; if (box && box.dataset) { const all = {}; for (const x of this.sc.dyn) if (x.mediaNow) all[x.f.id] = x.mediaShown + ':' + (x.mediaNow.paused ? 'paused' : 'playing'); box.dataset.screens = Object.entries(all).map(([k, v]) => k + '=' + v).join(' '); }
    if (d.amb) { d.amb.material.color.set(glow ? glow.color : '#000000'); d.amb.visible = !!glow && (f.ambilight ?? 1) > 0; }
    this.sc.dirty = true;
  }

  // the picture on a screen: cover / station logo with title, artist and app, drawn into a canvas
  _mediaCanvas(d, m) {
    const key = [m.title, m.sub, m.app, m.picture, m.paused, m.color].join('|');
    d.scr = d.scr || {};
    if (d.scr.key === key && d.scr.tex) return d.scr.tex;
    d.scr.key = key;
    const W = 512, H = 288;
    const cv = d.scr.canvas || (d.scr.canvas = document.createElement('canvas')); cv.width = W; cv.height = H;
    const tex = d.scr.tex || (d.scr.tex = new THREE.CanvasTexture(cv)); tex.colorSpace = THREE.SRGBColorSpace;
    // layout as on NextFloor's screens: dark backdrop tinted in the app colour, square cover on the left with
    // a coloured glow, title and artist in the middle, ▶ app in app colour, and a bar along the bottom
    const draw = (img) => {
      if (d.scr.key !== key) return;
      const x = cv.getContext('2d');
      const c = new THREE.Color(m.color), [r, gg, b] = [c.r * 255, c.g * 255, c.b * 255].map(Math.round);
      const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, `rgb(${Math.round(r * 0.35)},${Math.round(gg * 0.35)},${Math.round(b * 0.35)})`); g.addColorStop(1, '#060912');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      const pad = 22; let tx = pad;
      if (img) {
        const s = H - pad * 2 - 30, iw = img.naturalWidth || img.width || 1, ih = img.naturalHeight || img.height || 1, k = Math.min(iw, ih);
        x.save(); x.shadowColor = `rgba(${r},${gg},${b},0.7)`; x.shadowBlur = 24;
        x.drawImage(img, (iw - k) / 2, (ih - k) / 2, k, k, pad, pad, s, s); x.restore();
        tx = pad * 2 + s;
      }
      const line = (t, font, y, col) => { x.fillStyle = col; x.font = font; let s = String(t || ''); const full = s; while (s.length > 1 && x.measureText(s).width > W - tx - pad) s = s.slice(0, -2); x.fillText(s === full ? s : s + '…', tx, y); };
      line(m.title || m.app || tr('läuft'), '600 34px system-ui, sans-serif', H / 2 - 18, '#ffffff');
      if (m.sub) line(m.sub, '26px system-ui, sans-serif', H / 2 + 22, 'rgba(230,240,255,0.75)');
      if (m.app) line((m.paused ? '❚❚ ' : '▶ ') + m.app, '700 22px system-ui, sans-serif', H - pad - 14, `rgb(${r},${gg},${b})`);
      else line(m.paused ? '❚❚' : '▶', '700 22px system-ui, sans-serif', H - pad - 14, `rgb(${r},${gg},${b})`);
      x.fillStyle = `rgba(${r},${gg},${b},0.9)`; x.fillRect(0, H - 6, W * (m.paused ? 0.4 : 1), 6);
      tex.needsUpdate = true; this.sc.dirty = true;
    };
    draw(null);
    if (m.picture) {
      const img = new Image(); img.crossOrigin = 'anonymous';
      img.onload = () => draw(img); img.onerror = () => {};
      img.src = this.sc.client.imageUrl(m.picture);
    }
    return tex;
  }

  // the picture plane in front of the panel and the ambilight behind it (NextFloor style); strength per screen
  _buildScreen(d) {
    const scr = d.parts.screen;
    const gp = scr.geometry && scr.geometry.parameters || {};
    const w = Math.max(gp.width || 0.5, 0.1), h = Math.max(gp.height || 0.3, 0.1), depth = gp.depth || 0.004;
    const parent = scr.parent || d.group;
    // picture: unlit, not tone mapped, drawn after the panel
    const pm = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.sc.mats.push(pm);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pm);
    pic.position.copy(scr.position); pic.position.z += depth / 2 + 0.003; pic.renderOrder = 6; pic.visible = false;
    pic.raycast = () => {}; parent.add(pic); d.pic = pic;
    // ambilight: a flat glow in the app's colour on the wall behind the TV, larger than the TV
    const gm = new THREE.MeshBasicMaterial({ map: glowTexture(), color: '#000000', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    this.sc.mats.push(gm);
    const amb = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), gm); amb.raycast = () => {}; amb.visible = false;
    amb.scale.set(w * 2.4, h * 2.6, 1); amb.renderOrder = 2;
    amb.position.copy(scr.position); amb.position.z -= d.f.kind === 'tv' ? 0.045 : 0.03;
    parent.add(amb); d.amb = amb; d.ambSeed = Math.random() * 6;
  }

  _animScreens(t) {
    let any = false;
    for (const d of this.sc.dyn) {
      if (!d.amb || !d.amb.visible || !d.mediaNow) continue;
      const k = Math.min(1.5, d.f.ambilight ?? 1);
      d.amb.material.opacity = (d.mediaNow.playing ? 0.55 + 0.25 * Math.sin(t * 1.1 + d.ambSeed) : 0.25) * k;
      if (d.mediaNow.playing) any = true;
    }
    return any;
  }

  // ------------------------------------------------------------------ per state update
  update() {
    const sc = this.sc, c = sc.client; if (!c || !this.group) return;
    if (this.enabled('weather')) this._updateWeather();
    if (this.enabled('energy')) this._updateEnergy();
    const cfg = this.cfg;
    for (const d of sc.dyn) {
      if (d.kind !== 'furniture' && !(d.kind === 'device' && d.tagSound)) continue;
      const so = d.kind === 'furniture' ? (d.media ? c.states[d.media] : d.f.entity ? c.states[d.f.entity] : null) : d.kind === 'device' ? c.states[d.d.entity] : null;
      if (d.kind === 'furniture' && this.enabled('screens') && d.parts.screen) this._updateScreen(d);
      if (d.tagSound) {
        const a = so && so.attributes;
        const live = so && (so.state === 'playing' || so.state === 'paused');
        d.tagSound.set(live ? [(so.state === 'playing' ? '▶ ' : '⏸ ') + (a.media_title || a.app_name || (so.state === 'playing' ? 'läuft' : 'pausiert')), [a.media_artist, a.media_album_name].filter(Boolean).join(' · ') || c.name(so.entity_id)] : null, '#ff3fd8');
        d.tagSound.el.classList.add('important');
        const mp = (svc) => () => c.callService('media_player', svc, {}, { entity_id: so.entity_id }).catch(() => {});
        d.tagSound.buttons(live ? [{ icon: '⏮', title: 'Vorheriger Titel', fn: mp('media_previous_track') }, { icon: so.state === 'playing' ? '⏸' : '▶', title: so.state === 'playing' ? 'Pause' : 'Abspielen', fn: mp('media_play_pause') }, { icon: '⏭', title: 'Nächster Titel', fn: mp('media_next_track') }] : null, live ? so.entity_id + so.state : '');
      }
      if (d.tagCar) {
        const car = { ...(cfg.car || {}), ...(d.f.car || {}) };
        const L = [];
        const soc = car.soc && c.states[car.soc], rng = car.range && c.states[car.range], lock = car.lock && c.states[car.lock], clim = car.climate && c.states[car.climate], chg = car.charging && c.states[car.charging];
        if (soc) L.push('🔋 ' + formatState(c, car.soc) + (chg && isCharging(chg) ? ' ⚡ lädt' : ''));
        if (rng) L.push('🛣 ' + formatState(c, car.range));
        const extra = [lock ? (lock.state === 'locked' ? '🔒 zu' : '🔓 offen') : '', clim && isOn(clim) ? '❄ Klima an' : ''].filter(Boolean).join('  ');
        if (extra) L.push(extra);
        const showCar = d.group.visible && L.length;
        d.tagCar.set(showCar ? [c.name(d.f.entity) || 'Auto', ...L] : null, chg && isOn(chg) ? '#2bff88' : '#00e5ff');
        d.tagCar.el.classList.add('important');
        const B = [];
        if (lock) {
          const locked = lock.state === 'locked';
          B.push({ icon: locked ? '🔒' : '🔓', title: locked ? 'Entriegeln' : 'Verriegeln', cls: locked ? '' : 'on', fn: (el) => {
            if (!locked) return c.callService('lock', 'lock', {}, { entity_id: car.lock }).catch(() => {});
            // unlocking a car is serious: ask with a second tap within 3 s
            if (!el.classList.contains('ask')) { el.classList.add('ask'); el.textContent = '🔓?'; el.title = tr('Noch einmal tippen zum Entriegeln'); clearTimeout(el._t); el._t = setTimeout(() => { el.classList.remove('ask'); el.textContent = '🔒'; el.title = tr('Entriegeln'); }, 3000); return; }
            clearTimeout(el._t); c.callService('lock', 'unlock', {}, { entity_id: car.lock }).catch(() => {});
          } });
        }
        if (clim) {
          const dom = domainOf(car.climate), on = isOn(clim);
          const fn = dom === 'climate' ? () => c.callService('climate', on ? 'turn_off' : 'turn_on', {}, { entity_id: car.climate }) : dom === 'button' ? () => c.callService('button', 'press', {}, { entity_id: car.climate }) : () => c.callService('homeassistant', 'toggle', {}, { entity_id: car.climate });
          B.push({ icon: '❄', title: 'Klima / Vorheizen', cls: on ? 'on' : '', fn: () => fn().catch(() => {}) });
        }
        d.tagCar.buttons(showCar ? B : null, showCar ? (lock ? lock.state : '') + '|' + (clim ? clim.state : '') : '');
      }
      if (d.tagHouse) {
        const f = d.f; let lines = null, color = '#ffd166';
        if (f.kind === 'bin' && so) {
          const days = daysUntil(so.state);
          const label = f.label || c.name(f.entity);
          if (days != null && days <= (f.showDays ?? 3)) { lines = ['🗑 ' + label, days <= 0 ? 'Heute raus!' : days === 1 ? 'Morgen' : 'in ' + days + ' Tagen']; color = days <= 1 ? (f.color || '#ff3fd8') : '#8aa0c0'; }
        } else if (f.kind === 'mailbox' && so && so.state === 'on') { lines = ['📬 Post ist da!']; color = '#ffb000'; }
        else if (f.kind === 'plant' && so) {
          const v = parseFloat(so.state);
          if (!isNaN(v) && v < (f.threshold ?? 20)) { lines = ['🌱 Durst!', 'Feuchte ' + formatState(c, f.entity)]; color = '#ff9f43'; }
          d.group.children.forEach((m) => { if (m.isMesh && m.geometry.type === 'IcosahedronGeometry') m.rotation.z = !isNaN(v) && v < (f.threshold ?? 20) ? 0.35 : 0; });
        }
        if (f.timeEntity && c.states[f.timeEntity]) {
          const rem = remaining(c.states[f.timeEntity]);
          if (rem != null && rem > 0) { lines = [(f.label || c.name(f.entity) || 'Gerät'), '⏱ noch ' + fmtMin(rem)]; color = '#00e5ff'; }
        }
        d.tagHouse.set(lines, color);
      }
      if (d.tagHeat) {
        const f = d.f; const h = { ...(cfg.heat || {}), ...(f.heat || {}) }; let lines;
        if (f.kind === 'heatpump') {
          const action = so && so.attributes && so.attributes.hvac_action;
          lines = ['♨ Wärmepumpe', action ? ({ heating: '🔥 heizt', idle: 'bereit', off: 'aus', defrosting: '❄ taut ab', preheating: 'vorheizen' }[action] || action) : so ? formatState(c, f.entity) : '–'];
          const vals = [];
          if (h.cop && c.states[h.cop]) vals.push('COP ' + formatState(c, h.cop));
          if (h.flow && c.states[h.flow]) vals.push('VL ' + formatState(c, h.flow));
          if (h.ret && c.states[h.ret]) vals.push('RL ' + formatState(c, h.ret));
          if (h.power && c.states[h.power]) vals.push(formatState(c, h.power));
          if (vals.length) lines.push(vals.slice(0, 2).join(' · '));
          if (vals.length > 2) lines.push(vals.slice(2).join(' · '));
          const heating = action === 'heating' || (so && isOn(so) && !action);
          d.spinning = heating; if (heating) sc.anims.add(d);
          if (d.parts.glow) d.parts.glow.material.emissiveIntensity = heating ? 2 : 0;
        } else {
          lines = ['🚿 Warmwasser', so ? formatState(c, f.entity) : (h.dhw && c.states[h.dhw] ? formatState(c, h.dhw) : '–')];
        }
        d.tagHeat.set(lines, '#ff5a1f');
      }
      if (d.tagEnergy && this.energyNow) {
        const k = d.f.kind, n = this.energyNow, W = (x) => Math.round(Math.abs(x)).toLocaleString('de-DE') + ' W';
        if (k === 'gas_meter' || k === 'water_meter') {
          const gas = k === 'gas_meter', p = this.prefs, today = this.energyToday || {};
          const ids = p ? (gas ? p.gas : p.water) : [];
          const sum = ids.length && ids.some((i) => today[i] != null) ? ids.reduce((a, i) => a + (today[i] || 0), 0) : null;
          const ln = [(gas ? '🔥 Gas' : '💧 Wasser') + (d.f.entity && c.states[d.f.entity] ? ' ' + formatState(c, d.f.entity) : '')];
          if (sum != null) ln.push('heute ' + (Math.round(sum * 10) / 10).toLocaleString('de-DE') + (gas ? ' m³' : ' L'));
          d.tagEnergy.set(ln, gas ? '#ff9f43' : '#00b7ff');
          continue;
        }
        const lines = k === 'inverter' ? ['☀ ' + W(n.pv)] : k === 'battery' ? ['🔋 ' + (this.energy.batterySoc ? formatState(c, this.energy.batterySoc) : ''), n.bat > 15 ? '⬆ lädt ' + W(n.bat) : n.bat < -15 ? '⬇ entlädt ' + W(n.bat) : 'Ruhe'] : k === 'wallbox' ? (n.wb > 15 ? ['🚗 lädt ' + W(n.wb)] : null) : ['⚡ ' + (n.grid > 15 ? 'Bezug ' + W(n.grid) : n.grid < -15 ? 'Einspeisung ' + W(n.grid) : 'ausgeglichen')];
        d.tagEnergy.set(lines, k === 'inverter' ? '#ffd60a' : k === 'battery' ? '#2bff88' : k === 'wallbox' ? '#7a5cff' : '#ff3fd8');
      }
    }
    for (const l of this.floorLoops) {
      let heating = false;
      for (const eid of c.entitiesOfArea(l.e.room.area)) { const s = c.states[eid]; if (eid.startsWith('climate.') && s && s.attributes.hvac_action === 'heating') heating = true; }
      // a heating circuit tied to the room, and what the other Captain plugins report, count more than the thermostat
      const circuit = l.e.plan.twin?.circuits?.[l.e.room.id], valve = c.states[circuit];
      const demand = c.twinFeed?.get(l.e.room.area)?.find((x) => x.key === 'heating.circuit' && x.kind !== 'requested' && (!x.entity || c.states[x.entity]));
      if (circuit) heating = valve?.state === 'on' || valve?.attributes.hvac_action === 'heating';
      if (demand) heating = [true, 'on', 'heating'].includes(demand.value);
      const visible = this.enabled('heat') || c.twinLayers?.includes('heat');
      l.line.material.opacity = visible ? (heating ? 0.9 : 0.15) : 0;
      l.heating = visible && heating;
    }
    if (this.enabled('cockpit')) this._watchMotion();
    if (this.camFigures) this.camFigures.update();
    this._updatePins();
    if (this.fun) this.fun.update();
    if (this.energyPrefsAsk == null && c.energyPrefs) { this.energyPrefsAsk = 0; c.energyPrefs().then((p) => { this.prefs = p; this.energyToday = null; this._refreshToday(); }).catch(() => {}); }
    if (this.prefs && Date.now() - (this.todayAsk || 0) > 300000) this._refreshToday();
    // refresh day curves for holograms every 10 minutes
    if (this.enabled('energy') && this.holo && Date.now() - this.histAsk > 600000 && c.history) {
      this.histAsk = Date.now();
      const ids = Object.values(this.holo).map((h) => h.entity);
      c.history(ids, 24).then((r) => { Object.assign(this.history, r); this._updateEnergy(); sc.dirty = true; }).catch(() => {});
    }
  }

  _refreshToday() {
    const c = this.sc.client, p = this.prefs; if (!p || !c.statsToday) return;
    this.todayAsk = Date.now();
    const ids = [...p.gridIn, ...p.gridOut, ...p.solar, ...p.batIn, ...p.batOut, ...p.gas, ...p.water, ...p.devices.map((d) => d.stat)];
    c.statsToday(ids).then((r) => { this.energyToday = r; this.sc.dirty = true; this.update(); }).catch(() => {});
  }

  // ------------------------------------------------------------------ motion pins & trail (camera cockpit)
  _watchMotion() {
    const sc = this.sc, c = sc.client; this.prevMotion = this.prevMotion || {};
    const seen = (eid, fn) => { const s = c.states[eid]; const on = !!s && s.state === 'on'; if (on && this.prevMotion[eid] === false) fn(); this.prevMotion[eid] = on; };
    for (const e of sc.rooms.values()) for (const eid of roomEntities(c, e.room)) {
      const s = c.states[eid];
      if (!eid.startsWith('binary_sensor.') || !s || !['motion', 'occupancy', 'presence', 'door'].includes(s.attributes.device_class)) continue;
      seen(eid, () => this.recordMotion(e.plan.id, e.floor.id, e.lp[0], e.lp[1], e.room.name));
    }
    for (const d of sc.dyn) if (d.camera && d.d.motion) seen(d.d.motion, () => this.recordMotion(d.plan.id, d.floor.id, d.d.x, d.d.y, c.name(d.d.entity)));
  }
  recordMotion(planId, floorId, x, y, label) {
    this.pins.push({ planId, floorId, x, y, label, at: Date.now() });
    if (this.pins.length > 40) this.pins.shift();
    this._updatePins();
  }
  _updatePins() {
    if (!this.pinGroup) return;
    const sc = this.sc;
    this.pinGroup.clear();
    if (!this.enabled('cockpit') || this.settings.trail === false) return;
    const now = Date.now(), recent = this.pins.filter((p) => now - p.at < 15 * 60000 && p.planId === (sc.activePlan && sc.activePlan.id));
    const pts = [];
    recent.forEach((p, i) => {
      const fg = sc.floorGroups.get(p.planId + ':' + p.floorId); if (!fg) return;
      const v = V3(p.x, 0.25, p.y); fg.localToWorld(v);
      const age = (now - p.at) / (15 * 60000);
      const m = new THREE.SpriteMaterial({ map: glowTexture(), color: i === recent.length - 1 ? '#ff2a4a' : '#ff9f43', transparent: true, opacity: 1 - age * 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
      sc.mats.push(m);
      const sp = new THREE.Sprite(m); sp.position.copy(v).add(V3(0, 0.4, 0)); sp.scale.setScalar(0.9); sp.raycast = () => {}; this.pinGroup.add(sp);
      const stem = new THREE.Line(new THREE.BufferGeometry().setFromPoints([v, v.clone().add(V3(0, 0.4, 0))]), new THREE.LineBasicMaterial({ color: '#ff2a4a' })); sc.mats.push(stem.material); this.pinGroup.add(stem);
      pts.push(v.clone().add(V3(0, 0.1, 0)));
    });
    if (pts.length > 1) {
      const m = new THREE.LineDashedMaterial({ color: '#ff9f43', dashSize: 0.25, gapSize: 0.15, transparent: true, opacity: 0.8 }); sc.mats.push(m);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), m); line.computeLineDistances(); this.pinGroup.add(line);
    }
    sc.dirty = true;
  }

  animate(dt, t) {
    let any = false;
    if (this.enabled('weather')) any = this._animWeather(dt, t) || any;
    if (this.enabled('energy')) any = this._animEnergy(dt) || any;
    if (this.enabled('screens')) any = this._animScreens(t) || any;
    for (const l of this.floorLoops) if (l.heating) { l.line.material.opacity = 0.55 + 0.35 * Math.sin(t * 2.5); any = true; }
    if (this.fun) any = this.fun.animate(dt, t) || any;
    if (this.camFigures) any = this.camFigures.animate(dt) || any;
    if (this.notes) any = this.notes.animate(dt) || any;
    return any;
  }
}

function daysUntil(state) {
  if (state == null) return null;
  const n = parseFloat(state);
  if (!isNaN(n) && /^-?\d+(\.\d+)?$/.test(String(state).trim())) return Math.round(n);
  const d = new Date(state); if (isNaN(d)) return null;
  const a = new Date(); a.setHours(0, 0, 0, 0); const b = new Date(d); b.setHours(0, 0, 0, 0);
  return Math.round((b - a) / 86400000);
}
function remaining(s) {
  const a = s.attributes || {};
  if (a.device_class === 'timestamp' || /T\d\d:/.test(s.state)) { const d = new Date(s.state); return isNaN(d) ? null : (d - Date.now()) / 60000; }
  const v = parseFloat(s.state); if (isNaN(v)) return null;
  const u = (a.unit_of_measurement || 'min').toLowerCase();
  return u.startsWith('h') ? v * 60 : u.startsWith('s') ? v / 60 : v;
}
const fmtMin = (m) => (m >= 60 ? Math.floor(m / 60) + ' h ' + Math.round(m % 60) + ' min' : Math.round(m) + ' min');

let moonTex = null;
function moonTexture() {
  if (moonTex) return moonTex;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 20, 64, 64, 64); g.addColorStop(0, 'rgba(235,240,255,1)'); g.addColorStop(0.45, 'rgba(220,230,255,0.95)'); g.addColorStop(0.5, 'rgba(200,215,255,0.3)'); g.addColorStop(1, 'rgba(200,215,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  x.fillStyle = 'rgba(160,170,200,0.35)'; for (const [a, b, r] of [[52, 54, 7], [72, 70, 5], [60, 78, 4]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
  moonTex = new THREE.CanvasTexture(c); moonTex.colorSpace = THREE.SRGBColorSpace; return moonTex;
}

export { daysUntil, remaining };
