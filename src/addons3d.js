// 3D side of the extension modules: weather, energy flow, holograms, live screens, info tags,
// underfloor heating, motion pins. Driven by HouseScene (build / update / animate).
import * as THREE from 'three';
import { glowTexture } from './furniture3d.js';
import { domainOf, isOn, formatState, roomEntities } from './logic.js';
import { planBounds, polyLabelPoint, bounds, pointInPoly } from './model.js';
import { Fun } from './fun3d.js';
import { tr } from './i18n.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const APP_COLORS = { netflix: '#e50914', youtube: '#ff0000', 'disney': '#113ccf', prime: '#00a8e1', spotify: '#1db954', ard: '#0a3c78', zdf: '#fa7d19', plex: '#e5a00d', twitch: '#9146ff', 'apple tv': '#cccccc', magenta: '#e20074', joyn: '#ff2e5b', 'waipu': '#00e5ff' };

export const MODULES = {
  cockpit: { name: 'Kamera-Cockpit', icon: '🎥', desc: 'Durch Kameras schauen, Kamerawand, Bewegungsspur und Live-Regie' },
  weather: { name: 'Wetter draußen', icon: '🌦', desc: 'Regen, Schnee, Nebel, Wolken, Gewitter, Sonne und Mond ums Haus' },
  screens: { name: 'Live-Bildschirme', icon: '🖥', desc: 'Cover und App-Farben auf Fernsehern, Kamerabilder auf Bildschirmen' },
  energy: { name: 'Energie Pro', icon: '⚡', desc: 'Energie fließt durch leuchtende Kabel, Tageskurven als Hologramm, Autarkie' },
  sound: { name: 'Sound & Kino', icon: '🎵', desc: 'Lautsprecher pulsieren, Now-Playing-Karten, Sender und Playlists' },
  car: { name: 'Auto Pro', icon: '🚗', desc: 'Ladestand, Reichweite, Schloss und Klima am Auto' },
  timetravel: { name: 'Zeitreise', icon: '⏪', desc: 'Die letzten 24 Stunden oder 7 Tage abspielen, „Während du weg warst“' },
  household: { name: 'Haushalt Pro', icon: '🧺', desc: 'Mülltermine, Post im Briefkasten, durstige Pflanzen, Restlaufzeiten' },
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
    hs.labelLayer.appendChild(this.el);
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
    if (this.enabled('heat')) this._buildFloorLoops();
    this._buildTags();
    if (this.enabled('energy')) this._buildEnergy();
    this.pinGroup = new THREE.Group(); this.group.add(this.pinGroup);
    this.fun = this.fun || new Fun(this, Tag);
    this.fun.build(this.group);
  }

  _mk(parent, pos) { const t = new Tag(parent, pos, this.sc.mats); this.tags.push(t); return t; }

  _buildTags() {
    const sc = this.sc;
    for (const d of sc.dyn) {
      if (d.kind === 'furniture') {
        const f = d.f, k = f.kind, top = V3(0, (f.h || 1) + 0.45, 0);
        const holoAt = d.parts.holo ? d.parts.holo.clone() : top;
        if (this.enabled('car') && k === 'car') d.tagCar = this._mk(d.group, V3(0, f.h + 0.8, 0));
        if (this.enabled('household') && (k === 'bin' || k === 'mailbox' || k === 'plant' || f.timeEntity)) d.tagHouse = this._mk(d.group, holoAt);
        if (this.enabled('heat') && (k === 'heatpump' || k === 'hot_water_tank')) d.tagHeat = this._mk(d.group, holoAt);
        if (this.enabled('sound') && ['tv', 'speaker', 'soundbar', 'smart_speaker'].includes(k) && domainOf(f.entity) === 'media_player') d.tagSound = this._mk(d.group, V3(0, f.h + 0.5, 0));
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
    const n = this.sc.quality === 'low' ? 600 : 2200;
    const rpos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) { const x = cx + (Math.random() - 0.5) * 50, y = Math.random() * 22, z = cz + (Math.random() - 0.5) * 50; rpos.set([x, y, z, x + 0.05, y - 0.45, z], i * 6); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rpos, 3));
    W.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#9fd8ff', transparent: true, opacity: 0.45 })); this.sc.mats.push(W.rain.material);
    W.rain.visible = false; W.rain.raycast = () => {}; W.group.add(W.rain);
    const spos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) spos.set([cx + (Math.random() - 0.5) * 50, Math.random() * 22, cz + (Math.random() - 0.5) * 50], i * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(spos, 3));
    W.snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 0.09, transparent: true, opacity: 0.9, depthWrite: false })); this.sc.mats.push(W.snow.material);
    W.snow.visible = false; W.snow.raycast = () => {}; W.group.add(W.snow);
    W.clouds = [];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.SpriteMaterial({ map: glowTexture(), color: '#cfd8e6', transparent: true, opacity: 0, depthWrite: false }); this.sc.mats.push(m);
      const sp = new THREE.Sprite(m); sp.scale.set(14 + Math.random() * 10, 5 + Math.random() * 3, 1);
      sp.position.set(cx + (Math.random() - 0.5) * 60, 16 + Math.random() * 6, cz + (Math.random() - 0.5) * 60); sp.raycast = () => {};
      W.group.add(sp); W.clouds.push(sp);
    }
    const mm = new THREE.SpriteMaterial({ map: moonTexture(), transparent: true, depthWrite: false }); this.sc.mats.push(mm);
    W.moon = new THREE.Sprite(mm); W.moon.scale.setScalar(2.4); W.moon.visible = false; W.moon.raycast = () => {}; W.group.add(W.moon);
    W.flash = 0; W.next = 3;
    this.weather = W;
  }

  _updateWeather() {
    const W = this.weather; if (!W) return;
    const c = this.sc.client; const cfg = this.cfg.weather || {};
    const ent = cfg.entity || Object.keys(c.states).find((e) => e.startsWith('weather.'));
    const w = ent && c.states[ent]; const st = w ? w.state : 'sunny';
    W.kind = st;
    W.rain.visible = cfg.rain !== false && ['rainy', 'pouring', 'lightning-rainy', 'snowy-rainy', 'hail'].includes(st);
    W.rainSpeed = st === 'pouring' ? 26 : 16;
    W.snow.visible = cfg.snow !== false && ['snowy', 'snowy-rainy'].includes(st) && !this.sc.style.snow;
    W.lightning = cfg.lightning !== false && ['lightning', 'lightning-rainy'].includes(st);
    const cloudy0 = { cloudy: 0.55, partlycloudy: 0.3, rainy: 0.6, pouring: 0.7, 'lightning-rainy': 0.75, lightning: 0.7, snowy: 0.5, fog: 0.4, windy: 0.25, 'snowy-rainy': 0.6, hail: 0.6 }[st] || 0;
    const dark = !this.sc.style.solid;
    const cloudy = cfg.clouds === false ? 0 : cloudy0;
    for (const cl of W.clouds) { cl.material.opacity = cloudy * (dark ? 0.35 : 0.8); cl.material.color.set(dark ? '#5a5f8a' : st === 'pouring' || W.lightning ? '#8b93a3' : '#e8edf5'); }
    W.wind = st === 'windy' ? 3 : 0.6;
    if (this.sc.scene.fog) {
      const fog = st === 'fog' && cfg.fog !== false ? [6, 45] : cloudy > 0.5 ? [35, 160] : [60, 220];
      this.sc.scene.fog.near = fog[0]; this.sc.scene.fog.far = fog[1];
    }
    const sun = c.states['sun.sun'];
    const night = sun ? sun.state === 'below_horizon' : false;
    W.moon.visible = cfg.sky !== false && night && cloudy < 0.6 && this.sc.view.mode === 'house';
    if (W.moon.visible) {
      const az = ((sun.attributes.azimuth ?? 0) + 180) % 360; // the moon sits roughly opposite the sun
      const dir = this.sc._sunDir(az, 35); W.moon.position.set(W.cx, 0, W.cz).addScaledVector(dir, (this.sc.sunR || 14) * 1.1);
    }
    W.active = W.rain.visible || W.snow.visible || W.lightning || cloudy > 0;
  }

  _animWeather(dt, t) {
    const W = this.weather; if (!W || !W.active) return false;
    if (W.rain.visible) {
      const p = W.rain.geometry.attributes.position; const sp = W.rainSpeed * dt;
      for (let i = 0; i < p.count; i += 2) { let y = p.getY(i) - sp; if (y < 0) y += 22; p.setY(i, y); p.setY(i + 1, y - 0.45); }
      p.needsUpdate = true;
    }
    if (W.snow.visible) {
      const p = W.snow.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) { let y = p.getY(i) - dt * 1.1; if (y < 0) y = 20 + Math.random() * 2; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.2 * W.wind); }
      p.needsUpdate = true;
    }
    for (const cl of W.clouds) { cl.position.x += dt * W.wind; if (cl.position.x > W.cx + 35) cl.position.x = W.cx - 35; }
    if (W.lightning) {
      W.next -= dt;
      if (W.next < 0) { W.flash = 0.35; W.next = 2 + Math.random() * 7; }
      if (W.flash > 0) { W.flash -= dt; const k = W.flash > 0 && Math.sin(W.flash * 60) > 0 ? 3.5 : 0; if (this.sc.hemi) this.sc.hemi.intensity = this.sc.style.ambient + k; }
      else if (this.sc.hemi) this.sc.hemi.intensity = this.sc.style.ambient * (this.sc.style.solid ? 1.1 : 0.8);
    }
    return true;
  }

  // ------------------------------------------------------------------ energy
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
    const pv = v(e.pv), grid = v(e.grid), bat = v(e.battery), wb = v(e.wallbox);
    const home = e.home ? v(e.home) : Math.max(0, pv + grid - bat);
    const flows = { pv: pv, house: Math.max(0, pv - bat), battery: bat, grid: grid, wallbox: wb };
    for (const cb of this.cables) {
      cb.flow = flows[cb.name] || 0;
      const on = Math.abs(cb.flow) > 15;
      cb.tube.material.opacity = on ? 0.45 : 0.08;
      cb.speed = on ? Math.min(1.2, 0.15 + Math.abs(cb.flow) / 4000) * Math.sign(cb.flow) : 0;
      for (const p of cb.pulses) p.sp.visible = on;
    }
    this.energyNow = { pv, grid, bat, home, wb };
    for (const k in this.holo || {}) {
      const h = this.holo[k]; const pts = this.history[h.entity];
      h.tag.set([h.title, formatState(c, h.entity)], h.color, pts && pts.length > 1 ? { points: pts, key: pts.length + ':' + pts[pts.length - 1][1], unit: h.unit } : null);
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

  _updateScreen(d, so) {
    const scr = d.parts.screen; if (!scr) return;
    const c = this.sc.client, f = d.f;
    let tex = null, tint = null;
    if (f.screenCamera && c.states[f.screenCamera] && c.states[f.screenCamera].attributes.entity_picture) tex = this._screenTexture(c.imageUrl(c.states[f.screenCamera].attributes.entity_picture), 10000);
    else if (so && so.state === 'playing') {
      const a = so.attributes;
      if (a.entity_picture) tex = this._screenTexture(c.imageUrl(a.entity_picture));
      const app = (a.app_name || a.source || '').toLowerCase();
      for (const k in APP_COLORS) if (app.includes(k)) tint = APP_COLORS[k];
    }
    if (tex !== scr.material.emissiveMap) { scr.material.emissiveMap = tex; scr.material.map = tex; scr.material.needsUpdate = true; }
    if (tex) { scr.material.emissive.set('#ffffff'); scr.material.emissiveIntensity = 0.9; d.playing = false; }
    else if (tint) { scr.material.emissive.set(tint); d.playing = false; scr.material.emissiveIntensity = 1.2; }
  }

  // ------------------------------------------------------------------ per state update
  update() {
    const sc = this.sc, c = sc.client; if (!c || !this.group) return;
    if (this.enabled('weather')) this._updateWeather();
    if (this.enabled('energy')) this._updateEnergy();
    const cfg = this.cfg;
    for (const d of sc.dyn) {
      if (d.kind !== 'furniture' && !(d.kind === 'device' && d.tagSound)) continue;
      const so = d.kind === 'furniture' && d.f.entity ? c.states[d.f.entity] : d.kind === 'device' ? c.states[d.d.entity] : null;
      if (d.kind === 'furniture' && this.enabled('screens') && d.parts.screen && d.f.kind === 'tv') this._updateScreen(d, so);
      if (d.tagSound) {
        const a = so && so.attributes;
        d.tagSound.set(so && so.state === 'playing' ? ['▶ ' + (a.media_title || a.app_name || 'läuft'), [a.media_artist, a.media_album_name].filter(Boolean).join(' · ') || c.name(so.entity_id)] : null, '#ff3fd8');
      }
      if (d.tagCar) {
        const car = { ...(cfg.car || {}), ...(d.f.car || {}) };
        const L = [];
        const soc = car.soc && c.states[car.soc], rng = car.range && c.states[car.range], lock = car.lock && c.states[car.lock], clim = car.climate && c.states[car.climate], chg = car.charging && c.states[car.charging];
        if (soc) L.push('🔋 ' + formatState(c, car.soc) + (chg && isOn(chg) ? ' ⚡ lädt' : ''));
        if (rng) L.push('🛣 ' + formatState(c, car.range));
        const extra = [lock ? (lock.state === 'locked' ? '🔒 zu' : '🔓 offen') : '', clim && isOn(clim) ? '❄ Klima an' : ''].filter(Boolean).join('  ');
        if (extra) L.push(extra);
        d.tagCar.set(d.group.visible && L.length ? [c.name(d.f.entity) || 'Auto', ...L] : null, chg && isOn(chg) ? '#2bff88' : '#00e5ff');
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
      l.line.material.opacity = heating && this.enabled('heat') ? 0.9 : 0;
      l.heating = heating;
    }
    if (this.enabled('cockpit')) this._watchMotion();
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
    if (!this.enabled('cockpit')) return;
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
    for (const l of this.floorLoops) if (l.heating) { l.line.material.opacity = 0.55 + 0.35 * Math.sin(t * 2.5); any = true; }
    if (this.fun) any = this.fun.animate(dt, t) || any;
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
