// The live 3D house. Plain three.js class, driven by the React view.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { deriveWalls, nearestWall, polyLabelPoint, bounds, sortedFloors, planBounds, pointInPoly, FURNITURE, groundPlate } from './model.js';
import { roomAt, roomLights, lightInfo, roomTint, roomSensor, roomPresence, computeAlerts, heatColor, sunPosition, domainOf, isOn, formatState , roomClimates, heatSummary, captainStatus } from './logic.js';
import { floorColor, shade, styleByKey, FLOORS, PAVINGS, DEFAULT_PAVING } from './styles.js';
import { surfaceTexture } from './surfaces.js';
import { Kit, buildFurniture, glowTexture } from './furniture3d.js';
import { Addons } from './addons3d.js';
import { roofPart, dormerTris, continuedEnds, samePlane } from './roof3d.js';
import { Sky } from './sky3d.js';
import { buildLawn, buildBed, buildHedge } from './garden3d.js';
import { climate as roomClimate, unit as temperatureUnit } from './climate.js';
import { floorSurface } from './tabletFloor.js';
import { gates, moveGates } from './Furniture.js';
import { paint as paintTwin } from './twin.js';
import * as Floors from './Floors.jsx';
import * as Household from './Household.jsx';
import * as Look from './Look.js';
import * as Render from './TwinRender.js';
import * as Weather from './Weather.jsx';
import * as Windows from './Windows.js';

const wallSpec = (st) => ({ color: st.wall, opacity: st.wallOpacity });
const extWallSpec = (st) => ({ color: st.solid ? shade(st.wall, -0.06) : st.wall, opacity: st.solid ? 1 : st.wallOpacity });
const edgeLineSpec = (st) => ({ color: st.edge, opacity: st.edgeOpacity });

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const col = (rgb) => new THREE.Color(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);

// Leistung (1.21): high = everything, medium = "Ausgewogen" (no shadows, lower resolution, lighter smoothing),
// low = "Sparsam" (no post effects, 1:1 pixels, still sky, fewer particles, at most 30 pictures a second).
// The first guess for "Automatisch": a touch tablet is no desktop, even with many cores and a big screen.
export function detectQuality() {
  const mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  const small = Math.min(screen.width, screen.height) < 700;
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  if (mem <= 2 || cores <= 4 || /Silk|KF[A-Z]{2}/.test(navigator.userAgent)) return 'low';
  if (touch) return mem <= 4 ? 'low' : 'medium';
  if (small) return 'medium';
  return 'high';
}
// what "Automatisch" learned on this device (it steps down by itself when the picture stutters)
const PERF_AUTO = 'fab3d:perf-auto';
export function learnedQuality() { try { return localStorage.getItem(PERF_AUTO) || ''; } catch (e) { return ''; } }

export class HouseScene {
  constructor(container, handlers = {}) {
    this.container = container;
    this.h = handlers;
    this.quality = 'high';
    this.view = { mode: 'house', floorId: null, roomId: null, site: false };
    this.plans = []; this.activePlanId = null; this.settings = {}; this.style = null; this.client = null;
    this.mats = []; this.pickables = []; this.rooms = new Map(); this.dyn = []; this.labels = [];
    this.anims = new Set(); this.dirty = true; this.alertRooms = new Set();
    this.walk = { on: false, yaw: 0, pitch: 0, keys: {}, input: { x: 0, y: 0 } };
    this.addons = new Addons(this);

    this.scene = new THREE.Scene(); this.scene.userData.hs = this;
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.05, 600);
    this.camera.position.set(14, 16, 22);
    this.root = new THREE.Group(); this.scene.add(this.root);

    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'np-labels';
    this.labelLayer.addEventListener('click', (ev) => {
      const b = ev.target.closest && ev.target.closest('.np-heat, .np-badge.tap'); if (!b) return;
      ev.stopPropagation();
      const r = b.getBoundingClientRect(), pos = { x: r.left + r.width / 2, y: r.bottom };
      if (b.classList.contains('np-heat')) { const plan = this.plans.find((p) => p.id === b.dataset.plan); const room = plan && plan.rooms.find((x) => x.id === b.dataset.room); if (room && this.h.onHeat) this.h.onHeat(roomClimates(this.client, plan, room), pos, room.name); }
      else if (b.dataset.entity && this.h.onHeat) this.h.onHeat([b.dataset.entity], pos, null);
    });
    this.labelLayer.addEventListener('pointerdown', (ev) => { if (ev.target.closest && ev.target.closest('.np-heat, .np-badge.tap')) ev.stopPropagation(); });
    container.appendChild(this.labelLayer);
    this._initRenderer();
    this._bindEvents();
    this._last = performance.now();
    this._loop = this._loop.bind(this);
    this._raf = requestAnimationFrame(this._loop);
  }

  _initRenderer() {
    const q = this.quality;
    if (this.renderer) { this.renderer.domElement.remove(); this.renderer.dispose(); }
    const r = new THREE.WebGLRenderer({ antialias: Look.smooth(q, this.container), powerPreference: q === 'low' ? 'low-power' : 'high-performance', preserveDrawingBuffer: false });
    r.setPixelRatio(Look.sharp(q, this.container)); // by the size of the picture, so phones stay sharp on low levels too
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = q === 'high';
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.className = 'np-canvas';
    this.container.insertBefore(r.domElement, this.labelLayer);
    this.renderer = r;
    if (this.controls) this.controls.dispose();
    const c = new OrbitControls(this.camera, r.domElement);
    c.enableDamping = true; c.dampingFactor = 0.09; c.maxPolarAngle = Math.PI * 0.49; c.minDistance = 1.5; c.maxDistance = 160;
    c.target.set(5, 1, 4);
    c.addEventListener('change', () => { this.dirty = true; this.h.onCamera && this.h.onCamera(); });
    c.addEventListener('start', () => { this._cancelFly(); this._autoFramed = false; this.h.onUserMove && this.h.onUserMove(); });
    this.controls = c;
    this.composer = null;
    if (q !== 'low') {
      const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: r.capabilities && r.capabilities.isWebGL2 === false ? 0 : q === 'medium' ? 2 : 4 });
      const comp = new EffectComposer(r, rt);
      comp.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 1, 0.5, 0.1);
      comp.addPass(this.bloom);
      comp.addPass(new OutputPass());
      this.composer = comp;
    }
    this._resize();
    if (!this._ro) { this._ro = new ResizeObserver(() => this._resize()); this._ro.observe(this.container); }
    this._bindPointer();
  }

  // "Automatisch": while the picture moves, collect the time between pictures; if most of them are slower than about
  // 28 per second, step down one level (high → medium → low), remember it for this device and tell the app (toast).
  // Not under test automation (software rendering there is always slow).
  _watchPerf(now) {
    const prev = this._prevDraw; this._prevDraw = now;
    if (typeof navigator !== 'undefined' && navigator.webdriver) return;
    if (!prev || now - prev > 150 || this.quality === 'low') return;
    const S = this._perfS || (this._perfS = []); S.push(now - prev);
    if (S.length < 120) return;
    const med = [...S].sort((a, b) => a - b)[S.length >> 1]; this._perfS = [];
    if (med < 36 || now - (this._perfT || 0) < 8000) return;
    this._perfT = now;
    const next = this.quality === 'high' ? 'medium' : 'low';
    try { localStorage.setItem(PERF_AUTO, next); } catch (e) {}
    setTimeout(() => {
      this.quality = next; this._initRenderer(); this.rebuild();
      if (this.container && this.container.dataset) this.container.dataset.quality = 'auto:' + next;
      this.container.dispatchEvent(new CustomEvent('fab3d-perf', { bubbles: true, composed: true, detail: { quality: next, fps: Math.round(1000 / med) } }));
    }, 0);
  }

  setQuality(q) {
    this.autoMode = q === 'auto'; this._perfS = [];
    if (q === 'auto') q = learnedQuality() || detectQuality();
    if (this.container && this.container.dataset) this.container.dataset.quality = (this.autoMode ? 'auto:' : '') + q; // for checks
    if (q === this.quality && this.renderer) return;
    this.quality = q;
    this._initRenderer();
    this.rebuild();
    if (this.client) this.updateStates(); // lamps are lit at once, not only with the next message from Home Assistant
  }

  _resize() {
    const w = this.container.clientWidth || 300, h = this.container.clientHeight || 200;
    this.renderer.setPixelRatio(Look.sharp(this.quality, this.container));
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + 'px'; this.renderer.domElement.style.height = h + 'px';
    const before = this.camera.aspect;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    Weather.paint(this, THREE);
    const tablet = this.settings && this.settings.tablet;
    if (this._autoFramed && this.view && (tablet || Math.abs(Math.log(this.camera.aspect / before)) > 0.15)) {
      clearTimeout(this._refit);
      this._refit = setTimeout(() => { if (!this._autoFramed) return; if (this.settings && this.settings.tablet) this._cancelFly(); this.frame(true); }, tablet ? 30 : 150);
    }
    if (this.composer) { this.composer.setSize(w, h); this.composer.setPixelRatio(this.renderer.getPixelRatio()); }
    this.dirty = true;
  }

  // ---------------------------------------------------------------- data in
  setData({ plans, activePlanId, settings, style, client }) {
    const structural = plans !== this.plans || activePlanId !== this.activePlanId || style !== this.style || settings.showLabels !== (this.settings && this.settings.showLabels) || settings.sunPath !== (this.settings && this.settings.sunPath) || settings.roofInHouseView !== (this.settings && this.settings.roofInHouseView) || settings.zoomStyle !== (this.settings && this.settings.zoomStyle) || settings.zoomScope !== (this.settings && this.settings.zoomScope) || ['explode', 'floorCards', 'badges', 'compass', 'modules', 'addon', 'wallMode', 'planOnly', 'background', 'warn', 'showCams', 'realSky', 'groundColor', 'groundMargin'].some((k) => !this.settings || settings[k] !== this.settings[k]);
    this.plans = plans; this.activePlanId = activePlanId; this.settings = settings; this.style = style;
    if (client !== this.client) { this.client = client; }
    if (structural || this._view !== settings.tablet) this.rebuild();
    if (this._view !== settings.tablet) { this._view = settings.tablet; if (this._hasData) this.frame(true); }
    if (this.container && this.container.dataset && style) this.container.dataset.style = style.key; // for checks (tests)
    // a new plan starts empty: as soon as it has rooms, frame them once (otherwise the house sits outside the picture)
    const p = this.activePlan, hasRooms = !!(p && p.rooms && p.rooms.length);
    if (hasRooms && this._hasData && this._framedRoomsOf !== (p && p.id)) { this._framedRoomsOf = p.id; if (this._emptyAtStart) this.frame(true); }
    if (!hasRooms && p) { this._emptyAtStart = true; this._framedRoomsOf = null; }
    this.updateStates();
  }

  _explodeWanted() {
    const p = this.activePlan;
    if (this.settings && this.settings.tablet) return false; // the tablet views show the storeys side by side (Floors.jsx)
    return !!(this.settings && this.settings.explode !== false && this.view.mode === 'house' && !this.view.site && p && p.floors.length > 1);
  }
  _floorRank(plan, floorId) { return sortedFloors(plan).findIndex((f) => f.id === floorId); }
  get explodeGap() { return 2.4; }

  get activePlan() { return this.plans.find((p) => p.id === this.activePlanId) || this.plans[0]; }
  get shownPlans() { return this.view.site ? this.plans : [this.activePlan].filter(Boolean); }

  setView(v, opts = {}) {
    const prev = this.view;
    this.view = { ...this.view, ...v };
    const cutChanged = false;
    if (prev.site !== this.view.site || cutChanged || this._explodeWanted() !== !!this.explode) this.rebuild();
    else this._applyVisibility();
    this.updateStates();
    if (opts.fly !== false) this.frame(opts.instant);
  }

  // ---------------------------------------------------------------- build
  _dispose() {
    this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    for (const m of this.mats) { if (m.map && m.map !== glowTexture()) m.map.dispose(); m.dispose(); }
    this.mats = [];
    this.root.clear();
    for (const ch of [...this.scene.children]) if (ch !== this.root) this.scene.remove(ch);
    this.windowLights = []; this.coloredMats = new Map(); this._capMat = null;
    this.pickables = []; this.rooms.clear(); this.dyn = []; this.floorGroups = new Map(); this.gardenGroups = []; this.roofGroups = [];
    this.labelLayer.innerHTML = ''; this.labels = [];
    this.pointLights = [];
    this.extWalls = []; this.glassMats = new Map(); this._glassKey = '';
  }

  // ---------------------------------------------------------------- glass walls (NextFloor)
  // outer walls between the camera and the rooms are drawn see-through; settings.glassWalls = how opaque
  // they are in % (0 = almost invisible, 100 = as the design draws them). The back walls stay as they are.
  _glassOf(m) {
    if (Array.isArray(m)) return m.map((x) => this._glassOf(x));
    let g = this.glassMats.get(m.uuid);
    if (!g) { g = m.clone(); g.transparent = true; g.depthWrite = false; g.userData.baseOpacity = m.opacity; g.opacity = Math.min(m.opacity, this._glassA ?? 0.2); Look.copied(this, m, g); this.glassMats.set(m.uuid, g); this.mats.push(g); }
    return g;
  }
  _updateGlassWalls() {
    const list = this.extWalls; if (!list || !list.length) return;
    const pct = this.settings && this.settings.glassWalls != null ? +this.settings.glassWalls : 20;
    const cam = this.camera.position;
    const key = pct + ':' + cam.x.toFixed(1) + ',' + cam.z.toFixed(1) + ':' + list.length;
    if (key === this._glassKey) return;
    this._glassKey = key;
    const a = Math.max(0, Math.min(1, pct / 100)), v = new THREE.Vector3();
    this._glassA = a;
    for (const g of this.glassMats.values()) g.opacity = Math.min(g.userData.baseOpacity ?? 1, a);
    const glassOn = a < 0.999;
    let n = 0, pieces = 0;
    for (const w of list) {
      w.mesh.getWorldPosition(v);
      const front = glassOn && (cam.x - v.x) * w.out[0] + (cam.z - v.z) * w.out[1] > 0.05;
      if (w.reveal) { w.mesh.visible = front; continue; }
      pieces++;
      const want = front ? (w.glass ? (w.glassMat || (w.glassMat = w.glass())) : this._glassOf(w.base)) : w.base;
      if (w.mesh.material !== want) w.mesh.material = want;
      const casts = !front && this.style.solid;
      if (w.mesh.castShadow !== casts) { w.mesh.castShadow = casts; Look.changed(this); }
      if (front) n++;
    }
    // for checks (tests, debugging): "<percent>:<walls drawn as glass>/<outer wall pieces>"
    if (this.container && this.container.dataset) this.container.dataset.glass = pct + ':' + n + '/' + pieces;
  }

  rebuild() {
    if (!this.style || !this.plans.length) return;
    this._dispose();
    const s = this.style;
    this.explode = this._explodeWanted();
    this.blendables = []; this.kits = new Map(); this.wallMatCache = new Map(); this.blendT = { all: 0, room: 0, focus: null };
    this.styleB = this.settings.zoomStyle && this.settings.zoomStyle !== s.key ? styleByKey(this.settings, this.settings.zoomStyle) : null;
    this.roomScope = !!this.styleB && this.settings.zoomScope !== 'all';
    this.kit = this.kitFor(null);
    // background & fog
    const bgc = document.createElement('canvas'); bgc.width = 2; bgc.height = 256; this._bgCanvas = bgc;
    const bx = bgc.getContext('2d'); const gr = bx.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, s.bg[1]); gr.addColorStop(1, s.bg[0]); bx.fillStyle = gr; bx.fillRect(0, 0, 2, 256);
    const bgt = new THREE.CanvasTexture(bgc); bgt.colorSpace = THREE.SRGBColorSpace;
    if (this.scene.background && this.scene.background.dispose) this.scene.background.dispose();
    this.scene.background = bgt;
    this._paintBackground(0);
    this.scene.fog = new THREE.Fog(s.fog, 60, 220);
    // the real sky behind the house (not with an own background colour)
    if (this.sky) this.sky.dispose();
    this.sky = null;
    if (this._skyWanted()) { this.sky = new Sky(this); this.sky.still = this.quality === 'low'; this.sky.update(); this.sky.draw(true); this.scene.background = this.sky.texture; this._skyT = 0; this._skyTick = 0; }
    this.renderer.toneMapping = s.solid ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
    this.renderer.toneMappingExposure = s.solid ? 1.05 : 1;
    if (this.bloom) { this.bloom.strength = s.bloom; this.bloom.radius = s.bloomRadius; this.bloom.threshold = s.bloomThreshold; }

    // lights
    const tablet = this.settings.tablet, evening = tablet === 'night';
    const hemi = this.hemi = tablet
      ? new THREE.HemisphereLight(evening ? '#b6ceff' : '#e7f2ff', evening ? '#967457' : '#edd5b8', evening ? 0.61 : 1.26)
      : new THREE.HemisphereLight(s.solid ? '#ffffff' : s.edge, s.ground, s.ambient * (s.solid ? 1.1 : 0.8));
    this.scene.add(hemi);
    const amb = this.amb = new THREE.AmbientLight(evening ? '#ffdcb4' : '#ffffff', tablet ? (evening ? 0.13 : 0.32) : s.ambient * 0.5); this.scene.add(amb);
    const sun = new THREE.DirectionalLight(s.warm ? '#fff1dc' : '#ffffff', s.sun);
    this.renderer.shadowMap.type = tablet ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; sun.shadow.radius = tablet ? 3.2 : 1;
    sun.castShadow = (!!s.shadows || evening) && this.quality === 'high';
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    const sc = sun.shadow.camera; sc.left = -25; sc.right = 25; sc.top = 25; sc.bottom = -25; sc.near = 1; sc.far = 120;
    this.scene.add(sun); this.scene.add(sun.target); this.sun = sun;
    const nPL = this.quality === 'high' ? 8 : this.quality === 'medium' ? 4 : 0;
    for (let i = 0; i < nPL; i++) { const pl = new THREE.PointLight('#ffffff', 0, 7, 1.6); pl.visible = false; this.scene.add(pl); this.pointLights.push(pl); }

    // ground
    // the ground plate is as big as the house or flat (1.15): a rounded rectangle around the rooms plus a small margin
    // (Editor → Plan → Aussehen: Rand), with or without the real sky; only the site view of several plans keeps a big ground
    let gR = 150, gx = 0, gz = 0, plate = null;
    if (!this.view.site) {
      // the plot: the rooms plus the garden around them (lawn, terrace, hedge …), so nothing of the garden floats over the sky
      const bs = this.shownPlans.map((p) => { const pts = [...p.rooms.filter((r) => !r.outdoor).flatMap((r) => r.points), ...(p.garden || []).flatMap((g) => g.points || [])]; return bounds(pts); }).filter((b) => isFinite(b.minX));
      if (bs.length) {
        const minX = Math.min(...bs.map((b) => b.minX)), maxX = Math.max(...bs.map((b) => b.maxX)), minY = Math.min(...bs.map((b) => b.minY)), maxY = Math.max(...bs.map((b) => b.maxY));
        gx = (minX + maxX) / 2; gz = (minY + maxY) / 2;
        plate = groundPlate(maxX - minX, maxY - minY, this.settings && this.settings.groundMargin);
        gR = Math.hypot(plate.w, plate.d) / 2;
      }
    }
    const gCol = (st) => (this.settings && this.settings.groundColor) || st.ground; // Editor → Plan → Aussehen: eigene Farbe der Bodenplatte
    let gGeo;
    if (plate) {
      const { w, d, r } = plate, x0 = -w / 2, y0 = -d / 2, sh = new THREE.Shape();
      sh.moveTo(x0 + r, y0); sh.lineTo(x0 + w - r, y0); sh.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r); sh.lineTo(x0 + w, y0 + d - r); sh.quadraticCurveTo(x0 + w, y0 + d, x0 + w - r, y0 + d);
      sh.lineTo(x0 + r, y0 + d); sh.quadraticCurveTo(x0, y0 + d, x0, y0 + d - r); sh.lineTo(x0, y0 + r); sh.quadraticCurveTo(x0, y0, x0 + r, y0);
      gGeo = new THREE.ShapeGeometry(sh, 8);
    } else gGeo = new THREE.CircleGeometry(gR, 64);
    const ground = this.plate = new THREE.Mesh(gGeo, this._reg(new THREE.MeshStandardMaterial({ color: gCol(s), roughness: 1 }), null, (st) => ({ color: gCol(st) })));
    if (plate) ground.userData.plate = plate;
    if (this.container && this.container.dataset) this.container.dataset.ground = plate ? plate.w.toFixed(1) + 'x' + plate.d.toFixed(1) : 'site'; // for checks (card.test)
    this.mats.push(ground.material);
    ground.rotation.x = -Math.PI / 2; ground.position.set(gx, -0.02, gz); ground.receiveShadow = true; this.root.add(ground);
    if (this.shownPlans.some((p) => p.floors.some((f) => f.elevation < -0.5))) { ground.material.transparent = true; ground.material.opacity = 0.45; ground.material.depthWrite = false; ground.renderOrder = -1; }
    if (!s.solid) {
      let grid;
      if (plate) {
        // 1 m lines only on the plate
        const hw = plate.w / 2 - 0.05, hd = plate.d / 2 - 0.05, pts = [];
        for (let x = Math.ceil(-hw); x <= hw; x++) pts.push(x, 0, -hd, x, 0, hd);
        for (let z = Math.ceil(-hd); z <= hd; z++) pts.push(-hw, 0, z, hw, 0, z);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        grid = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: s.grid || s.edge }));
      } else grid = new THREE.GridHelper(120, 120, s.grid || s.edge, s.grid || s.edge);
      grid.material.transparent = true; grid.material.opacity = s.grid ? 0.35 : 0.07; grid.position.set(gx, -0.015, gz); this.mats.push(grid.material);
      this.root.add(grid);
    }

    for (const plan of this.shownPlans) this._buildPlan(plan);
    this._buildFloorCards();
    if (this.settings.sunPath !== false || this.settings.compass !== false) this._buildSunPath();
    if (this.settings.compass !== false) this._buildCompass();
    this._buildBadges();
    Floors.captions(this, THREE);
    // snow falls only when the weather entity says so (Addons.weather) – never because of a design (1.17; „Winterabend“ snowed every night)
    this._applyVisibility();
    this._sunBlend = 0; this.blendT = { all: -1, room: 0, focus: undefined };
    this.root.updateMatrixWorld(true);
    Look.apply(this, THREE); // finish of the tablet views
    this.addons.build();
    this.dirty = true;
  }

  // ---------------------------------------------------------------- zoom style blending
  _reg(mat, room, fn, push = true) {
    if (push) this.mats.push(mat);
    if (!this.styleB) return mat;
    const a = fn(this.style), b = fn(this.styleB);
    if ((a.opacity ?? 1) < 1 || (b.opacity ?? 1) < 1) { mat.transparent = true; }
    this.blendables.push({ mat, room, t: 0, a: { c: new THREE.Color(a.color), o: a.opacity ?? 1 }, b: { c: new THREE.Color(b.color), o: b.opacity ?? 1 } });
    return mat;
  }
  kitFor(roomKey) {
    const k = roomKey || '';
    if (!this.kits.has(k)) {
      const kit = new Kit(this.style, this.mats, this.styleB ? (m, fn) => this._reg(m, roomKey || null, fn, false) : null);
      const tablet = this.settings && this.settings.tablet;
      kit.fine = !!tablet; kit.lines = tablet === 'plan'; kit.detail = this.quality === 'low' ? 0 : 1; // natural shapes in the tablet views
      this.kits.set(k, kit);
    }
    return this.kits.get(k);
  }
  _kitAt(plan, floor, x, y) {
    if (!this.roomScope) return this.kit;
    const r = roomAt(plan, floor.id, x, y);
    return this.kitFor(r ? plan.id + ':' + r.id : null);
  }
  _wallMats(roomKey) {
    const k = roomKey || '';
    if (this.wallMatCache.has(k)) return this.wallMatCache.get(k);
    const s = this.style, blend = !!this.styleB;
    const edgeMat = this._reg(new THREE.LineBasicMaterial({ color: s.edge, transparent: true, opacity: s.edgeOpacity }), roomKey, edgeLineSpec);
    const wallMat = this._reg(new THREE.MeshStandardMaterial({ color: s.wall, transparent: blend || s.wallOpacity < 1, opacity: s.wallOpacity, roughness: 0.9, depthWrite: s.wallOpacity >= 1, side: THREE.DoubleSide }), roomKey, wallSpec);
    const extWallMat = s.solid || blend ? this._reg(new THREE.MeshStandardMaterial({ color: extWallSpec(s).color, transparent: blend || !s.solid, opacity: extWallSpec(s).opacity, roughness: 0.95, side: THREE.DoubleSide }), roomKey, extWallSpec) : wallMat;
    const r = { edgeMat, wallMat, extWallMat };
    wallMat.userData.role = extWallMat.userData.role = 'wall';
    this.wallMatCache.set(k, r);
    return r;
  }
  _coloredWallMat(base, color) {
    this.coloredMats = this.coloredMats || new Map();
    const key = base.uuid + color;
    if (!this.coloredMats.has(key)) {
      const m = base.clone(); m.color.set(color);
      if (!this.style.solid) { m.opacity = Math.max(base.opacity, 0.45); m.emissive = new THREE.Color(color).multiplyScalar(0.08); }
      this.mats.push(m); this.coloredMats.set(key, m);
    }
    return this.coloredMats.get(key);
  }
  // which room the camera looks at and how close it is -> blend factor
  _updateBlend() {
    if (!this.styleB) return;
    const st = this.settings, near = st.zoomNear || 4, far = Math.max(near + 1, st.zoomFar || 11);
    const dist = this.camera.position.distanceTo(this.controls.target);
    let t = Math.max(0, Math.min(1, (far - dist) / (far - near)));
    t = t * t * (3 - 2 * t);
    if (this.walk.on) t = 1;
    let focus = null;
    if (this.roomScope) {
      if (this.view.mode === 'room' && this.view.roomId) focus = this.activePlan.id + ':' + this.view.roomId;
      else {
        const tg = this.controls.target;
        for (const e of this.rooms.values()) {
          if (!this._floorVisible(e.plan.id, e.floor.id)) continue;
          if (tg.y < e.floor.elevation - 0.6 || tg.y > e.floor.elevation + (e.floor.height || 2.6) + 0.6) continue;
          if (pointInPoly([tg.x, tg.z], e.room.points)) { focus = e.key; break; }
        }
      }
    }
    const bt = this.blendT;
    if (Math.abs(bt.all - t) < 0.01 && bt.focus === focus) return;
    bt.all = t; bt.focus = focus;
    const tFor = (room) => (this.roomScope ? (room && room === focus ? t : 0) : t);
    for (const b of this.blendables) {
      const k = tFor(b.room);
      if (b.t === k) continue; b.t = k;
      b.mat.color.copy(b.a.c).lerp(b.b.c, k); b.mat.opacity = b.a.o + (b.b.o - b.a.o) * k;
      b.mat.depthWrite = b.mat.opacity > 0.98;
    }
    for (const e of this.rooms.values()) if (e.baseB) e.base.copy(e.baseA).lerp(e.baseB, tFor(e.key));
    if (!this.roomScope) {
      const A = this.style, B = this.styleB, L = (x, y) => x + (y - x) * t;
      if (this.bloom) { this.bloom.strength = L(A.bloom, B.bloom); this.bloom.radius = L(A.bloomRadius, B.bloomRadius); this.bloom.threshold = L(A.bloomThreshold, B.bloomThreshold); }
      this.renderer.toneMapping = (t > 0.5 ? B : A).solid ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
      if (this.hemi) this.hemi.intensity = L(A.ambient * (A.solid ? 1.1 : 0.8), B.ambient * (B.solid ? 1.1 : 0.8));
      if (this.amb) this.amb.intensity = L(A.ambient, B.ambient) * 0.5;
      if (this.scene.fog) this.scene.fog.color.set(A.fog).lerp(new THREE.Color(B.fog), t);
      this._paintBackground(t);
      this._sunBlend = t;
    }
    this.updateStates();
  }
  _skyWanted() { const bg = (this.settings && this.settings.background) || {}; return !!(this.settings && this.settings.realSky !== false && bg.mode !== 'color' && bg.mode !== 'gradient'); }
  _paintBackground(t) {
    const A = this.style, B = this.styleB;
    if (!this._bgCanvas) return;
    const bgS = (this.settings && this.settings.background) || {};
    const c0 = new THREE.Color(bgS.mode === 'color' ? bgS.color || '#20242c' : bgS.mode === 'gradient' ? bgS.color2 || '#20242c' : A.bg[0]);
    const c1 = new THREE.Color(bgS.mode === 'color' ? bgS.color || '#20242c' : bgS.mode === 'gradient' ? bgS.color || '#4a5468' : A.bg[1]);
    if (bgS.mode === 'color' || bgS.mode === 'gradient') { t = 0; }
    if (B) { c0.lerp(new THREE.Color(B.bg[0]), t); c1.lerp(new THREE.Color(B.bg[1]), t); }
    try {
      const bx = this._bgCanvas.getContext('2d'); const gr = bx.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, '#' + c1.getHexString()); gr.addColorStop(1, '#' + c0.getHexString()); bx.fillStyle = gr; bx.fillRect(0, 0, 2, 256);
    } catch (e) { return; }
    if (this.scene.background) this.scene.background.needsUpdate = true;
    if (this._weather) this._weather.key = '';
    Weather.paint(this, THREE);
  }

  _planGroup(plan) {
    const g = new THREE.Group();
    if (this.view.site) { g.position.set(plan.site.x || 0, 0, plan.site.y || 0); g.rotation.y = -(plan.site.rot || 0) * Math.PI / 180; }
    this.root.add(g);
    return g;
  }

  _buildPlan(plan) {
    const s = this.style, kit = this.kit;
    const pg = this._planGroup(plan);
    const floors = sortedFloors(plan);
    const minLevel = floors.length ? floors[0].level : 0;
    const { edgeMat, extWallMat } = this._wallMats(null);
    const glassMat = kit.mat('glass');
    const cut = this.settings.wallMode === 'cut';

    for (const floor of floors) {
      const fg = new THREE.Group(); fg.position.y = floor.elevation + (this.explode ? this._floorRank(plan, floor.id) * this.explodeGap : 0); pg.add(fg);
      this.floorGroups.set(plan.id + ':' + floor.id, fg);
      fg.userData = { planId: plan.id, floorId: floor.id, level: floor.level };
      const H = floor.height || 2.6;
      // rooms (floors + slabs)
      for (const room of plan.rooms.filter((r) => r.floorId === floor.id)) {
        if (room.points.length < 3) continue;
        const shape = new THREE.Shape(room.points.map((p) => new THREE.Vector2(p[0], -p[1])));
        for (const vd of plan.voids || []) {
          if (vd.floorId !== floor.id || vd.points.length < 3) continue;
          const c = polyLabelPoint(vd.points);
          if (pointInPoly(c, room.points)) shape.holes.push(new THREE.Path(vd.points.map((p) => new THREE.Vector2(p[0], -p[1]))));
        }
        const geo = new THREE.ShapeGeometry(shape); geo.rotateX(-Math.PI / 2);
        const base = new THREE.Color(room.color || floorColor(this.settings.tablet === 'night' ? { ...s, ambient: 0.5 } : s, room.floorMat));
        const baseA = base.clone(), baseB = this.styleB ? new THREE.Color(room.color || floorColor(this.styleB, room.floorMat)) : null;
        // 1.20: the floor shows its structure (planks, parquet, tiles …) in natural designs; the colour tints it
        const fl = s.floorMat ? FLOORS[room.floorMat || 'wood'] : null, rawTex = fl ? surfaceTexture(fl, room.floorRot || 0) : null;
        const ftex = this.settings.tablet ? floorSurface(THREE, plan, room, fl, this.quality, rawTex) : rawTex;
        const mat = new THREE.MeshStandardMaterial({ color: base.clone(), map: ftex, bumpMap: ftex, bumpScale: ftex ? (this.settings.tablet ? 0.035 : 0.9) : 1, emissive: new THREE.Color(0, 0, 0), roughness: fl ? fl.rough : 0.85, transparent: s.floorOpacity < 1, opacity: s.floorOpacity, polygonOffset: true, polygonOffsetFactor: -1 });
        this.mats.push(mat);
        const mesh = new THREE.Mesh(geo, mat); mesh.position.y = 0.012; mesh.receiveShadow = true;
        mesh.userData = { type: 'room', planId: plan.id, roomId: room.id, floorId: floor.id };
        fg.add(mesh); this.pickables.push(mesh);
        if (!room.outdoor && (s.solid || floor.level > minLevel)) {
          const slab = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false }).rotateX(-Math.PI / 2), extWallMat);
          slab.position.y = -0.19; slab.receiveShadow = slab.castShadow = s.solid; fg.add(slab);
        }
        const outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(room.points.map((p) => V3(p[0], 0.03, p[1]))), new THREE.LineBasicMaterial({ color: s.edge, transparent: true, opacity: s.solid ? 0 : 0.5 }));
        this.mats.push(outline.material); outline.raycast = () => {}; fg.add(outline);
        const lp = polyLabelPoint(room.points);
        const entry = { plan, room, floor, mesh, mat, base, baseA, baseB, outline, lp, pulse: 0, key: plan.id + ':' + room.id };
        if (this.styleB) { mat.transparent = true; this.roomBlend = true; }
        this.rooms.set(plan.id + ':' + room.id, entry);
        if (this.settings.showLabels !== false) entry.label = this._label('np-room-label', V3(lp[0], 0.15, lp[1]), fg);
        // presence figure
        const fig = new THREE.Group(); fig.position.set(lp[0] + 0.5, 0, lp[1] + 0.3); fig.visible = false;
        const figMat = new THREE.MeshStandardMaterial({ color: '#000', emissive: new THREE.Color(s.solid ? '#ff9f43' : s.edge), emissiveIntensity: s.solid ? 0.8 : 1.4, transparent: true, opacity: 0.85 }); this.mats.push(figMat);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 1.1, 12), figMat); body.position.y = 0.55; fig.add(body);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), figMat); head.position.y = 1.32; fig.add(head);
        fg.add(fig); entry.figure = fig;
      }
      // walls with openings
      const walls = deriveWalls(plan, floor.id);
      const openings = plan.openings.filter((o) => o.floorId === floor.id);
      const onWall = new Map();
      for (const o of openings) {
        const nw = nearestWall([o.x, o.y], walls, 0.45);
        if (!nw) continue;
        const L = Math.hypot(nw.wall.b[0] - nw.wall.a[0], nw.wall.b[1] - nw.wall.a[1]);
        if (!onWall.has(nw.wall)) onWall.set(nw.wall, []);
        onWall.get(nw.wall).push({ o, u: nw.t * L });
      }
      // sloping ceilings (Dachschrägen): the wall on the slope side is only knee-high
      const slopes = plan.rooms.filter((r) => r.floorId === floor.id && r.slope && r.points[r.slope.edge || 0]).map((r) => {
        const i = r.slope.edge || 0, a = r.points[i], b = r.points[(i + 1) % r.points.length];
        return { r, a, b, knee: r.slope.knee ?? 1.0, angle: ((r.slope.angle ?? 40) * Math.PI) / 180 };
      });
      const onSlope = (w) => slopes.find((sl) => distToSegPt(w.a, sl.a, sl.b) < 0.05 && distToSegPt(w.b, sl.a, sl.b) < 0.05);
      for (const sl of slopes) this._buildSlopeCeiling(fg, sl, H);
      for (const w of walls) {
        const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
        const slw = onSlope(w);
        if (L < 0.02 || w.open) continue;
        if (w.free && w.heightEnd != null && Math.abs((w.heightEnd || 0) - (w.height || H)) > 0.02 && !cut) { this._buildSlopedWall(fg, plan, w, L, H); continue; }
        const ang = Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
        const wh = Math.min(slw ? slw.knee : w.height || H, cut ? 1.15 : H);
        const t = w.thickness;
        const ops = (onWall.get(w) || []).sort((a, b) => a.u - b.u);
        const pieces = [];
        let u = 0, afterOpening = false;
        const reveals = []; // [u, sill, top] – the reveal between sill and lintel, drawn on its own in see-through walls
        // pieces: [a0, a1, y0, y1, hide start face, hide end face] – faces that touch an opening vanish when the wall is see-through
        for (const { o, u: c } of ops) {
          const u0 = Math.max(0, c - o.width / 2), u1 = Math.min(L, c + o.width / 2);
          if (u0 > u) pieces.push([u, u0, 0, wh, afterOpening, true]);
          const sill = o.sill || 0, top = Math.min(H, sill + o.height);
          if (sill > 0) pieces.push([u0, u1, 0, Math.min(sill, wh), true, true]);
          if (top < wh) pieces.push([u0, u1, top, wh, true, true]);
          if (Math.min(top, wh) > sill) { if (u0 > 0) reveals.push([u0, sill, Math.min(top, wh)]); if (u1 < L) reveals.push([u1, sill, Math.min(top, wh)]); }
          u = Math.max(u, u1); afterOpening = true;
        }
        if (u < L) pieces.push([u, L, 0, wh, afterOpening, false]);
        const ext = t * (w.exterior ? 0.5 : 0.5);
        // which side of an outer wall is outside: the side whose test point lies in no room of this floor
        let out = null;
        if (w.exterior) {
          const nx = -Math.sin(ang), nz = Math.cos(ang), mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2, d = t / 2 + 0.15;
          const inRoom = (x, z) => plan.rooms.some((r) => r.floorId === floor.id && !r.outdoor && r.points.length >= 3 && pointInPoly([x, z], r.points));
          out = inRoom(mx + nx * d, mz + nz * d) ? [-nx, -nz] : [nx, nz];
        }
        for (const [a0, a1, y0, y1, hideStart, hideEnd] of pieces) {
          if (a1 - a0 < 0.005 || y1 - y0 < 0.005) continue;
          // extend wall ends by half a thickness so corners close
          const e0 = a0 === 0 ? ext : 0, e1 = a1 === L ? ext : 0;
          const len = a1 - a0 + e0 + e1;
          const geo = new THREE.BoxGeometry(len, y1 - y0, t);
          const wm = this._wallMats(this.roomScope && w.rooms[0] ? plan.id + ':' + w.rooms[0] : null);
          const wallColor = w.exterior ? plan.facade : (w.rooms.map((id) => plan.rooms.find((r) => r.id === id)).find((r) => r && r.wallColor) || {}).wallColor;
          let wmat = wallColor ? this._coloredWallMat(w.exterior ? wm.extWallMat : wm.wallMat, wallColor) : w.exterior ? wm.extWallMat : wm.wallMat;
          // dark wall tops like an architect's plan (box faces: +x,-x,+y,-y,+z,-z)
          if (s.wallCap && Math.abs(y1 - wh) < 0.01) {
            const cap = Look.cut(this, s);
            if (!this._capMat || this._capMat.userData.color !== cap) { this._capMat = new THREE.MeshStandardMaterial({ color: cap, roughness: 0.9 }); this._capMat.userData.color = cap; this.mats.push(this._capMat); }
            wmat = [wmat, wmat, this._capMat, wmat, wmat, wmat];
          }
          const m = new THREE.Mesh(geo, wmat);
          const mid = (a0 - e0 + a1 + e1) / 2;
          m.position.set(w.a[0] + Math.cos(ang) * mid, y0 + (y1 - y0) / 2, w.a[1] + Math.sin(ang) * mid);
          m.rotation.y = -ang;
          m.castShadow = m.receiveShadow = s.solid;
          const el = new THREE.LineSegments(new THREE.EdgesGeometry(geo), wm.edgeMat); el.raycast = () => {};
          if (!Look.skirting(this, THREE, fg, m, len, y1 - y0, y0, t, out)) m.add(el);
          m.raycast = () => {};
          fg.add(m);
          if (out) {
            // see-through: the faces beside an opening (box faces +x = end, -x = start) are left out
            const glass = (hideStart || hideEnd) ? () => {
              const arr = this._glassOf(Array.isArray(m.userData.base) ? m.userData.base : Array(6).fill(m.userData.base));
              const hid = this._hiddenMat || (this._hiddenMat = new THREE.MeshBasicMaterial({ visible: false }));
              return arr.map((x, i) => ((i === 0 && hideEnd) || (i === 1 && hideStart) ? hid : x));
            } : null;
            m.userData.base = m.material;
            this.extWalls.push({ mesh: m, base: m.material, out, glass });
          }
        }
        if (out && reveals.length) {
          // the reveals of the openings, only between sill and lintel; shown while the wall is see-through
          const wm = this._wallMats(this.roomScope && w.rooms[0] ? plan.id + ':' + w.rooms[0] : null);
          const base = plan.facade ? this._coloredWallMat(wm.extWallMat, plan.facade) : wm.extWallMat;
          for (const [ru, y0, y1] of reveals) {
            const geo = new THREE.PlaneGeometry(t, y1 - y0).rotateY(Math.PI / 2);
            let rm = this.glassMats.get(base.uuid + ':reveal');
            if (!rm) { rm = this._glassOf(base).clone(); rm.side = THREE.DoubleSide; rm.userData.baseOpacity = base.opacity; this.glassMats.set(base.uuid + ':reveal', rm); this.mats.push(rm); }
            const m = new THREE.Mesh(geo, rm);
            m.position.set(w.a[0] + Math.cos(ang) * ru, y0 + (y1 - y0) / 2, w.a[1] + Math.sin(ang) * ru);
            m.rotation.y = -ang; m.visible = false; m.raycast = () => {};
            fg.add(m);
            this.extWalls.push({ mesh: m, base: m.material, out, reveal: true });
          }
        }
        // cap line at wall top for the neon look
        if (!s.solid) {
          const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(w.a[0], wh + 0.002, w.a[1]), V3(w.b[0], wh + 0.002, w.b[1])]), edgeMat);
          fg.add(line);
        }
      }
      // openings: doors, windows, covers
      for (const [w, list] of onWall) for (const { o } of list) this._buildOpening(fg, plan, floor, o, glassMat, cut, w.thickness || 0.1);
      this._buildWindowLights(fg, plan, floor, [...onWall.values()].flat().map((x) => x.o));
      // devices
      for (const d of plan.devices.filter((x) => x.floorId === floor.id)) this._buildDevice(fg, plan, floor, d);
      // furniture
      for (const f of plan.furniture.filter((x) => x.floorId === floor.id && !(this.settings.planOnly && !x.entity))) this._buildFurniture(fg, plan, floor, f);
      // garden on the lowest floor
      if (this.settings.tablet ? floor === Floors.ground(floors) : floor.level === minLevel) this._buildGarden(fg, plan);
    }
    this._buildRoof(pg, plan);
  }

  // sunlight patches on the floor behind windows, light carpets outside lit windows at night
  _buildWindowLights(fg, plan, floor, openings) {
    this.windowLights = this.windowLights || [];
    if (this.quality === 'low') return;
    for (const o of openings) {
      if (!['window', 'wide', 'slide', 'glasswall', 'front_side', 'lightwell', 'liftslide', 'slidewin', 'tophung'].includes(o.kind)) continue;
      const u = [Math.cos(o.angle), Math.sin(o.angle)], n = [-u[1], u[0]];
      const inA = roomAt(plan, floor.id, o.x + n[0] * 0.3, o.y + n[1] * 0.3), inB = roomAt(plan, floor.id, o.x - n[0] * 0.3, o.y - n[1] * 0.3);
      if (!!inA === !!inB) continue; // interior window or none
      const room = inA || inB, out = inA ? [-n[0], -n[1]] : n;
      const mk = (color) => {
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
        const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
        this.mats.push(mat); const m = new THREE.Mesh(geo, mat); m.raycast = () => {}; m.frustumCulled = false; m.visible = false; fg.add(m); return m;
      };
      this.windowLights.push({ o, plan, floor, room, u, out, sun: mk('#ffe6a8'), night: mk('#ffb060'), ground: floor.elevation <= 0.5 });
      if (this.settings.tablet) Windows.lightMaps(THREE, this, this.windowLights.at(-1));
    }
  }

  _updateWindowLights(sunAz, sunEl) {
    const c = this.client, s = this.style;
    const weather = Object.values(c.states).find((x) => x.entity_id.startsWith('weather.'));
    const clouds = weather ? ({ cloudy: 0.35, rainy: 0.25, pouring: 0.15, fog: 0.3, snowy: 0.35, partlycloudy: 0.75, 'lightning-rainy': 0.15 }[weather.state] ?? 1) : 1;
    const ds = this._sunDir(sunAz, sunEl);
    const set = (m, pts) => { const a = m.geometry.attributes.position; pts.forEach((p, i) => a.setXYZ(i, p[0], p[1], p[2])); a.needsUpdate = true; m.geometry.computeBoundingSphere(); };
    for (const wl of this.windowLights || []) {
      const { o, u, out } = wl;
      // sun: the light enters when the sun is on the outside of the window
      const facing = ds.x * out[0] + ds.z * out[1];
      const tablet = this.settings.tablet;
      // how far the shutter is open: an unknown position lets no light in
      const aperture = tablet && o.cover ? (Windows.position(c.states[o.cover]) ?? 0) : 1;
      const cover = c.states[o.cover];
      const open = tablet ? aperture : Math.min(1, Math.max(0, (cover?.attributes?.current_position ?? (cover?.state === 'closed' ? 0 : 100)) / 100));
      const sunOn = aperture > 0 && tablet !== 'night' && sunEl > 2 && facing > 0.05 && s.sun > 0 && !(this.settings && this.settings.sunPatches === false);
      wl.sun.visible = sunOn && open > 0;
      if (wl.sun.visible) {
        const corners = [[-1, o.sill || 0], [1, o.sill || 0], [1, (o.sill || 0) + o.height * open], [-1, (o.sill || 0) + o.height * open]].map(([side, h]) => {
          const x = o.x + u[0] * side * o.width / 2, z = o.y + u[1] * side * o.width / 2;
          const t = Math.min(7, Math.max(0, (h - 0.02) / Math.max(0.05, ds.y)));
          return [x - ds.x * t, 0.02, z - ds.z * t];
        });
        if (wl.project) Windows.project(wl, ds, facing, aperture); else set(wl.sun, [corners[0], corners[1], corners[2], corners[3]]);
        wl.sun.material.opacity = Math.sqrt(open) * (wl.project ? Math.min(0.225, 0.07 + sunEl / 210) : Math.min(0.45, 0.12 + sunEl / 60)) * clouds * (s.solid ? 0.9 : 0.5) * Math.min(1, facing * 2);
      }
      // night: light carpet outside, coloured like the room's lights
      const tint = aperture > 0 && (tablet ? tablet === 'night' : sunEl < 3) ? roomTint(c, wl.plan, wl.room) : null;
      wl.night.visible = !!tint && wl.ground && !(this.settings && this.settings.windowGlow === false);
      if (wl.night.visible) {
        const w = o.width * 0.6 + 0.2, L = 1.2 + (o.height || 1.2) * 0.8;
        const p0 = [o.x + out[0] * 0.2, o.y + out[1] * 0.2];
        set(wl.night, [[p0[0] - u[0] * w, 0.025, p0[1] - u[1] * w], [p0[0] + u[0] * w, 0.025, p0[1] + u[1] * w], [p0[0] + u[0] * w * 1.6 + out[0] * L, 0.025, p0[1] + u[1] * w * 1.6 + out[1] * L], [p0[0] - u[0] * w * 1.6 + out[0] * L, 0.025, p0[1] - u[1] * w * 1.6 + out[1] * L]]);
        wl.night.material.color.setRGB(tint.rgb[0] / 255, tint.rgb[1] / 255, tint.rgb[2] / 255);
        wl.night.material.opacity = wl.project ? aperture * tint.strength * 0.68 : open * (0.18 + tint.strength * 0.35);
      }
    }
  }

  // free-standing wall whose top runs from one height to another
  _buildSlopedWall(fg, plan, w, L, H) {
    const h0 = w.height || H, h1 = w.heightEnd, t = w.thickness || 0.1;
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(L, 0); shape.lineTo(L, h1); shape.lineTo(0, h0); shape.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }); geo.translate(0, 0, -t / 2);
    const wm = this._wallMats(null);
    const m = new THREE.Mesh(geo, wm.wallMat); m.position.set(w.a[0], 0, w.a[1]); m.rotation.y = -Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
    m.renderOrder = 1; fg.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), wm.edgeMat); e.position.copy(m.position); e.rotation.copy(m.rotation); fg.add(e);
  }

  _buildSlopeCeiling(fg, sl, H) {
    const { r, a, b, knee, angle } = sl;
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    let nx = -dy / L, ny = dx / L;
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (!pointInPoly([mid[0] + nx * 0.2, mid[1] + ny * 0.2], r.points)) { nx = -nx; ny = -ny; }
    const bb = bounds(r.points);
    const maxDepth = Math.hypot(bb.maxX - bb.minX, bb.maxY - bb.minY);
    const depth = Math.min(maxDepth, Math.max(0.2, (H - knee) / Math.tan(angle)));
    const top = Math.min(H, knee + depth * Math.tan(angle));
    const pts = [V3(a[0], knee, a[1]), V3(b[0], knee, b[1]), V3(b[0] + nx * depth, top, b[1] + ny * depth), V3(a[0] + nx * depth, top, a[1] + ny * depth)];
    const geo = new THREE.BufferGeometry().setFromPoints([pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]]); geo.computeVertexNormals();
    const wm = this._wallMats(this.roomScope ? sl.r.id : null);
    const m = new THREE.Mesh(geo, wm.wallMat); m.raycast = () => {}; m.castShadow = m.receiveShadow = this.style.solid; fg.add(m);
    const el = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), wm.edgeMat); el.raycast = () => {}; fg.add(el);
  }

  _label(cls, pos, parent) {
    const el = document.createElement('div'); el.className = cls; el.style.display = 'none'; this.labelLayer.appendChild(el); this.dirty = true; // placed by the next frame
    const anchor = new THREE.Object3D(); anchor.position.copy(pos); parent.add(anchor);
    const l = { el, anchor, text: '' }; this.labels.push(l); return l;
  }

  // for checks (tests, debugging): how each hinged door stands – an attribute on the 3D view, nothing visible
  _reportDoors() {
    const box = this.container; if (!box || !box.dataset) return;
    const out = [];
    for (const d of this.dyn) if (d.kind === 'opening' && d.pivots) out.push(d.o.id + '=' + (d.cur < 0.05 ? 'closed' : d.cur > d.openRad * 0.9 ? 'open' : 'half'));
    box.dataset.doors = out.join(' ');
  }

  // a tap on a door opens or closes it in the 3D (1.17). A real contact still wins as soon as it reports something new.
  // returns 'open' / 'closed', or null when the opening is no door that swings or slides
  toggleDoor(planId, id) {
    const d = this.dyn.find((x) => x.kind === 'opening' && x.o.id === id && (!planId || x.plan.id === planId) && (x.pivots || x.slide));
    if (!d) return null;
    const full = d.pivots ? d.openRad || 1.35 : 1;
    const open = !(d.target > full * 0.3);
    const so = d.o.entity && this.client ? this.client.states[d.o.entity] : null;
    d.manual = { open, so: so ? so.state : null };
    d.target = open ? full : 0; this.anims.add(d); this.dirty = true;
    return open ? 'open' : 'closed';
  }
  _manualDoor(d, so, full) {
    if (!d.manual) return null;
    if (d.manual.so !== (so ? so.state : null)) { d.manual = null; return null; } // the contact changed: it is right again
    return d.manual.open ? full : 0;
  }

  _buildOpening(fg, plan, floor, o, glassMat, cut, wallT = 0.1) {
    const s = this.style, kit = this.kit;
    const g = new THREE.Group(); g.position.set(o.x, 0, o.y); g.rotation.y = -o.angle; fg.add(g);
    const H = floor.height || 2.6;
    const top = Math.min(H, (o.sill || 0) + o.height);
    const kind = o.kind;
    // the shutter hangs on the outside of the wall
    const exterior = this.settings.tablet && roomAt(plan, floor.id, o.x - 0.25 * Math.sin(o.angle), o.y + 0.25 * Math.cos(o.angle)) ? -1 : 1;
    const dyn = { kind: 'opening', o, plan, cur: 0, target: 0 };
    const frameMat = o.markClosed ? new THREE.LineBasicMaterial({ color: s.edge, transparent: true, opacity: 1 }) : kit.edgeMat(s.edge);
    if (o.markClosed) { this.mats.push(frameMat); dyn.markMat = frameMat; }
    // frame lines
    const fr = [V3(-o.width / 2, o.sill || 0, 0), V3(o.width / 2, o.sill || 0, 0), V3(o.width / 2, top, 0), V3(-o.width / 2, top, 0)];
    const frame = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(fr), frameMat); g.add(frame);
    const pickData = { type: 'opening', planId: plan.id, id: o.id, entity: o.pulse || o.entity || o.cover || o.lock, floorId: floor.id };
    if (kind === 'door' || kind === 'front' || kind === 'double' || kind === 'front_side') {
      const leaves = kind === 'double' ? 2 : 1;
      const side = kind === 'front_side' ? 0.45 : 0;
      if (side) { const left0 = (o.hinge || 'left') === 'left'; kit.box(g, side - 0.04, o.height - 0.04, 0.03, (left0 ? 1 : -1) * (o.width / 2 - side / 2), 0.02, 0, 'glass', { edgeColor: s.edge }); }
      // like NextFloor: a door frame (Zarge) through the wall, a solid leaf with handles on both sides,
      // the leaf turns by the contact sensor and lights up orange while the sensor says "open"
      const front = kind === 'front' || kind === 'front_side';
      const fd = wallT + 0.024, frameCol = s.solid ? '#ece9e2' : '#1f3052';
      const frameMat = new THREE.MeshStandardMaterial({ color: frameCol, roughness: 0.8, emissive: new THREE.Color(s.solid ? '#000000' : '#2a4270'), emissiveIntensity: s.solid ? 0 : 0.35 });
      this.mats.push(frameMat);
      const post = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, fd), frameMat); m.position.set(x, y + h / 2, 0); m.raycast = () => {}; g.add(m); kit.edges(m, s.edge); return m; };
      const postH = Math.min(o.height, cut ? 1.15 : o.height);
      post(0.065, postH + (cut ? 0 : 0.045), -o.width / 2 - 0.0125, 0);
      post(0.065, postH + (cut ? 0 : 0.045), o.width / 2 + 0.0125, 0);
      if (!cut) post(o.width + 0.09, 0.045, 0, o.height);
      const leafCol = s.solid ? (front ? '#2a2e35' : '#f1f0ec') : front ? '#111a30' : '#182c4d';
      const leafMat = new THREE.MeshStandardMaterial({ color: leafCol, roughness: 0.7, emissive: new THREE.Color(s.solid ? '#000000' : front ? '#1c2a47' : '#27406b'), emissiveIntensity: s.solid ? 0 : 0.45 });
      this.mats.push(leafMat); dyn.leafMat = leafMat; dyn.leafCol = leafCol; dyn.leafEmissive = leafMat.emissive.getHex(); dyn.leafEmI = leafMat.emissiveIntensity;
      const handleMat = new THREE.MeshStandardMaterial({ color: '#a3b2dc', metalness: s.solid ? 0.6 : 0, roughness: 0.4, emissive: new THREE.Color(s.solid ? '#000000' : '#7f93c9'), emissiveIntensity: s.solid ? 0 : 0.4 });
      this.mats.push(handleMat);
      const thick = front ? 0.06 : 0.04, swing = o.swing === 'out' ? -1 : 1;
      dyn.pivots = []; dyn.unlockStrips = [];
      for (let i = 0; i < leaves; i++) {
        const lw = (o.width - side) / leaves;
        const left = leaves === 2 ? i === 0 : (o.hinge || 'left') === 'left';
        const sx = left ? 1 : -1;
        const pivot = new THREE.Group(); pivot.position.set(left ? -o.width / 2 : o.width / 2 - side, 0, 0); g.add(pivot);
        const leafH = Math.min(o.height, cut ? 1.15 : o.height) - 0.02;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(lw - 0.04, leafH, thick), leafMat);
        leaf.position.set(sx * lw / 2, 0.01 + leafH / 2, 0); leaf.castShadow = leaf.receiveShadow = true; pivot.add(leaf); kit.edges(leaf, s.edge);
        leaf.userData = pickData; this.pickables.push(leaf);
        // handles on both sides near the free edge, about 1.05 m high
        const hy = Math.min(1.05, leafH * 0.5), hx = sx * (lw - 0.12);
        if (hy < leafH) for (const z of [-1, 1]) {
          const hm = new THREE.Mesh(new THREE.BoxGeometry(0.12, front ? 0.3 : 0.025, 0.025), handleMat);
          hm.position.set(hx - sx * 0.03, hy, z * (thick / 2 + 0.03)); hm.raycast = () => {}; pivot.add(hm);
        }
        // unlocked smart lock: a cyan strip along the free edge (NextFloor)
        if (o.lock) {
          const sm = new THREE.MeshBasicMaterial({ color: '#37e0ff', toneMapped: false }); this.mats.push(sm);
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.016, leafH - 0.12, thick + 0.008), sm);
          st.position.set(sx * (lw - 0.02), 0.07 + (leafH - 0.12) / 2, 0); st.visible = false; st.raycast = () => {}; pivot.add(st); dyn.unlockStrips.push(st);
        }
        pivot.userData.sign = sx * swing;
        dyn.pivots.push(pivot);
      }
      // fully open angle; a door without a contact stands half open (NextFloor), unless drawn closed
      dyn.openRad = ((o.openAngle ?? 86) * Math.PI) / 180;
      dyn.target = dyn.cur = o.entity || o.closed || front ? 0 : dyn.openRad * 0.5;
      for (const p of dyn.pivots) p.rotation.y = p.userData.sign * dyn.cur;
      if (o.lock) {
        const lm = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), kit.mat('emissive', { color: '#2bff88', intensity: 1.5 }).clone());
        this.mats.push(lm.material); lm.position.set((o.hinge || 'left') === 'left' ? o.width / 2 - 0.12 : -o.width / 2 + 0.12, 1.05, 0.1); g.add(lm); dyn.lockMesh = lm;
        lm.userData = { ...pickData, entity: o.lock, part: 'lock' }; this.pickables.push(lm);
      }
    } else if (kind === 'slide' || kind === 'liftslide' || kind === 'slidewin') {
      const pw = o.width / 2, y0 = (o.sill || 0) + 0.02;
      kit.box(g, pw, o.height - 0.04, 0.03, -pw / 2, y0, -0.03, 'glass', { edgeColor: s.edge });
      if (kind === 'liftslide') kit.box(g, o.width, 0.04, 0.12, 0, 0, 0, 'metal', { edges: false }).raycast = () => {};
      const moving = new THREE.Group(); g.add(moving);
      const pane = kit.box(moving, pw, o.height - 0.04, 0.03, pw / 2, y0, 0.03, 'glass', { edgeColor: s.edge });
      pane.userData = pickData; this.pickables.push(pane);
      dyn.slide = moving; dyn.slideW = pw * 0.9;
    } else if (kind === 'garage') {
      const panel = kit.box(g, o.width - 0.04, o.height - 0.02, 0.05, 0, 0, 0, 'white', { edgeColor: s.edge });
      panel.userData = pickData; this.pickables.push(panel);
      dyn.garage = panel; dyn.garageH = o.height;
    } else if (kind === 'glasswall') {
      const pane = kit.box(g, o.width - 0.04, o.height - 0.04, 0.03, 0, 0.02, 0, 'glass', { edgeColor: s.edge });
      pane.userData = pickData; this.pickables.push(pane);
      for (let x = -o.width / 2 + 1; x < o.width / 2 - 0.2; x += 1) kit.box(g, 0.04, o.height - 0.04, 0.05, x, 0.02, 0, 'metal', { edges: false });
    } else if (kind === 'tophung') {
      // hinged at the top, the bottom swings outward
      const hinge = new THREE.Group(); hinge.position.set(0, top - 0.02, 0); g.add(hinge);
      const pane = kit.box(hinge, o.width - 0.04, o.height - 0.04, 0.03, 0, -(o.height - 0.04), 0, 'glass', { edgeColor: s.edge });
      pane.userData = pickData; this.pickables.push(pane);
      dyn.topHung = hinge;
    } else if (kind === 'window' || kind === 'wide' || kind === 'lightwell') {
      if (kind === 'lightwell') {
        // a shaft outside the cellar window reaching up to the ground
        const depth = 0.7, topY = -floor.elevation + 0.05, botY = (o.sill || 0) - 0.2;
        if (topY > botY) {
          const shaft = kit.box(g, o.width + 0.3, topY - botY, depth, 0, botY, -depth / 2 - 0.15, 'dark', { edgeColor: s.edge });
          shaft.material = kit.mat('glass'); shaft.raycast = () => {};
          kit.box(g, o.width + 0.3, 0.03, depth, 0, topY, -depth / 2 - 0.15, 'metal', { edgeColor: '#9fb6d4' }).raycast = () => {};
        }
      }
      const hinge = new THREE.Group(); hinge.position.set(0, o.sill || 0, 0); g.add(hinge);
      const pane = kit.box(hinge, o.width - 0.04, o.height - 0.04, 0.03, 0, 0.02, 0, 'glass', { edgeColor: s.edge });
      pane.userData = pickData; this.pickables.push(pane);
      dyn.sash = hinge; dyn.tilt = o.tilt;
    }
    // blinds / roller shutter
    if (o.cover && kind !== 'garage') {
      const mat = new THREE.MeshStandardMaterial({ color: s.solid ? '#8d939b' : '#3b2a7a', emissive: new THREE.Color(s.solid ? '#000' : '#5a3cff'), emissiveIntensity: s.solid ? 0 : 0.35, transparent: !s.solid, opacity: s.solid ? 1 : 0.7, side: THREE.DoubleSide });
      this.mats.push(mat);
      const bl = new THREE.Mesh(new THREE.PlaneGeometry(o.width, 1), mat);
      bl.position.set(0, top, 0.09); g.add(bl);
      bl.userData = { ...pickData, entity: o.cover }; this.pickables.push(bl);
      dyn.blind = bl; dyn.blindTop = top; dyn.blindH = o.height; dyn.blindCur = 0;
      const box = kit.box(g, o.width + 0.04, 0.16, 0.16, 0, top, exterior * 0.09, 'white', { edgeColor: s.edge });
      box.raycast = () => {};
    }
    if (this.settings.tablet) Windows.build(THREE, this, g, dyn, exterior);
    this.dyn.push(dyn);
  }

  _deviceZ(floor, d) { return d.z != null ? d.z : (d.outdoor ? 0.4 : (floor.height || 2.6) - 0.1); }

  _buildDevice(fg, plan, floor, d) {
    const s = this.style, kit = this._kitAt(plan, floor, d.x, d.y);
    const z = this._deviceZ(floor, d);
    const pick = { type: 'device', planId: plan.id, id: d.id, entity: d.entity, floorId: floor.id };
    const dyn = { kind: 'device', d, plan, floor };
    if (d.kind === 'light') {
      const mat = new THREE.MeshStandardMaterial({ color: '#000', emissive: new THREE.Color('#333'), emissiveIntensity: 1 }); this.mats.push(mat);
      const lamp = d.lamp || (d.pendant ? 'pendant' : 'bulb');
      const H = floor.height || 2.6;
      const g = new THREE.Group(); g.position.set(d.x, 0, d.y); g.rotation.y = -(d.angle || 0); fg.add(g);
      const em = (geo, x, y, zz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, zz); m.userData = pick; g.add(m); this.pickables.push(m); return m; };
      const cord = (y0, y1, x = 0, zz = 0) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(x, y0, zz), V3(x, y1, zz)]), kit.edgeMat(s.edge)); l.raycast = () => {}; g.add(l); };
      let main, lz = z;
      switch (lamp) {
        case 'pendant': cord(z, H); kit.cyl(g, 0.12, 0.28, 0.2, 0, z, 0, 'dark', { edges: true }).raycast = () => {}; main = em(new THREE.SphereGeometry(0.08, 14, 10), 0, z + 0.02, 0); break;
        case 'spot': lz = H - 0.02; main = em(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), 0, lz, 0); kit.cyl(g, 0.08, 0.08, 0.01, 0, lz + 0.005, 0, 'metal').raycast = () => {}; break;
        case 'panel': lz = H - 0.03; main = em(new THREE.BoxGeometry(0.6, 0.02, 0.6), 0, lz, 0); break;
        case 'wall': lz = d.z ?? 1.8; kit.box(g, 0.12, 0.2, 0.06, 0, lz - 0.1, -0.03, 'metal').raycast = () => {}; main = em(new THREE.SphereGeometry(0.07, 12, 8), 0, lz, 0.05); break;
        case 'table': lz = d.z ?? 0.75; kit.cyl(g, 0.08, 0.1, 0.03, 0, lz, 0, 'dark').raycast = () => {}; kit.cyl(g, 0.012, 0.012, 0.3, 0, lz, 0, 'metal').raycast = () => {}; main = em(new THREE.CylinderGeometry(0.1, 0.16, 0.18, 16, 1, true), 0, lz + 0.38, 0); lz += 0.38; break;
        case 'chandelier': {
          cord(z + 0.2, H); kit.cyl(g, 0.05, 0.05, 0.2, 0, z, 0, 'metal').raycast = () => {};
          main = em(new THREE.SphereGeometry(0.06, 10, 8), 0, z, 0);
          for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const r = 0.32; em(new THREE.SphereGeometry(0.05, 10, 8), Math.cos(a) * r, z + 0.05, Math.sin(a) * r); const arm = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(0, z, 0), V3(Math.cos(a) * r, z + 0.05, Math.sin(a) * r)]), kit.edgeMat(s.edge)); g.add(arm); }
          break;
        }
        case 'track': { lz = H - 0.05; const len = d.len || 1.6; kit.box(g, len, 0.04, 0.05, 0, lz, 0, 'dark').raycast = () => {}; main = em(new THREE.CylinderGeometry(0.04, 0.05, 0.12, 12), 0, lz - 0.08, 0); for (const x of [-len / 3, len / 3]) em(new THREE.CylinderGeometry(0.04, 0.05, 0.12, 12), x, lz - 0.08, 0); break; }
        case 'bollard': lz = d.z ?? 0.7; kit.cyl(g, 0.08, 0.09, lz - 0.1, 0, 0, 0, 'dark', { edges: true }).raycast = () => {}; main = em(new THREE.CylinderGeometry(0.075, 0.075, 0.1, 16), 0, lz - 0.05, 0); kit.cyl(g, 0.1, 0.1, 0.03, 0, lz, 0, 'dark').raycast = () => {}; break;
        case 'spike': lz = d.z ?? 0.3; cord(0, lz - 0.05); main = em(new THREE.CylinderGeometry(0.05, 0.03, 0.1, 12), 0, lz, 0); break;
        case 'globe': main = em(new THREE.SphereGeometry(0.2, 18, 14), 0, z - 0.1, 0); cord(z + 0.1, H); break;
        case 'string': {
          const len = d.len || 4, sag = 0.35; lz = d.z ?? 2.2;
          const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24; pts.push(V3(-len / 2 + t * len, lz - Math.sin(t * Math.PI) * sag, 0)); }
          const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), kit.edgeMat('#555')); line.raycast = () => {}; g.add(line);
          for (let i = 1; i < 24; i += 2) main = em(new THREE.SphereGeometry(0.035, 8, 6), pts[i].x, pts[i].y - 0.03, 0);
          lz -= sag * 0.6;
          break;
        }
        default: main = em(new THREE.SphereGeometry(0.1, 16, 12), 0, z, 0);
      }
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
      this.mats.push(sp.material); sp.position.set(d.x, lz, d.y); sp.scale.setScalar(lamp === 'string' ? 2.6 : lamp === 'spike' || lamp === 'bollard' ? 1.2 : 1.6); sp.raycast = () => {}; fg.add(sp);
      Object.assign(dyn, { light: true, bulb: main, mat, sprite: sp, pos: V3(d.x, lz, d.y) });
    } else if (d.kind === 'strip') {
      const len = d.len || 1.5;
      const mat = new THREE.MeshStandardMaterial({ color: '#000', emissive: new THREE.Color('#222'), emissiveIntensity: 1 }); this.mats.push(mat);
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.03, 0.03), mat);
      m.position.set(d.x, z, d.y); m.rotation.y = -(d.angle || 0); m.userData = pick; fg.add(m); this.pickables.push(m);
      Object.assign(dyn, { light: true, bulb: m, mat, pos: m.position, strip: true });
    } else if (d.kind === 'camera') {
      const g = new THREE.Group(); g.position.set(d.x, z, d.y); g.rotation.y = Math.PI / 2 - (d.angle || 0); fg.add(g);
      if (this.settings.showCams === false) g.visible = false;
      const body = kit.box(g, 0.12, 0.1, 0.2, 0, -0.05, 0, 'white', { edgeColor: s.edge }); body.userData = pick; this.pickables.push(body);
      const fov = (d.fov || 90) * Math.PI / 180, range = this._coneRange(plan, floor, d, d.range || 5);
      dyn.coneRange = range;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(Math.tan(fov / 2) * range, range, 24, 1, true), new THREE.MeshBasicMaterial({ color: s.edge, transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }));
      this.mats.push(cone.material);
      // apex at the camera, opening towards local +z, tilted down a little
      cone.rotation.set(0.35 - Math.PI / 2, 0, 0);
      cone.position.set(0, -Math.sin(0.35) * range / 2, Math.cos(0.35) * range / 2);
      cone.raycast = () => {};
      g.add(cone); if (d.cone === false) cone.visible = false;
      Object.assign(dyn, { camera: true, cone });
    } else if (d.kind === 'vacuum') {
      const dock = kit.box(fg, 0.3, 0.12, 0.12, d.x, 0, d.y - 0.2, 'dark'); dock.raycast = () => {};
      const robot = kit.cyl(fg, 0.17, 0.17, 0.09, d.x, 0.01, d.y, 'white', { edges: true, edgeColor: s.edge, seg: 24 });
      robot.userData = pick; this.pickables.push(robot);
      const room = plan.rooms.find((r) => r.floorId === floor.id && pointInPoly([d.x, d.y], r.points));
      Object.assign(dyn, { vacuum: true, robot, home: V3(d.x, robot.position.y, d.y), floorRooms: plan.rooms.filter((r) => r.floorId === floor.id && !r.outdoor), room, t: 0 });
    } else if (d.kind === 'sensor') {
      const puck = kit.cyl(fg, 0.05, 0.05, 0.03, d.x, z - 0.03, d.y, 'white', { edges: true, edgeColor: s.edge });
      puck.userData = pick; this.pickables.push(puck);
      dyn.label = this._label('np-dev-label', V3(d.x, z + 0.25, d.y), fg);
    } else if (d.kind === 'switch' || d.kind === 'media' || d.kind === 'button') {
      const m = d.kind === 'media' ? kit.cyl(fg, 0.1, 0.12, 0.25, d.x, z - 0.12, d.y, 'dark', { edges: true, edgeColor: s.edge })
        : d.kind === 'button' ? new THREE.Mesh(new THREE.OctahedronGeometry(0.12), kit.mat('emissive', { color: s.edge, intensity: 1.2 }))
          : kit.box(fg, 0.09, 0.09, 0.03, d.x, z - 0.045, d.y, 'white', { edgeColor: s.edge });
      if (d.kind === 'button') { m.position.set(d.x, z, d.y); fg.add(m); }
      m.userData = pick; this.pickables.push(m);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshStandardMaterial({ color: '#000', emissive: new THREE.Color('#2bff88'), emissiveIntensity: 0 }));
      this.mats.push(led.material); led.position.set(d.x, z + (d.kind === 'media' ? 0.16 : 0.06), d.y); fg.add(led);
      Object.assign(dyn, { led, mesh: m });
    }
    this.dyn.push(dyn);
  }

  // a camera's view cone ends where the ground drops away by more than 40 cm (a balcony or a terrace above the drive)
  // instead of running down the step: walk along its view and stop where the camera's floor ends
  _coneRange(plan, floor, d, range) {
    if (!floor || (floor.elevation || 0) <= 0.4) return range;
    const a = d.angle || 0, dx = Math.cos(a), dy = Math.sin(a), reach = range * Math.cos(0.35);
    const areas = [...(plan.rooms || []).filter((r) => r.floorId === floor.id).map((r) => r.points), ...(plan.garden || []).filter((g) => g.floorId === floor.id && g.points && g.points.length > 2 && !['fence', 'hedge'].includes(g.kind)).map((g) => g.points)];
    const onFloor = (x, y) => areas.some((pts) => pts && pts.length > 2 && pointInPoly([x, y], pts));
    if (!onFloor(d.x, d.y)) return range;
    for (let t = 0.1; t <= reach; t += 0.1) if (!onFloor(d.x + dx * t, d.y + dy * t)) return Math.max(0.6, t / Math.cos(0.35));
    return range;
  }

  _buildFurniture(fg, plan, floor, f) {
    const def = FURNITURE[f.kind] || {};
    const { group, parts } = Look.whole(this, THREE, buildFurniture(this._kitAt(plan, floor, f.x, f.y), f));
    // ceiling pieces hang 5 mm under the ceiling: flush, their top lay in the floor above and shimmered through it (NeonPlan 3.5.1)
    group.position.set(f.x, f.elev != null ? f.elev : parts.mountTop ? (floor.height || 2.6) - f.h - 0.005 : (def.elev || 0), f.y);
    group.rotation.y = -(f.rot || 0);
    if (f.mirror) group.scale.x = -1;
    fg.add(group);
    // tilt (Neigung, around the object's width axis) and side tilt (Kippen, around its depth axis)
    const tilt = (f.tilt || 0) * Math.PI / 180, roll = (f.roll || 0) * Math.PI / 180;
    if (tilt || roll) {
      const inner = new THREE.Group();
      for (const c of [...(group.children || [])]) inner.add(c);
      const d = f.d || def.d || 1, w = f.w || def.w || 1;
      // the front edge (+z) goes down, the back edge rises – keep the lowest corner on the base
      const isSolar = f.kind === 'solar';
      const base = isSolar && f.elev == null ? (f.standHeight ?? 0.3) : 0;
      inner.rotation.order = 'ZXY'; inner.rotation.x = tilt; inner.rotation.z = roll;
      inner.position.y = base + (d / 2) * Math.abs(Math.sin(tilt)) + (w / 2) * Math.abs(Math.sin(roll));
      group.add(inner);
      if (isSolar && (base > 0 || tilt)) {
        // simple aluminium stand: posts at the front and back edge, a rail along each side
        const kit = this._kitAt(plan, floor, f.x, f.y), sg = new THREE.Group();
        const zF = (d / 2) * Math.cos(tilt), yF = base, yB = base + d * Math.abs(Math.sin(tilt));
        const n = Math.max(2, Math.round(w / 1.2) + 1);
        for (let i = 0; i < n; i++) {
          const x = -w / 2 + 0.08 + (i * (w - 0.16)) / (n - 1);
          if (yF > 0.02) kit.box(sg, 0.04, yF, 0.04, x, 0, tilt >= 0 ? zF : -zF, 'metal', { edges: false });
          kit.box(sg, 0.04, yB, 0.04, x, 0, tilt >= 0 ? -zF : zF, 'metal', { edges: false });
        }
        group.add(sg);
      }
    }
    const dyn = { kind: 'furniture', f, plan, floor, group, parts };
    if (!f.entity) {
      const pick = { type: 'furniture', planId: plan.id, id: f.id, floorId: floor.id, passive: true };
      group.traverse((o) => { if (o.isMesh && !o.userData.type) { o.userData = pick; this.pickables.push(o); } });
    }
    group.userData.moveRoot = { type: 'furniture', planId: plan.id, id: f.id };
    if (f.entity) {
      const pick = { type: 'furniture', planId: plan.id, id: f.id, entity: f.entity, floorId: floor.id };
      group.traverse((o) => { if (o.isMesh && !o.userData.type) { o.userData = pick; this.pickables.push(o); } });
      if (domainOf(f.entity) === 'light') {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
        this.mats.push(sp.material);
        const lp = parts.lightPos ? parts.lightPos.clone() : V3(0, f.h, 0);
        sp.position.copy(lp); sp.scale.setScalar(1.4); sp.raycast = () => {}; group.add(sp);
        dyn.sprite = sp; dyn.light = true; dyn.pos = group.localToWorld(lp.clone());
        dyn.lp = lp;
      }
    }
    this.dyn.push(dyn);
  }

  _buildGarden(fg, plan) {
    const s = this.style, kit = this.kit;
    const gg = new THREE.Group(); fg.add(gg); this.gardenGroups.push(gg);
    const colors = { wild: s.solid ? '#5f7a3a' : '#123d1c', lawn: s.lawn, terrace: s.solid ? '#b9a48a' : s.paving, path: s.paving, driveway: s.paving, bed: s.solid ? '#6b4e36' : '#170d1f', pool: s.water };
    const yOff = { wild: 0.003, lawn: 0.002, terrace: 0.03, path: 0.008, driveway: 0.006, bed: 0.01, pool: 0.012 };
    for (const ga of plan.garden) {
      if (ga.kind === 'fence') {
        const fh = ga.height || 1.1;
        for (let i = 0; i < ga.points.length - 1; i++) {
          const a = ga.points[i], b = ga.points[i + 1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
          const n = Math.max(1, Math.round(L / 2));
          for (let k = 0; k <= n; k++) { const t = k / n; kit.box(gg, 0.08, fh, 0.08, a[0] + (b[0] - a[0]) * t, 0, a[1] + (b[1] - a[1]) * t, 'wood', { edges: false }).raycast = () => {}; }
          for (const y of [0.25, fh - 0.2]) { const rail = kit.box(gg, L, 0.06, 0.04, 0, 0, 0, 'wood', { edgeColor: s.edge }); rail.position.set((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2); rail.rotation.y = -ang; rail.raycast = () => {}; }
        }
        continue;
      }
      if (ga.kind === 'mound' && ga.points.length >= 3) {
        const shape = new THREE.Shape(ga.points.map((p) => new THREE.Vector2(p[0], -p[1])));
        const geo = new THREE.ExtrudeGeometry(shape, { depth: ga.height || 0.8, bevelEnabled: true, bevelThickness: 0.2, bevelSize: Math.min(1.2, (ga.height || 0.8) * 1.2), bevelSegments: 3 }).rotateX(-Math.PI / 2);
        const m = new THREE.Mesh(geo, this._reg(new THREE.MeshStandardMaterial({ color: s.lawn, roughness: 1 }), null, (st) => ({ color: st.lawn })));
        m.receiveShadow = m.castShadow = true; m.raycast = () => {}; gg.add(m);
        continue;
      }
      // 1.19: hedge, lawn and bed like the real thing (garden3d.js) – leaf clumps, blades and mowing stripes, soil with plants
      // no grass on terrace, paths, beds, the pool or in the house
      const blockers = [...(plan.garden || []).filter((g) => !['lawn', 'wild', 'hedge', 'fence', 'mound'].includes(g.kind) && g.points && g.points.length > 2).map((g) => g.points), ...plan.rooms.filter((r) => !r.outdoor).map((r) => r.points)];
      const gctx = { s, blockers, quality: this.quality, mats: this.mats, reg: (m, fn) => this._reg(m, null, fn || (() => ({ color: '#' + m.color.getHexString() })), false) };
      if (ga.kind === 'hedge') { if (ga.points.length >= 2) buildHedge(gg, ga, gctx); continue; }
      if (ga.points.length < 3) continue;
      if (ga.kind === 'lawn') { buildLawn(gg, ga, gctx); if (!s.solid) { const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ga.points.map((p) => V3(p[0], 0.01, p[1]))), kit.edgeMat('#1f8f5a')); line.material.opacity = 0.5; gg.add(line); } continue; }
      if (ga.kind === 'bed') { buildBed(gg, ga, gctx); continue; }
      const shape = new THREE.Shape(ga.points.map((p) => new THREE.Vector2(p[0], -p[1])));
      const gcol = (st) => (st.solid && DEFAULT_PAVING[ga.kind] ? ga.color || (PAVINGS[ga.paving || DEFAULT_PAVING[ga.kind]] || PAVINGS[DEFAULT_PAVING[ga.kind]]).color : null) || ({ wild: st.solid ? '#5f7a3a' : '#123d1c', lawn: st.lawn, terrace: st.solid ? '#b9a48a' : st.paving, path: st.paving, driveway: st.paving, bed: st.solid ? '#6b4e36' : '#170d1f', pool: st.water }[ga.kind] || st.paving);
      // 1.20: terrace, path, driveway and balcony are paved (slabs, deck, cobbles, polygonal, gravel) in their own colour
      const pv = s.solid && DEFAULT_PAVING[ga.kind] ? PAVINGS[ga.paving || DEFAULT_PAVING[ga.kind]] || PAVINGS[DEFAULT_PAVING[ga.kind]] : null;
      const ptex = pv ? surfaceTexture(pv, ga.paveRot || 0) : null;
      if (pv) colors[ga.kind] = ga.color || pv.color;
      const mat = this._reg(new THREE.MeshStandardMaterial({ color: colors[ga.kind] || s.paving, map: ptex, bumpMap: ptex, bumpScale: ptex ? 1.2 : 1, roughness: pv ? pv.rough : 1, emissive: new THREE.Color(ga.kind === 'pool' && !s.solid ? s.edge : '#000'), emissiveIntensity: ga.kind === 'pool' ? 0.15 : 0, transparent: ga.kind === 'pool', opacity: ga.kind === 'pool' ? 0.85 : 1 }), null, (st) => ({ color: gcol(st), opacity: ga.kind === 'pool' ? 0.85 : 1 }));
      this.mats.push(mat);
      const depth = ga.kind === 'terrace' ? 0.03 : 0.004;
      const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, mat); m.position.y = (yOff[ga.kind] || 0.005) - depth; m.receiveShadow = true; m.raycast = () => {};
      gg.add(m);
      if (ga.kind === 'wild') {
        // tufts of tall grass and a few flowers, deterministic per area
        const b = bounds(ga.points); let seed = ga.id.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
        const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
        const n = Math.min(160, Math.round((b.maxX - b.minX) * (b.maxY - b.minY) * 6));
        const gm = this._reg(new THREE.MeshStandardMaterial({ color: s.solid ? '#7a9a45' : '#2bff88', roughness: 1, emissive: new THREE.Color(s.solid ? '#000' : '#0a5a2a'), emissiveIntensity: s.solid ? 0 : 0.6 }));
        const fm = this._reg(new THREE.MeshStandardMaterial({ color: '#ffd166', emissive: new THREE.Color(s.solid ? '#000' : '#ffd166'), emissiveIntensity: s.solid ? 0 : 0.5 }));
        const tuft = new THREE.ConeGeometry(0.05, 0.35, 5), flower = new THREE.SphereGeometry(0.035, 6, 4);
        for (let i = 0; i < n; i++) {
          const x = b.minX + rnd() * (b.maxX - b.minX), z = b.minY + rnd() * (b.maxY - b.minY);
          if (!pointInPoly([x, z], ga.points)) continue;
          const t = new THREE.Mesh(tuft, gm); const h = 0.6 + rnd() * 0.8; t.scale.set(1, h, 1); t.position.set(x, 0.17 * h, z); t.raycast = () => {}; gg.add(t);
          if (rnd() < 0.25) { const f = new THREE.Mesh(flower, fm); f.position.set(x + 0.04, 0.33 * h + 0.04, z); f.raycast = () => {}; gg.add(f); }
        }
      }
      if (!s.solid || ga.kind === 'pool') {
        const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(ga.points.map((p) => V3(p[0], (yOff[ga.kind] || 0.005) + 0.004, p[1]))), kit.edgeMat(ga.kind === 'lawn' ? '#1f8f5a' : ga.kind === 'pool' ? '#00e5ff' : s.edge));
        line.material.opacity = ga.kind === 'lawn' ? 0.5 : 0.9; gg.add(line);
      }
    }
  }

  _roofParts(plan) {
    const floors = sortedFloors(plan); if (!floors.length) return [];
    if (plan.roofParts && plan.roofParts.length) return plan.roofParts;
    const r = plan.roof || {}; if (!r.type || r.type === 'none') return [];
    const top = floors[floors.length - 1];
    const b = planBounds(plan, top.id); if (!isFinite(b.minX) || b.maxX - b.minX < 0.5) return [];
    const w = b.maxX - b.minX, d = b.maxY - b.minY;
    const alongX = r.ridge === 'x' ? true : r.ridge === 'z' ? false : w >= d;
    return [{ id: 'auto', type: r.type, x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2, w: alongX ? w : d, d: alongX ? d : w, rot: alongX ? 0 : Math.PI / 2, pitch: r.pitch, overhang: r.overhang, floorId: top.id, solar: r.solar, entity: r.entity, solarMax: r.solarMax }];
  }

  _buildRoof(pg, plan) {
    const parts = this._roofParts(plan); if (!parts.length) return;
    const floors = sortedFloors(plan); const s = this.style;
    const roofMat = this._reg(new THREE.MeshStandardMaterial({ color: s.roof, transparent: s.roofOpacity < 1, opacity: s.roofOpacity, roughness: 0.8, side: THREE.DoubleSide, depthWrite: s.roofOpacity >= 1 }), null, (st) => ({ color: st.roof, opacity: st.roofOpacity }));
    const edgeMat = this._reg(new THREE.LineBasicMaterial({ color: s.edge, transparent: true, opacity: s.solid ? 0.25 : 0.9 }), null, (st) => ({ color: st.edge, opacity: st.solid ? 0.25 : 0.9 }));
    const glassMat = this.kit.mat('glass');
    const meshFrom = (tris, mat, parent, edges = true, keepEdge = null) => {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3)); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.raycast = () => {};
      if (edges) {
        let eg = new THREE.EdgesGeometry(geo, 10);
        if (keepEdge) {
          const a = eg.getAttribute('position'), kept = [];
          for (let i = 0; i + 1 < a.count; i += 2) {
            const p = [a.getX(i), a.getY(i), a.getZ(i)], q = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)];
            if (keepEdge(p, q)) kept.push(...p, ...q);
          }
          eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(kept, 3));
        }
        const el = new THREE.LineSegments(eg, edgeMat); el.raycast = () => {}; m.add(el);
      }
      parent.add(m); return m;
    };
    const gap = this.explode ? this.explodeGap : 0;
    const y0s = parts.map((part) => {
      const fl = floors.find((f) => f.id === part.floorId) || floors[floors.length - 1];
      const rank = floors.indexOf(fl);
      let y0 = fl.elevation + (fl.height || 2.6) + 0.02 + rank * gap + (part.base || 0);
      if (gap) {
        // floors pulled apart: a loft inside the roof lifts with its own floor – the roof lifts clear of it instead of swallowing it
        const R0 = roofPart(part, fl.elevation + (fl.height || 2.6) + 0.02 + (part.base || 0));
        let top = -Infinity; for (const t of R0.tris) top = Math.max(top, t[1]);
        for (const f of floors) {
          if (f === fl || f.elevation < fl.elevation + (fl.height || 2.6) - 0.3 || f.elevation > top - 0.5) continue;
          const under = (plan.rooms || []).some((r) => r.floorId === f.id && (r.points || []).some((pt) => R0.heightAt(pt[0], pt[1]) != null));
          if (under) y0 = Math.max(y0, f.elevation + (f.height || 2.6) + 0.02 + floors.indexOf(f) * gap + (part.base || 0));
        }
      }
      return y0;
    });
    // sections that continue the same roof face (an L or a stepped lean-to from pieces): no wall and no line at the joint
    const cont = parts.length > 1 ? continuedEnds(parts, y0s) : parts.map(() => new Set());
    const Rs = parts.map((part, i) => roofPart(part, y0s[i], { skip: cont[i] }));
    parts.forEach((part, i) => {
      const y0 = y0s[i], R = Rs[i];
      const g = new THREE.Group(); pg.add(g); this.roofGroups.push(g);
      const others = Rs.filter((_, j) => j !== i);
      meshFrom(R.tris, roofMat, g, true, others.length ? (p, q) => {
        const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, mz = (p[2] + q[2]) / 2;
        return !others.some((R2) => samePlane(R, R2, mx, mz, my));
      } : null);
      for (const dm of (plan.dormers || []).filter((x) => x.partId === part.id || (!x.partId && R.heightAt(x.x, x.y) != null))) {
        const D = dormerTris(dm, part, R, y0);
        meshFrom(D.tris, roofMat, g);
        meshFrom([D.glass[0], D.glass[1], D.glass[2], D.glass[0], D.glass[2], D.glass[3]], glassMat, g, false);
      }
      for (const rw of (plan.roofWindows || []).filter((x) => x.partId === part.id || (!x.partId && R.heightAt(x.x, x.y) != null))) this._buildRoofWindow(g, plan, rw, R);
      if (part.solar && R.south) this._buildSolarFace(g, plan, R.south, part.entity, part.solarMax);
    });
  }

  _buildRoofWindow(g, plan, rw, R) {
    const sl = R.slopeAt(rw.x, rw.y);
    const gl = Math.hypot(sl.gx, sl.gy) || 1;
    const down = [-sl.gx / gl, -sl.gy / gl], across = [-down[1], down[0]];
    const theta = Math.atan(gl);
    const w = rw.w || 0.8, h = (rw.h || 1.2) * Math.cos(theta);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const x = rw.x + across[0] * a * w / 2 + down[0] * b * h / 2, y = rw.y + across[1] * a * w / 2 + down[1] * b * h / 2;
      return V3(x, (R.heightAt(x, y) ?? sl.h) + 0.04, y);
    });
    const geo = new THREE.BufferGeometry().setFromPoints([corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]]); geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: this.style.solid ? '#7fb8d8' : this.style.edge, emissive: new THREE.Color('#000'), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }); this.mats.push(mat);
    const m = new THREE.Mesh(geo, mat); g.add(m);
    const frame = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(corners), this.kit.edgeMat(this.style.edge)); g.add(frame);
    const blindMat = new THREE.MeshStandardMaterial({ color: '#3b2a7a', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }); this.mats.push(blindMat);
    const blind = new THREE.Mesh(geo.clone().translate(0, 0.01, 0), blindMat); g.add(blind);
    m.userData = { type: 'opening', planId: plan.id, id: rw.id, entity: rw.cover || rw.entity };
    if (rw.cover || rw.entity) this.pickables.push(m);
    this.dyn.push({ kind: 'roofwin', rw, mat, blindMat });
  }

  _buildSolarFace(g, plan, face, entity, max) {
    const c = face.map((p) => V3(...p));
    const cen = c.reduce((a, p) => a.add(p.clone()), V3(0, 0, 0)).multiplyScalar(0.25);
    const n = new THREE.Vector3().subVectors(c[1], c[0]).cross(new THREE.Vector3().subVectors(c[3], c[0])).normalize();
    if (n.y < 0) n.negate();
    const pts = c.map((p) => p.clone().lerp(cen, 0.22).addScaledVector(n, 0.06));
    const geo = new THREE.BufferGeometry().setFromPoints([pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]]);
    geo.computeVertexNormals();
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const cx = cv.getContext('2d'); cx.fillStyle = '#0d1b3d'; cx.fillRect(0, 0, 256, 256); cx.strokeStyle = '#6fa8ff'; cx.lineWidth = 3;
    for (let i = 0; i <= 8; i++) { cx.beginPath(); cx.moveTo(i * 32, 0); cx.lineTo(i * 32, 256); cx.stroke(); }
    for (let i = 0; i <= 4; i++) { cx.beginPath(); cx.moveTo(0, i * 64); cx.lineTo(256, i * 64); cx.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color('#3a86ff'), emissiveIntensity: 0.1, roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide });
    this.mats.push(mat);
    const m = new THREE.Mesh(geo, mat); m.userData = { type: 'roof', planId: plan.id, entity }; if (entity) this.pickables.push(m);
    g.add(m);
    this.dyn.push({ kind: 'solar', mat, entity, max: max || 8000 });
  }

  _buildFloorCards() {
    this.floorCards = [];
    const plan = this.activePlan; if (!plan || this.view.site || this.settings.floorCards === false || plan.floors.length < 2 || plan.filtered) return;
    for (const floor of sortedFloors(plan)) {
      const fg = this.floorGroups.get(plan.id + ':' + floor.id); if (!fg) continue;
      const b = planBounds(plan, floor.id); if (!isFinite(b.minX)) continue;
      const l = this._label('np-floor-card', V3(b.minX - 2.2, (floor.height || 2.6) * 0.5, (b.minY + b.maxY) / 2), fg);
      l.el.addEventListener('click', () => this.h.onFloorCard && this.h.onFloorCard(floor.id));
      l.floorCard = true;
      this.floorCards.push({ l, plan, floor });
    }
  }
  _updateFloorCards() {
    const c = this.client;
    for (const fc of this.floorCards || []) {
      fc.l.hidden = this.view.mode !== 'house';
      const rooms = fc.plan.rooms.filter((r) => r.floorId === fc.floor.id && !r.outdoor);
      const lights = new Set();
      for (const r of rooms) for (const e of roomLights(c, fc.plan, r)) if (c.states[e] && c.states[e].state === 'on') lights.add(e);
      const open = fc.plan.openings.filter((o) => o.floorId === fc.floor.id && o.entity && c.states[o.entity] && c.states[o.entity].state === 'on').length;
      const html = '<b>' + esc(fc.floor.name) + '</b>' + rooms.length + (rooms.length === 1 ? ' Raum · ' : ' Räume · ') + lights.size + ' Licht an' + (open ? ' · ' + open + ' offen' : '');
      if (html !== fc.l.text) { fc.l.el.innerHTML = html; fc.l.text = html; }
    }
  }
  _buildCompass() {
    const plan = this.activePlan; if (!plan || this.view.site) return;
    const b = planBounds(plan); const c = V3((b.minX + b.maxX) / 2, 0.03, (b.minY + b.maxY) / 2);
    const R = Math.max(9, Math.hypot(b.maxX - b.minX, b.maxY - b.minY) * 0.85);
    const pts = []; for (let i = 0; i <= 96; i++) { const a = (i / 96) * Math.PI * 2; pts.push(V3(c.x + Math.cos(a) * R, 0.03, c.z + Math.sin(a) * R)); }
    const m = new THREE.LineBasicMaterial({ color: this.style.solid ? '#7a8699' : this.style.edge, transparent: true, opacity: 0.35 }); this.mats.push(m);
    const ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), m); ring.raycast = () => {}; this.root.add(ring);
    const north = ((plan.north || 0) * Math.PI) / 180;
    [['N', 0], ['O', 90], ['S', 180], ['W', 270]].forEach(([t, deg]) => {
      const a = (deg * Math.PI) / 180 - north;
      const l = this._label('np-compass', V3(c.x + Math.sin(a) * (R + 0.6), 0.05, c.z - Math.cos(a) * (R + 0.6)), this.root);
      l.el.textContent = t; l.text = t; l.compass = true;
    });
  }
  _buildBadges() {
    this.badges = [];
    if (this.settings.badges === false) return;
    const ICON = { light: '💡', switch: '🔌', media_player: '🎵', climate: '🌡', cover: '▤', fan: '🌀', lock: '🔒', vacuum: '🧹', sensor: '📈', binary_sensor: '●', camera: '📷', input_boolean: '⏻', device_tracker: '📍' };
    for (const d of this.dyn) {
      const o = d.f || d.d || d.o; if (!o) continue;
      const mode = o.marker || 'auto';
      if (mode === 'never') continue;
      const ent = o.entity;
      // smart locks on doors: a pill with locked/unlocked
      if (d.kind === 'opening' && o.lock && mode !== 'never') {
        const fg = this.floorGroups.get(d.plan.id + ':' + o.floorId);
        if (fg) { const l = this._label('np-badge pin lock', V3(o.x, 2.35, o.y), fg); this.badges.push({ l, type: 'pin', entity: o.lock, mode: 'lock', icon: '🔒' }); }
      }
      const AUTO = ['light', 'switch', 'media_player', 'climate', 'fan', 'vacuum', 'lock', 'input_boolean', 'water_heater', 'humidifier'];
      const autoPin = ent && mode === 'auto' && (d.kind === 'furniture' || (d.kind === 'device' && d.d.kind !== 'camera')) && (AUTO.includes(domainOf(ent)) || (domainOf(ent) === 'sensor' && /power|energy/.test(((this.client.states[ent] || {}).attributes || {}).device_class || '')));
      if (ent && (mode === 'always' || mode === 'active' || autoPin) && (d.kind === 'furniture' || d.kind === 'device')) {
        const fg = this.floorGroups.get(d.plan.id + ':' + (o.floorId || (d.floor && d.floor.id))); if (!fg) continue;
        const pos = d.kind === 'furniture' ? V3(0, (o.h || 1) + 0.3, 0) : V3(o.x, this._deviceZ(d.floor, o) + 0.35, o.y);
        const l = this._label('np-badge pin', pos, d.kind === 'furniture' ? d.group : fg);
        if (['climate', 'water_heater'].includes(domainOf(ent))) { l.el.classList.add('tap'); l.el.dataset.entity = ent; }
        this.badges.push({ l, type: 'pin', entity: ent, mode, icon: o.icon || ICON[domainOf(ent)] || '•', name: o.label });
        if (mode === 'auto' && d.kind === 'furniture' && domainOf(ent) === 'sensor') continue;
        if (mode === 'auto') continue;
        continue;
      }
      if (d.kind === 'opening' && d.blind) {
        const fg = this.floorGroups.get(d.plan.id + ':' + d.o.floorId); if (!fg) continue;
        const l = this._label('np-badge cover', V3(d.o.x, d.blindTop + 0.35, d.o.y), fg);
        this.badges.push({ l, type: 'cover', entity: d.o.cover });
      } else if (d.kind === 'furniture' && d.f.entity && !Household.sort(d.f.kind) && domainOf(d.f.entity) === 'sensor') {
        const l = this._label('np-badge power', V3(0, (d.f.h || 1) + 0.25, 0), d.group);
        this.badges.push({ l, type: 'sensor', entity: d.f.entity });
      }
    }
    for (const e of this.rooms.values()) if (e.figure) {
      const l = this._label('np-badge person', V3(0, 1.75, 0), e.figure);
      l.el.textContent = '🧍 Person'; this.badges.push({ l, type: 'person', fig: e.figure });
    }
  }
  _updateBadges() {
    const c = this.client, house = this.view.mode === 'house';
    for (const b of this.badges || []) {
      let txt = '';
      if (b.type === 'cover') { const s = c.states[b.entity]; if (s) { const p = s.attributes.current_position; txt = '▤ ' + (p != null ? p + ' %' : s.state === 'open' ? 'offen' : 'zu'); } }
      else if (b.type === 'sensor') { const s = c.states[b.entity]; if (s && s.attributes.device_class === 'power' && parseFloat(s.state) > 5) txt = '⚡ ' + formatState(c, b.entity); }
      else if (b.type === 'person') txt = b.fig.visible ? '🧍 Person' : '';
      else if (b.type === 'pin') {
        const s = c.states[b.entity];
        const dom = domainOf(b.entity), a = (s && s.attributes) || {};
        let active = s && (isOn(s) || (a.device_class === 'power' && parseFloat(s.state) > 5));
        let val = s ? formatState(c, b.entity) : '';
        if (dom === 'climate' && a.current_temperature != null) val = String(a.current_temperature).replace('.', ',') + ' ' + temperatureUnit(c, a);
        if (dom === 'media_player' && s && s.state === 'playing') val = a.media_title || a.app_name || 'läuft';
        if (dom === 'lock') { active = s && s.state !== 'locked'; val = s ? (s.state === 'locked' ? 'Verriegelt' : s.state === 'unlocked' ? 'Entriegelt' : formatState(c, b.entity)) : ''; b.icon = active ? '🔓' : '🔒'; }
        if (dom === 'sensor' && a.device_class === 'power') active = true;
        if (s && (b.mode === 'always' || b.mode === 'auto' || b.mode === 'lock' || active)) txt = b.icon + ' ' + (b.name ? b.name + ' · ' : '') + val;
        b.l.hidden = !txt; b.l.el.classList.toggle('on', !!active); b.l.el.classList.toggle('idle', !active);
        if (txt !== b.l.text) { b.l.el.textContent = txt; b.l.text = txt; }
        continue;
      }
      b.l.hidden = house || !txt;
      if (txt !== b.l.text) { b.l.el.textContent = txt; b.l.text = txt; }
    }
  }

  _buildSunPath() {
    const cfg = (this.client && this.client.config) || {};
    const lat = cfg.latitude ?? 52.5, lon = cfg.longitude ?? 13.4;
    const plan = this.activePlan; if (!plan) return;
    const b = planBounds(plan);
    const c = V3((b.minX + b.maxX) / 2, 0, (b.minY + b.maxY) / 2);
    this.sunCenter = c;
    const R = Math.max(14, Math.hypot(b.maxX - b.minX, b.maxY - b.minY) * 1.2);
    this.sunR = R;
    const north = (plan.north || 0) * Math.PI / 180;
    this.north = north;
    const day = new Date(); day.setHours(0, 0, 0, 0);
    const pts = [];
    for (let m = 0; m <= 24 * 60; m += 10) {
      const p = sunPosition(new Date(day.getTime() + m * 60000), lat, lon);
      if (p.el < -1) continue;
      pts.push(this._sunDir(p.az, p.el).multiplyScalar(R).add(c));
    }
    if (pts.length > 2 && this.settings.sunPath !== false) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: this.style.solid ? '#ffb347' : '#ffd166', dashSize: 0.6, gapSize: 0.4, transparent: true, opacity: 0.7 }));
      line.computeLineDistances(); this.mats.push(line.material); this.root.add(line); this.sunLine = line;
    }
    const sm = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffcf5a', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.mats.push(sm.material); sm.scale.setScalar(3.5); sm.visible = false; this.root.add(sm); this.sunSprite = sm;
  }

  _sunDir(az, el) {
    const a = az * Math.PI / 180 - (this.north || 0), e = el * Math.PI / 180;
    return V3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  }

  _applyVisibility() {
    Look.changed(this);
    if (Floors.arrange(this)) { for (const g of this.roofGroups || []) g.visible = false; return; }
    const v = this.view;
    const active = this.activePlan;
    const floors = active ? sortedFloors(active) : [];
    const sel = floors.find((f) => f.id === v.floorId);
    for (const [key, g] of this.floorGroups || []) {
      const [pid, fid] = key.split(':');
      if (v.mode === 'house' || v.site || pid !== (active && active.id)) g.visible = true;
      else g.visible = fid === v.floorId || (sel && g.userData.level < sel.level && false);
    }
    // keep the garden with its floor; show roofs only in the house view
    for (const g of this.roofGroups || []) g.visible = v.mode === 'house' && this.settings.roofInHouseView !== false && !this._roofHidden;
    this.dirty = true;
  }

  toggleRoof() { this._roofHidden = !this._roofHidden; this._applyVisibility(); }

  // ---------------------------------------------------------------- live state
  updateStates() {
    const c = this.client; if (!c || !this.style) return;
    Look.check(this);
    Weather.paint(this, THREE);
    const s = this.style, st = c.states;
    this.root.updateMatrixWorld(true);
    const heat = this.settings.heatmap;
    // alerts
    const alerts = computeAlerts(this.shownPlans, c, (this.settings && this.settings.warn) || {});
    this.alertRooms = new Set(alerts.filter((a) => a.roomId).map((a) => a.planId + ':' + a.roomId));
    // rooms
    for (const [key, e] of this.rooms) {
      const sel = this.view.mode === 'room' && this.view.roomId === e.room.id;
      const tint = roomTint(c, e.plan, e.room);
      e.mat.color.copy(e.base); e.mat.emissive.setRGB(0, 0, 0); e.mat.emissiveIntensity = 1;
      if (heat) {
        const sen = roomSensor(c, e.room, heat);
        if (sen) { const hc = heatColor(heat, parseFloat(sen.state)); e.mat.color.set(col(hc)).multiplyScalar(s.solid ? 1 : 0.5); e.mat.emissive.set(col(hc)).multiplyScalar(s.solid ? 0.15 : 0.35); }
      } else if (tint) {
        const k = tint.strength * s.roomTint * (this.settings.tablet ? 0.12 : s.solid ? 0.35 : 0.55);
        e.mat.emissive.set(col(tint.rgb)).multiplyScalar(k);
      }
      if (sel) e.mat.emissive.add(new THREE.Color(s.edge).multiplyScalar(s.solid ? 0.06 : 0.15));
      e.outline.material.color.set(this.alertRooms.has(key) ? '#ff2a4a' : s.edge);
      e.outline.material.opacity = sel ? 1 : s.solid ? (this.alertRooms.has(key) ? 1 : 0) : 0.5;
      e.alert = this.alertRooms.has(key);
      if (e.figure) e.figure.visible = roomPresence(c, e.room) && !(this.addons.fun && this.addons.fun.namedRooms && this.addons.fun.namedRooms.has(key));
      if (e.label) {
        // wide floor plan view: numbers that match the list of rooms instead of names. Every value from Home Assistant is escaped.
        const { tablet, captain } = this.settings;
        const no = e.plan.rooms.filter((x) => !x.outdoor).findIndex((x) => x.id === e.room.id) + 1;
        const num = tablet === 'plan' && this.container.parentElement.clientWidth > 780 && !captain ? no : 0;
        const target = captain || heat === 'temperature'; // current and target temperature
        let parts = ['<b>' + (num || esc(e.room.name)) + '</b>'];
        if (captain && tablet && !e.room.outdoor) parts.push('<b class="mc-pin">' + no + '</b>');
        if (!num && this.settings.showTemps !== false) {
          const h = roomClimate(c, e.room, roomClimates(c, e.plan, e.room));
          parts.push(target ? '<span class="mc-temp">Ist ' + esc(h.value) + ' · Soll ' + esc(h.target) + '</span>' : '<span>' + esc(h.value) + '</span>');
          if (heat && heat !== 'temperature') { const h = roomSensor(c, e.room, heat); if (h) parts.push('<span>' + esc(formatState(c, h.entity_id)) + '</span>'); }
        }
        // heating of the room: a button with the target temperature, tap = control (1.12)
        const hs = this.settings.roomHeat !== false ? heatSummary(c, roomClimates(c, e.plan, e.room)) : null;
        if (hs) parts.push('<button class="np-heat' + (hs.heating ? ' heating' : '') + (hs.off ? ' off' : '') + '" data-plan="' + esc(e.plan.id) + '" data-room="' + esc(e.room.id) + '" title="Heizung">' + (hs.heating ? '🔥' : '🌡') + ' ' + (this.settings.showTemps !== false && !num && target ? 'Heizung' : hs.text) + '</button>');
        if (captain) {
          const info = captainStatus(c, e.room);
          if (info.heating && !hs?.heating) parts.push('<em class="cc-heat">Heizt</em>');
          if (info.covers.length) parts.push('<small class="cc-shades">' + info.covers.map((x) => esc(x.name) + ' · ' + (x.position == null ? '–' : x.position + ' % offen')).join('<br>') + '</small>');
        }
        if (e.alert) parts.push('<i>⚠</i>');
        const twin = paintTwin(c, e, esc);
        if (twin) parts = [parts[0], '<span class="dt-live">' + twin + '</span>', e.alert ? '⚠' : ''];
        const html = parts.join(' ');
        if (html !== e.label.text) { e.label.el.innerHTML = html; e.label.text = html; }
        e.label.el.classList.toggle('alert', !!e.alert);
        e.label.el.classList.toggle('sel', sel);
      }
    }
    if ([...this.rooms.values()].some((e) => e.alert)) this.anims.add('alerts');
    // dynamic objects
    const lamps = [];
    for (const d of this.dyn) {
      if (d.kind === 'device') {
        const ent = d.d.entity; const so = st[ent];
        if (d.light) {
          const li = lightInfo(so);
          const cc = col(li.rgb);
          if (li.on) {
            d.mat.emissive.copy(cc).multiplyScalar(0.6 + li.bri * 1.6 * s.glow);
            if (d.sprite) { d.sprite.material.color.copy(cc); d.sprite.material.opacity = Math.min(1, 0.35 + li.bri * 0.7) * (s.solid ? 0.6 : 1); d.sprite.scale.setScalar(1 + li.bri * 1.6); }
            lamps.push({ pos: d.pos, color: cc, bri: Render.brightness(d.plan, ent, li.bri), floorId: d.floor.id, planId: d.plan.id });
          } else {
            d.mat.emissive.set(s.solid ? '#555' : '#1d2440'); if (d.sprite) d.sprite.material.opacity = 0;
          }
        } else if (d.camera) {
          const motion = d.d.motion && st[d.d.motion] && st[d.d.motion].state === 'on';
          d.cone.material.color.set(motion ? '#ff2a4a' : s.edge); d.cone.material.opacity = motion ? 0.18 : 0.06;
        } else if (d.vacuum) {
          const cleaning = so && so.state === 'cleaning';
          d.cleaning = cleaning; if (cleaning) this.anims.add(d); else { d.robot.position.copy(d.home); }
        } else if (d.label) {
          const txt = ent ? formatState(c, ent) : '';
          if (txt !== d.label.text) { d.label.el.textContent = txt; d.label.text = txt; }
        } else if (d.led) {
          d.led.material.emissiveIntensity = isOn(so) ? 2 : 0;
          if (d.d.kind === 'media') { d.playing = so && so.state === 'playing'; if (d.playing) this.anims.add(d); else d.mesh.scale.set(1, 1, 1); }
        }
      } else if (d.kind === 'opening') {
        const o = d.o;
        const so = o.entity ? st[o.entity] : null;
        let open = so ? so.state === 'on' || so.state === 'open' || so.state === 'opening' : null;
        if (open != null && o.invert) open = !open;
        if (d.markMat) d.markMat.color.set(so && !open ? '#2bff88' : this.style.edge);
        if (d.topHung) { d.target = open ? 1 : 0; if (d.target !== d.cur) this.anims.add(d); }
        if (d.pivots) {
          const man = this._manualDoor(d, so, d.openRad || 1.35);
          if (man != null) d.target = man; else if (o.entity) d.target = open ? d.openRad || 1.35 : 0;
          if (d.target !== d.cur) this.anims.add(d);
          // NextFloor: a door the sensor reports open lights up orange
          if (d.leafMat) {
            const hot = !!(so && open);
            d.leafMat.color.set(hot ? '#ffb547' : d.leafCol);
            d.leafMat.emissive.set(hot ? '#ffb547' : d.leafEmissive);
            d.leafMat.emissiveIntensity = hot ? 0.55 : d.leafEmI;
          }
          if (d.unlockStrips && d.unlockStrips.length) { const ls = st[o.lock]; for (const sx of d.unlockStrips) sx.visible = !!ls && ls.state === 'unlocked'; }
          if (d.target === d.cur) this._reportDoors();
        }
        if (d.slide) { const man = this._manualDoor(d, so, 1); d.target = man != null ? man : open ? 1 : 0; if (d.target !== d.cur) this.anims.add(d); }
        if (d.sash) {
          const ta = o.tiltAngleEntity ? parseFloat((st[o.tiltAngleEntity] || {}).state) : NaN;
          // tilted or swung open, as the window itself reports it
          const pane = c.twinById?.get(o.entity)?.['window.state']?.value ?? so?.state;
          d.swing = pane === 'open' && isNaN(ta);
          d.target = !isNaN(ta) ? Math.max(0, Math.min(90, ta)) / 10.3 : ['open', 'tilted'].includes(pane) || open ? 1 : 0;
          Render.sash(d);
          if (d.target !== d.cur) this.anims.add(d);
        }
        if (d.garage) {
          const cs = o.cover ? st[o.cover] : so;
          const pos = cs && cs.attributes && cs.attributes.current_position != null ? cs.attributes.current_position / 100 : isOn(cs) ? 1 : 0;
          d.target = pos; if (d.target !== d.cur) this.anims.add(d);
        }
        if (d.blind) {
          const cs = Render.readBlind(THREE, this, d, st[o.cover]);
          const pos = this.settings.tablet ? Windows.read(d, cs) : cs ? (cs.attributes.current_position != null ? cs.attributes.current_position / 100 : cs.state === 'closed' ? 0 : 1) : 1;
          d.blindTarget = 1 - pos; if (d.blindTarget !== d.blindCur) this.anims.add(d);
          this._setBlind(d, d.blindCur);
        }
        if (d.lockMesh) {
          const ls = st[o.lock];
          d.lockMesh.material.emissive.set(ls && ls.state === 'locked' ? '#2bff88' : ls ? '#ff2a4a' : '#888');
        }
      } else if (d.kind === 'furniture') {
        const f = d.f, so = f.entity ? st[f.entity] : null, p = d.parts;
        const dom = domainOf(f.entity);
        let active = false;
        if (dom === 'sensor') active = so && parseFloat(so.state) > (f.threshold ?? 5);
        else if (dom === 'climate') active = so && so.attributes.hvac_action === 'heating';
        else if (dom === 'media_player') active = so && ['playing', 'on', 'paused', 'idle'].includes(so.state) && so.state !== 'off';
        else if (dom === 'device_tracker' || dom === 'person') active = so ? so.state === 'home' : true;
        else if (dom === 'lawn_mower') active = so && so.state === 'mowing';
        else if (dom === 'cover') active = so && (so.attributes.current_position != null ? so.attributes.current_position > 0 : so.state === 'open');
        else active = isOn(so);
        // a smart plug with a power sensor: the watts decide whether it runs, not the plug alone (standby, NeonPlan 3.5.2)
        if (active && f.powerEntity && st[f.powerEntity]) { const w = parseFloat(st[f.powerEntity].state); active = !isNaN(w) && w > (f.threshold ?? 5); }
        const coverPos = dom === 'cover' && so ? (so.attributes.current_position != null ? so.attributes.current_position / 100 : so.state === 'open' ? 1 : 0) : null;
        d.active = active;
        if (p.spinY) { d.spinningY = active; if (active) this.anims.add(d); }
        if (p.drawer) { d.drawerTarget = active ? 1 : 0; if ((d.drawerCur || 0) !== d.drawerTarget) this.anims.add(d); }
        if (p.grow) { const v = so ? parseFloat(so.state) : 0; p.grow.scale.y = Math.max(0.001, isNaN(v) ? 0 : Math.min(100, v) / 100); }
        if (p.curtain && coverPos != null) for (const c of p.curtain) c.scale.x = 1 - 0.82 * coverPos;
        if (p.awning) p.awning.scale.z = Math.max(0.03, (coverPos ?? 0) * p.awningD);
        if (p.roll) { const L = Math.max(0.02, (1 - (coverPos ?? 1)) * p.rollH * 0.92); p.rollMesh.scale.y = L; p.rollMesh.position.y = -L / 2; }
        if (p.slats) for (const sl of p.slats) sl.rotation.z = (coverPos ?? 0) * 1.35;
        if (p.leds) { d.blink = active; if (active) this.anims.add(d); else p.leds.forEach((l) => (l.material.emissiveIntensity = 0)); }
        if (p.flag) { p.flag.material.emissiveIntensity = active ? 2 : 0; p.flag.rotation.z = active ? -1.2 : 0; }
        if (p.level) { const t = so ? parseFloat(so.state) : NaN; p.level.material.emissiveIntensity = isNaN(t) ? 0 : Math.max(0, Math.min(1.5, (t - 25) / 25)); }
        if (p.jet) p.jet.visible = active;
        if (p.flicker) { d.flick = active; if (active) this.anims.add(d); }
        if (p.mower) { d.mowing = active; if (active) this.anims.add(d); else p.mower.position.set(0, 0, 0); }
        if (dom === 'light' && p.glow && !p.shade) { const li = lightInfo(so); p.glow.material.emissive.copy(col(li.rgb)); p.glow.material.emissiveIntensity = li.on ? 0.4 + li.bri * 1.4 * s.glow : 0.05; }
        if (dom === 'light') {
          const li = lightInfo(so); const cc = col(li.rgb);
          if (p.shade) { p.shade.material.emissive.copy(cc); p.shade.material.emissiveIntensity = li.on ? 0.6 + li.bri * 1.5 * s.glow : 0.03; }
          if (d.sprite) { d.sprite.material.color.copy(cc); d.sprite.material.opacity = li.on ? 0.4 + li.bri * 0.6 : 0; d.sprite.scale.setScalar((1 + li.bri * 1.5) * (p.halo ?? 1) || 0.001); }
          if (li.on) { const wp = d.group.localToWorld(d.lp.clone()); lamps.push({ pos: wp, color: cc, bri: Render.brightness(d.plan, f.entity, li.bri), floorId: d.floor.id, planId: d.plan.id, world: true }); }
        }
        if (p.screen) {
          // the screens module draws media pictures itself; without it the screen just lights up
          if (!(this.addons && this.addons.enabled('screens'))) p.screen.material.emissiveIntensity = active ? (so && so.state === 'playing' ? 1.4 : 0.5) * s.glow : 0;
          d.playing = so && so.state === 'playing' && f.kind === 'tv';
          if (d.playing) this.anims.add(d);
        }
        if (p.glow && dom !== 'light' && !p.leds && f.kind !== 'bed_double' && f.kind !== 'bed_single') {
          if (f.kind === 'solar') p.glow.material.emissiveIntensity = so ? 0.05 + Math.min(1, parseFloat(so.state) / (f.max || 4000)) * 1.2 : 0.05;
          else p.glow.material.emissiveIntensity = active ? 1.6 * s.glow : 0;
        }
        if (p.glow && (f.kind === 'bed_double' || f.kind === 'bed_single') && f.entity) {
          p.glow.material = active ? this.kit.mat('emissive', { color: s.solid ? '#ffb15a' : s.edge, intensity: 0.6 }) : this.kit.mat('fabric', f.color ? { color: f.color } : {});
        }
        if (p.door) { d.target = active ? 1 : 0; if (p.doorFromCover && coverPos != null) d.target = coverPos; if (p.inner) p.inner.material.emissiveIntensity = active ? 1.2 : 0; if (d.cur !== d.target) this.anims.add(d); }
        if (p.spin) { d.spinning = active; if (active) this.anims.add(d); }
        if (p.whole) d.group.visible = active || !f.entity;
        if (p.gates) gates(d, st, this.anims);
        if (f.showWhen && f.showWhen.entity) { const sw = st[f.showWhen.entity]; d.group.visible = !!sw && String(sw.state) === String(f.showWhen.state ?? 'on'); }
        if (dom === 'media_player' && f.kind === 'speaker') { d.playing = so && so.state === 'playing'; if (d.playing) this.anims.add(d); }
      } else if (d.kind === 'roofwin') {
        const so = d.rw.entity && st[d.rw.entity], co = d.rw.cover && st[d.rw.cover];
        d.mat.emissive.set(so && so.state === 'on' ? '#ffb000' : '#000'); d.mat.emissiveIntensity = so && so.state === 'on' ? 0.8 : 0;
        const pos = co ? (co.attributes.current_position != null ? co.attributes.current_position / 100 : co.state === 'closed' ? 0 : 1) : 1;
        d.blindMat.opacity = (1 - pos) * 0.85;
      } else if (d.kind === 'solar') {
        const so = d.entity && st[d.entity];
        d.mat.emissiveIntensity = so ? 0.08 + Math.min(1, parseFloat(so.state) / d.max) * (this.style.solid ? 0.6 : 1.4) : 0.1;
      }
    }
    // evening view: rooms with light on but no lamp in the plan get a lamp in the middle
    if (this.settings.tablet === 'night' && this.pointLights.length) {
      for (const e of this.rooms.values()) {
        const light = roomTint(c, e.plan, e.room);
        if (!light || e.room.outdoor) continue;
        const inside = (l) => {
          if (l.planId !== e.plan.id || l.floorId !== e.floor.id) return false;
          const p = l.world ? e.mesh.parent.worldToLocal(l.pos.clone()) : l.pos;
          return pointInPoly([p.x, p.z], e.room.points);
        };
        if (lamps.some(inside)) continue;
        lamps.push({ pos: V3(e.lp[0], 2.35, e.lp[1]), color: col(light.rgb), bri: light.strength, floorId: e.floor.id, planId: e.plan.id });
      }
    }
    // assign real point lights to the brightest visible lamps
    if (this.pointLights.length) {
      const visible = lamps.filter((l) => this._floorVisible(l.planId, l.floorId)).sort((a, b) => b.bri - a.bri);
      this.pointLights.forEach((pl, i) => {
        const l = visible[i];
        if (!l) { pl.visible = Look.keep(this, i, visible.length); pl.intensity = 0; return; }
        pl.visible = true; pl.color.copy(l.color); 
        const { tablet } = this.settings;
        pl.distance = 2.5 + 4.5 * Math.sqrt(l.bri); pl.decay = tablet ? 1.25 : 2;
        pl.intensity = l.bri * (tablet === 'night' ? 5.6 : tablet ? 1.5 : s.solid ? 2.6 : 1.9);
        const wp = l.world ? l.pos.clone() : this._worldPos(l);
        pl.position.copy(wp).add(V3(0, -0.25, 0));
      });
    }
    this.addons.update();
    Household.paint(this, THREE);
    if (this.sky) { this.sky.update(); this.dirty = true; }
    this._updateFloorCards();
    this._updateBadges();
    // sun
    const sunS = st['sun.sun'];
    if (this.sun) {
      const { tablet } = this.settings;
      let az = 180, el = 35;
      if (sunS && sunS.attributes.azimuth != null) { az = sunS.attributes.azimuth; el = sunS.attributes.elevation; }
      const dir = this._sunDir(az, tablet === 'night' ? 42 : Math.max(el, tablet ? 24 : 4));
      const c0 = this.sunCenter || V3(5, 0, 4);
      this.sun.position.copy(c0).addScaledVector(dir, 40); this.sun.target.position.copy(c0);
      const day = el > 0;
      const sunBase = this.styleB && !this.roomScope ? this.style.sun + (this.styleB.sun - this.style.sun) * (this._sunBlend || 0) : this.style.sun;
      if (tablet) {
        this.sun.intensity = tablet === 'night' ? 0.38 : Look.daylight(this) * (1.12 + 0.65 * Math.max(0, Math.min(1, el / 50)));
        this.sun.color.set(tablet === 'night' ? '#a8c9ff' : el < 18 ? '#ffdbab' : '#fff0d6');
      } else this.sun.intensity = sunBase * (day ? Math.min(1, 0.35 + el / 30) : 0.08);
      if (this.sunSprite) { this.sunSprite.visible = day && this.view.mode === 'house'; this.sunSprite.position.copy(c0).addScaledVector(this._sunDir(az, el), this.sunR || 14); }
      if (this.sunLine) this.sunLine.visible = this.view.mode === 'house';
      this._updateWindowLights(az, el);
    }
    this.dirty = true;
  }

  _floorVisible(planId, floorId) { const g = this.floorGroups && this.floorGroups.get(planId + ':' + floorId); return !g || g.visible; }
  _worldPos(l) { const g = this.floorGroups.get(l.planId + ':' + l.floorId); const v = l.pos.clone(); if (g) g.localToWorld(v); return v; }

  _setBlind(d, closed) {
    const h = Math.max(0.001, d.blindH * closed);
    d.blind.scale.y = h; d.blind.position.y = d.blindTop - h / 2; d.blind.visible = closed > 0.001;
    Windows.move(d, h, d.blind.visible);
    Render.blades(d);
  }

  // ---------------------------------------------------------------- camera
  _fitBox(box, dirHint, closeness = 1) {
    const size = box.getSize(V3()), center = box.getCenter(V3());
    const r = Math.max(size.x, size.z, size.y * 1.5) * 0.5 + 0.5;
    const dist = (r / Math.sin(this._halfFov())) * 0.95 * closeness * ((this.camera.aspect || 1) < 1 ? 1.12 : 1);
    let dir = dirHint || new THREE.Vector3().subVectors(this.camera.position, this.controls.target).normalize();
    if (!isFinite(dir.x) || dir.lengthSq() < 0.5) dir = V3(0.32, 1.0, 0.7).normalize();
    // keep a pleasant elevation
    const sph = new THREE.Spherical().setFromVector3(dir);
    // with the real sky the first view looks flatter at the house and puts it a bit lower, so more sky shows (like NeonPlan)
    const skyView = !!this.sky && !dirHint;
    if (skyView && !this._skyLow) { this._skyLow = true; sph.phi = 1.1; }
    sph.phi = Math.max(this.settings.tablet === 'plan' ? 0.001 : 0.35, Math.min(skyView ? 1.15 : 1.05, sph.phi)); sph.radius = 1;
    dir = new THREE.Vector3().setFromSpherical(sph);
    // looking flatter, the roof needs more room above the house: step back a little
    const target = center.clone(); if (skyView) target.y += r * 0.1;
    return { pos: target.clone().addScaledVector(dir, dist * (skyView ? 1.18 : 1)), target };
  }

  // half of the narrower field of view: on portrait screens (phones) the width limits what fits, not the height
  _halfFov() { const v = (this.camera.fov * Math.PI) / 360; return Math.min(v, Math.atan(Math.tan(v) * (this.camera.aspect || 1))); }
  // a start view saved on a wide screen keeps its width on a narrower one: move the camera back along its line of sight
  _fitSaved(c) {
    const pos = V3(...c.pos), target = V3(...c.target);
    const a0 = c.aspect || 1.6, a = this.camera.aspect || 1;
    if (a < 1 && a < a0) pos.sub(target).multiplyScalar(Math.min(3, a0 / a)).add(target);
    return { pos, target };
  }

  // remembered start views: house (settings.startCam), floor (floor.startCam), room (room.startCam)
  currentCam() { const r = (v) => [Math.round(v.x * 100) / 100, Math.round(v.y * 100) / 100, Math.round(v.z * 100) / 100]; return { pos: r(this.camera.position), target: r(this.controls.target), aspect: Math.round((this.camera.aspect || 1) * 100) / 100 }; }
  frame(instant) {
    const v = this.view; const plan = this.activePlan; if (!plan || Floors.frame(this, THREE, instant)) return;
    const fixed = !v.site && (v.mode === 'room' ? (plan.rooms.find((r) => r.id === v.roomId) || {}).startCam : v.mode === 'floor' ? (plan.floors.find((f) => f.id === v.floorId) || {}).startCam : (this.settings && this.settings.startCam));
    if (fixed && fixed.pos) {
      const t = this._fitSaved(fixed), floor = this.settings.tablet && plan.floors.find((f) => f.id === v.floorId);
      if (floor) { const [x, y, z] = Floors.offset(this, plan.id, floor); for (const p of [t.pos, t.target]) p.add(V3(x, y - (floor.elevation || 0), z)); }
      this._autoFramed = true;
      return this.flyTo(t.pos, t.target, instant);
    }
    if (this.settings && this.settings.keepView && this._framed && v.mode !== 'room' && !v.site && this._lastMode !== 'room') {
      // keep the camera where it is, only follow the height of the floor
      const fl = v.mode === 'floor' ? plan.floors.find((f) => f.id === v.floorId) : null;
      const y = (fl ? fl.elevation + (this.explode ? this._floorRank(plan, fl.id) * this.explodeGap : 0) : 0) + 1;
      const dy = y - this.controls.target.y; this._lastMode = v.mode;
      return this.flyTo(this.camera.position.clone().add(V3(0, dy, 0)), this.controls.target.clone().add(V3(0, dy, 0)), instant);
    }
    this._framed = true; this._lastMode = v.mode; this._autoFramed = true;
    const box = new THREE.Box3();
    if (v.site) {
      for (const [, g] of this.floorGroups) box.expandByObject(g);
    } else if (v.mode === 'room' && v.roomId) {
      const e = this.rooms.get(plan.id + ':' + v.roomId); if (!e) return;
      const b = bounds(e.room.points), [ox, el, oz] = Floors.offset(this, plan.id, e.floor);
      box.set(V3(b.minX + ox, el, b.minY + oz), V3(b.maxX + ox, el + 1.2, b.maxY + oz));
      const t = this._fitBox(box, null, 0.9);
      return this.flyTo(t.pos, t.target, instant);
    } else {
      const fid = v.mode === 'floor' ? v.floorId : null;
      const b = planBounds(plan, fid);
      const fl = fid ? plan.floors.find((f) => f.id === fid) : null;
      const el = fl ? fl.elevation : 0;
      const top = fl ? el + 1 : Math.max(...plan.floors.map((f) => f.elevation + f.height), 3) + (this.explode ? (plan.floors.length - 1) * this.explodeGap : 0);
      box.set(V3(b.minX, el, b.minY), V3(b.maxX, top, b.maxY));
    }
    if (box.isEmpty()) return;
    const tablet = !v.site && this.settings.tablet;
    if (tablet && plan.garden?.length) {
      for (const g of plan.garden) for (const [x, z] of g.points || []) box.expandByPoint(V3(x, 0, z));
      if (tablet !== 'plan') { box.min.y -= 0.8; box.max.y -= 0.8; }
    }
    const from = { plan: V3(0, 1, 0.001), day: V3(0.34, 1, 0.65), night: V3(-0.43, 1, 0.73) }[tablet];
    const t = this._fitBox(box, from ? from.normalize() : null, tablet ? { plan: 1.06, day: 1.34, night: 1.33 }[tablet] : v.mode === 'house' ? 1.05 : 0.95);
    this.flyTo(t.pos, t.target, instant);
  }

  flyTo(pos, target, instant) {
    if (this.settings?.tablet === 'plan' && !this.view.site) return; // the floor plan view stands still
    if (this.walk.on) return;
    if (this.look) this.exitLook();
    if (this.intro) { this.intro.p1 = pos.clone(); this.intro.t1 = target.clone(); return; }
    if (instant) { this.camera.position.copy(pos); this.controls.target.copy(target); this.controls.update(); this.dirty = true; return; }
    this._fly = { t: 0, dur: 0.9, p0: this.camera.position.clone(), t0: this.controls.target.clone(), p1: pos.clone(), t1: target.clone() };
    this.anims.add('fly');
  }
  _cancelFly() { if (this._fly) { this._fly = null; this.anims.delete('fly'); } }

  // ---------------------------------------------------------------- a spot on a floor (robot vacuum: clean right here)
  // plan coordinates [x, y] under the pointer on the floor of planId/floorId, or null
  planPointAt(clientX, clientY, planId, floorId) {
    const g = this.floorGroups && this.floorGroups.get(planId + ':' + floorId); if (!g) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster(); ray.setFromCamera(ndc, this.camera);
    g.updateMatrixWorld(true);
    const y = g.localToWorld(V3(0, 0, 0)).y;
    const hit = new THREE.Vector3();
    if (!ray.ray.intersectPlane(new THREE.Plane(V3(0, 1, 0), -y), hit)) return null;
    const loc = g.worldToLocal(hit.clone());
    return [Math.round(loc.x * 100) / 100, Math.round(loc.z * 100) / 100];
  }
  markSpot(planId, floorId, pt, size = 1.5) {
    this.clearSpot();
    const g = this.floorGroups && this.floorGroups.get(planId + ':' + floorId); if (!g || !pt) return;
    const mat = new THREE.MeshBasicMaterial({ color: '#2bff88', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }); this.mats.push(mat);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mat); m.position.set(pt[0], 0.03, pt[1]); m.raycast = () => {};
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: '#2bff88' })); this.mats.push(edge.material); m.add(edge);
    g.add(m); this._spot = { g, m }; this.dirty = true;
    if (this.container.dataset) this.container.dataset.spot = pt.join(',');
  }
  clearSpot() { if (this._spot) { this._spot.g.remove(this._spot.m); this._spot = null; this.dirty = true; } if (this.container.dataset) delete this.container.dataset.spot; }

  // ---------------------------------------------------------------- fly in from space (option, off by default)
  startIntro(pos, target) {
    HouseScene._introShown = true;
    const cfg = (this.client && this.client.config) || {}, lat = (cfg.latitude ?? 52.52) * Math.PI / 180, lng = (cfg.longitude ?? 13.4) * Math.PI / 180;
    const R = 60, up = V3(0, 1, 0), accent = this.style && !this.style.solid ? this.style.edge : '#00e5ff';
    const cen = target.clone().add(V3(0, -R - 0.05, 0));
    const g = new THREE.Group(); g.position.copy(cen); this.scene.add(g);
    const spin = new THREE.Group(); g.add(spin);
    const ball = new THREE.MeshBasicMaterial({ color: '#05021a', transparent: true, opacity: 0.92, depthWrite: true }); this.mats.push(ball);
    spin.add(new THREE.Mesh(new THREE.SphereGeometry(R * 0.995, 48, 24), ball));
    const pts = [], P = (la, lo) => V3(Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)).multiplyScalar(R);
    for (let la = -75; la <= 75; la += 15) for (let lo = 0; lo < 360; lo += 5) pts.push(P(la * Math.PI / 180, lo * Math.PI / 180), P(la * Math.PI / 180, (lo + 5) * Math.PI / 180));
    for (let lo = 0; lo < 360; lo += 15) for (let la = -90; la < 90; la += 5) pts.push(P(la * Math.PI / 180, lo * Math.PI / 180), P((la + 5) * Math.PI / 180, lo * Math.PI / 180));
    const lineMat = new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.75 }); this.mats.push(lineMat);
    spin.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
    // the home is turned to the top of the globe, starting from a quarter turn away
    const home = V3(Math.cos(lat) * Math.sin(lng), Math.sin(lat), Math.cos(lat) * Math.cos(lng));
    const qEnd = new THREE.Quaternion().setFromUnitVectors(home, up);
    const qStart = new THREE.Quaternion().setFromAxisAngle(V3(1, 0, 0), 0.9).multiply(new THREE.Quaternion().setFromAxisAngle(up, -1.6)).multiply(qEnd);
    spin.quaternion.copy(qStart);
    const beamMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }); this.mats.push(beamMat);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 160, 12, 1, true), beamMat); beam.position.copy(target).add(V3(0, 80, 0)); beam.raycast = () => {};
    this.scene.add(beam);
    const dir = pos.clone().sub(target).normalize().lerp(up, 0.35).normalize();
    const p0 = cen.clone().addScaledVector(dir, R * 3.4);
    this.camera.position.copy(p0); this.controls.target.copy(cen); this.controls.enabled = false; this._cancelFly();
    this.intro = { t: 0, start: performance.now(), g, spin, beam, beamMat, ball, lineMat, qStart, qEnd, p0, c0: cen.clone(), p1: pos.clone(), t1: target.clone() };
    this._introSkip = (e) => { e.stopPropagation(); e.preventDefault(); this.endIntro('skipped'); };
    this.container.addEventListener('pointerdown', this._introSkip, { capture: true, once: true });
    if (this.container.dataset) this.container.dataset.intro = 'running';
    this.anims.add('intro'); this.dirty = true;
  }
  _stepIntro(dt) {
    const it = this.intro; if (!it) return false;
    // by the clock, so a slow tablet does not stretch the flight
    it.t = (performance.now() - it.start) / 1000;
    const k1 = ease(Math.min(1, it.t / 1.8));
    it.spin.quaternion.copy(it.qStart).slerp(it.qEnd, k1);
    const b = it.t < 1.6 ? 0 : it.t < 2.2 ? (it.t - 1.6) / 0.6 : Math.max(0, 1 - (it.t - 3.2) / 1.2);
    it.beamMat.opacity = 0.55 * b; it.beam.scale.x = it.beam.scale.z = 1 + 0.6 * Math.sin(it.t * 9) * b;
    const k2 = ease(Math.max(0, Math.min(1, (it.t - 2.0) / 2.6)));
    this.camera.position.lerpVectors(it.p0, it.p1, k2); this.controls.target.lerpVectors(it.c0, it.t1, k2);
    this.camera.lookAt(this.controls.target);
    const fade = Math.max(0, 1 - Math.max(0, (k2 - 0.45) / 0.45));
    it.ball.opacity = 0.92 * fade; it.lineMat.opacity = 0.75 * fade; it.g.visible = fade > 0.01;
    if (it.t >= 4.6) this.endIntro('done');
    return true;
  }
  endIntro(how = 'done') {
    const it = this.intro; if (!it) return;
    this.intro = null; this.anims.delete('intro');
    if (this._introSkip) { this.container.removeEventListener('pointerdown', this._introSkip, { capture: true }); this._introSkip = null; }
    this.scene.remove(it.g); this.scene.remove(it.beam);
    it.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); it.beam.geometry.dispose();
    this.camera.position.copy(it.p1); this.controls.target.copy(it.t1); this.controls.enabled = true; this.controls.update();
    if (this.container.dataset) this.container.dataset.intro = how;
    this.dirty = true;
  }

  focusEntity(planId, entity) {
    for (const o of this.pickables) {
      if (o.userData.entity === entity && o.userData.planId === planId) {
        const wp = o.getWorldPosition(V3());
        const dir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target).normalize();
        this.flyTo(wp.clone().addScaledVector(dir, 5).add(V3(0, 1.5, 0)), wp);
        this._flash = { obj: o, t: 0 }; this.anims.add('flash');
        return true;
      }
    }
    return false;
  }

  // camera cockpit: put the 3D camera where a real camera hangs
  lookThrough(planId, deviceId) {
    const d = this.dyn.find((x) => x.camera && x.d.id === deviceId && x.plan.id === planId);
    if (!d) return false;
    const fg = this.floorGroups.get(planId + ':' + d.floor.id); if (!fg) return false;
    if (!this.look) this.look = { pos: this.camera.position.clone(), target: this.controls.target.clone(), fov: this.camera.fov };
    const z = this._deviceZ(d.floor, d.d), a = d.d.angle || 0;
    const p = V3(d.d.x, z, d.d.y); fg.localToWorld(p);
    const dir = V3(Math.cos(a), -0.35, Math.sin(a)).normalize();
    this._cancelFly();
    this.controls.enabled = false;
    this.camera.fov = Math.min(110, d.d.fov || 90) * 0.8; this.camera.updateProjectionMatrix();
    this.camera.position.copy(p).addScaledVector(dir, 0.15);
    this.camera.lookAt(p.clone().addScaledVector(dir, 5));
    this.dirty = true;
    return true;
  }
  exitLook() {
    if (!this.look) return;
    this.camera.fov = this.look.fov; this.camera.updateProjectionMatrix();
    this.camera.position.copy(this.look.pos); this.controls.target.copy(this.look.target);
    this.look = null; this.controls.enabled = !this.walk.on; this.controls.update(); this.dirty = true;
  }
  // the media players behind a screen (TV, monitor): the one it shows now first, then its own and the others it may show (1.17)
  screenPlayers(planId, id) {
    const d = this.dyn.find((x) => x.kind === 'furniture' && x.f.id === id && (!planId || x.plan.id === planId));
    if (!d) return null;
    const all = [d.mediaShown, d.media, ...(d.mediaAlts || [])].filter((e, i, a) => e && a.indexOf(e) === i && e.startsWith('media_player.'));
    return all.length && (d.parts && d.parts.screen || domainOf(d.f.entity) === 'media_player') ? all : null;
  }
  cameraDevices() { return this.dyn.filter((x) => x.camera).map((x) => ({ planId: x.plan.id, id: x.d.id, entity: x.d.entity, motion: x.d.motion, name: this.client ? this.client.name(x.d.entity) : x.d.entity })); }

  setAutoRotate(on) { this.controls.autoRotate = !!on; this.controls.autoRotateSpeed = 0.5; if (on) this.anims.add('orbit'); else this.anims.delete('orbit'); }

  // ---------------------------------------------------------------- walk mode
  setWalk(on) {
    const w = this.walk;
    if (on && this.explode) { const f = sortedFloors(this.activePlan)[0]; this.view = { ...this.view, mode: 'floor', floorId: this.view.floorId || (f && f.id) }; this.rebuild(); this.updateStates(); }
    w.on = on;
    this.controls.enabled = !on;
    if (on) {
      const plan = this.activePlan;
      const floor = plan.floors.find((f) => f.id === this.view.floorId) || sortedFloors(plan)[0];
      let start = null;
      const room = this.view.roomId && plan.rooms.find((r) => r.id === this.view.roomId);
      const rr = room || plan.rooms.find((r) => r.floorId === floor.id);
      if (rr) { const lp = polyLabelPoint(rr.points); start = V3(lp[0], floor.elevation + 1.62, lp[1]); }
      else start = V3(5, floor.elevation + 1.62, 4);
      this.camera.position.copy(start);
      w.yaw = Math.atan2(-(this.controls.target.x - start.x), -(this.controls.target.z - start.z)); w.pitch = -0.1;
      this.anims.add('walk');
    } else {
      this.anims.delete('walk');
      this.frame();
    }
    this.dirty = true;
  }

  // ---------------------------------------------------------------- input
  _bindEvents() {
    this._onKey = (e) => {
      if (!this.walk.on) return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      this.walk.keys[e.key.toLowerCase()] = e.type === 'keydown';
    };
    window.addEventListener('keydown', this._onKey); window.addEventListener('keyup', this._onKey);
  }

  _bindPointer() {
    const el = this.renderer.domElement;
    const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
    const pickAt = (cx, cy) => {
      const r = el.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, this.camera);
      const hits = ray.intersectObjects(this.pickables.filter((o) => isVisible(o) && (this.moveMode || !o.userData.passive)), false);
      if (!hits.length) return null;
      if (this.moveMode) { const mv = hits.find((h) => ['furniture', 'device'].includes(h.object.userData.type)); if (mv) return { ...mv.object.userData, point: mv.point, object: mv.object }; }
      const nonRoom = hits.find((h) => h.object.userData.type !== 'room');
      const room = hits.find((h) => h.object.userData.type === 'room');
      const h = nonRoom && (!room || nonRoom.distance < room.distance + 4) ? nonRoom : room || hits[0];
      return { ...h.object.userData, point: h.point, object: h.object };
    };
    this.pickAt = pickAt;
    let down = null, timer = null, lastTap = 0;
    // fingers on the picture (1.18, like NeonPlan 3.5.2): with two of them it is a zoom, and nothing under them is tapped
    const fingers = new Set();
    this._fingers = fingers;
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.pointerType === 'touch') fingers.add(e.pointerId);
      // a finger that began on a label and now zooms or pans: OrbitControls gets it, but it never taps
      if (e.__fwd) { if (down) { down.moved = true; clearTimeout(timer); } return; }
      if (fingers.size + this._labelFingers() > 1) { if (down) { down.moved = true; clearTimeout(timer); if (down.adj) { down.adj = null; this.controls.enabled = true; } } this._labelsToCanvas(); return; }
      // asking for a spot (robot vacuum): taps pick a place, nothing is switched
      if (this.spotMode) { down = null; return; }
      const hit = pickAt(e.clientX, e.clientY);
      down = { x: e.clientX, y: e.clientY, hit, moved: false, long: false, adj: null };
      if (this.walk.on) { el.setPointerCapture(e.pointerId); return; }
      if (this.moveMode && hit && ['furniture', 'device'].includes(hit.type)) {
        const drag = this._startMove(hit);
        if (drag) { this.controls.enabled = false; el.setPointerCapture(e.pointerId); down.move = drag; return; }
      }
      const adjustable = hit && hit.entity && ['light', 'cover'].includes(domainOf(hit.entity));
      if (adjustable && this.h.getAdjustStart && (!this.h.canAdjust || this.h.canAdjust(hit))) { this.controls.enabled = false; down.adj = { start: this.h.getAdjustStart(hit), active: false }; el.setPointerCapture(e.pointerId); }
      clearTimeout(timer);
      if (hit) timer = setTimeout(() => { if (down && !down.moved) { down.long = true; this.h.onLongPress && this.h.onLongPress(hit, { x: e.clientX, y: e.clientY }); } }, 550);
    });
    el.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (this.walk.on) {
        this.walk.yaw -= (e.movementX || 0) * 0.005; this.walk.pitch = Math.max(-1.2, Math.min(1.2, this.walk.pitch - (e.movementY || 0) * 0.004));
        this.dirty = true; return;
      }
      // a shaky finger is still a tap; swiping a lamp or a blind only starts after 18 px (NeonPlan 3.5.2) – let go before, it is a tap
      const slop = down.adj ? 18 : e.pointerType === 'touch' ? 12 : 7;
      if (Math.hypot(dx, dy) > slop) { down.moved = true; clearTimeout(timer); }
      if (down.move) { if (down.moved) this._dragMove(down.move, e.clientX, e.clientY); return; }
      if (down.adj && down.moved) {
        if (!down.adj.active && Math.abs(dy) < Math.abs(dx)) { this.controls.enabled = true; down.adj = null; return; }
        down.adj.active = true;
        const v = Math.max(0, Math.min(1, down.adj.start - dy / 160));
        down.adj.value = v;
        this.h.onAdjustPreview && this.h.onAdjustPreview(down.hit, v, { x: e.clientX, y: e.clientY });
      }
    });
    const up = (e) => {
      fingers.delete(e.pointerId); onLabel.delete(e.pointerId);
      clearTimeout(timer);
      if (!down) return;
      const d = down; down = null;
      if (!this.walk.on) this.controls.enabled = true;
      if (this.walk.on) return;
      if (d.move) {
        const m = d.move; this.moving = null;
        if (d.moved || m.drot) { this.h.onMoveObject && this.h.onMoveObject(m.hit, { dx: m.dx || 0, dy: m.dy || 0, drot: m.drot || 0 }); return; }
        this.h.onPick && this.h.onPick(d.hit, { x: e.clientX, y: e.clientY }); return;
      }
      if (d.adj && d.adj.active) { this.h.onAdjust && this.h.onAdjust(d.hit, d.adj.value); return; }
      if (d.moved || d.long || e.type === 'pointercancel') return;
      const now = performance.now();
      if (now - lastTap < 320 && d.hit && d.hit.type === 'room') { this.h.onDouble && this.h.onDouble(d.hit); lastTap = 0; return; }
      lastTap = now;
      this.h.onPick && this.h.onPick(d.hit, { x: e.clientX, y: e.clientY });
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    // fingers on a label, a pin or a glass card (1.18, like NeonPlan 3.5.2): they never reached the picture, so on a phone the
    // house could be turned but hardly zoomed. A finger there that pans, or that is joined by a second one, is handed to the
    // picture (OrbitControls captures it from then on); the label under it is not tapped.
    const onLabel = new Map(); let swallow = 0;
    const hand = (src, type) => {
      const ev = new PointerEvent(type, { pointerId: src.pointerId, pointerType: 'touch', isPrimary: src.isPrimary, clientX: src.clientX, clientY: src.clientY, screenX: src.screenX, screenY: src.screenY, button: 0, buttons: 1, width: src.width, height: src.height, pressure: src.pressure || 0.5, bubbles: true, cancelable: true, composed: true });
      ev.__fwd = true; el.dispatchEvent(ev);
    };
    this._labelFingers = () => [...onLabel.values()].filter((t) => !t.sent).length;
    this._labelsToCanvas = () => { for (const t of onLabel.values()) if (!t.sent) { t.sent = true; swallow = performance.now(); hand(t.e, 'pointerdown'); } };
    const L = this.labelLayer;
    L.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch') return;
      onLabel.set(e.pointerId, { e, x: e.clientX, y: e.clientY, sent: false });
      if (fingers.size + onLabel.size > 1) { if (down) { down.moved = true; clearTimeout(timer); } this._labelsToCanvas(); }
    }, true);
    L.addEventListener('pointermove', (e) => {
      const t = onLabel.get(e.pointerId); if (!t) return;
      if (t.sent) { hand(e, 'pointermove'); return; } // only if the browser did not hand the pointer to the picture itself
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 12) { this._labelsToCanvas(); hand(e, 'pointermove'); }
    }, true);
    const offLabel = (e) => { const t = onLabel.get(e.pointerId); onLabel.delete(e.pointerId); if (t && t.sent) hand(e, e.type); };
    L.addEventListener('pointerup', offLabel, true); L.addEventListener('pointercancel', offLabel, true);
    L.addEventListener('click', (e) => { if (performance.now() - swallow < 600) { e.stopPropagation(); e.preventDefault(); } }, true);
    el.addEventListener('wheel', (e) => {
      if (!this.moving) return;
      e.preventDefault(); e.stopPropagation();
      this._dragRotate(this.moving, e.deltaY > 0 ? 1 : -1);
    }, { passive: false, capture: true });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); const hit = pickAt(e.clientX, e.clientY); if (hit) this.h.onLongPress && this.h.onLongPress(hit, { x: e.clientX, y: e.clientY }); });
  }

  // ---------------------------------------------------------------- moving objects in 3D
  setMoveMode(on) { this.moveMode = !!on; this.dirty = true; }
  _startMove(hit) {
    const fg = this.floorGroups.get(hit.planId + ':' + hit.floorId); if (!fg) return null;
    // every scene object belonging to the item moves along (devices are several siblings)
    const roots = new Set();
    for (const o of this.pickables) if (o.userData.id === hit.id) { let r = o; while (r.parent && r.parent !== fg) r = r.parent; roots.add(r); }
    if (hit.type === 'device') {
      const dy = this.dyn.find((x) => x.d && x.d.id === hit.id);
      if (dy) for (const k of ['sprite', 'led', 'mesh', 'bulb', 'group']) { let r = dy[k]; while (r && r.parent && r.parent !== fg) r = r.parent; if (r && r.parent === fg) roots.add(r); }
    }
    if (!roots.size) return null;
    fg.updateMatrixWorld(true);
    const y = new THREE.Vector3(); fg.getWorldPosition(y);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y.y);
    const start = new THREE.Vector3(hit.point.x, y.y, hit.point.z);
    const m = { hit, fg, plane, roots: [...roots].map((r) => ({ r, x: r.position.x, z: r.position.z, ry: r.rotation.y })), start, dx: 0, dy: 0, drot: 0 };
    this.moving = m;
    return m;
  }
  _planeHit(plane, _unused, cx, cy) {
    const el = this.renderer.domElement, r = el.getBoundingClientRect();
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), this.camera);
    const out = new THREE.Vector3();
    return ray.ray.intersectPlane(plane, out) ? out : null;
  }
  _dragMove(m, cx, cy) {
    const p = this._planeHit(m.plane, null, cx, cy); if (!p || !m.start) return;
    const a = m.fg.worldToLocal(m.start.clone()), b = m.fg.worldToLocal(p.clone());
    const snap = (v) => Math.round(v / 0.05) * 0.05;
    m.dx = snap(b.x - a.x); m.dy = snap(b.z - a.z);
    for (const it of m.roots) { it.r.position.x = it.x + m.dx; it.r.position.z = it.z + m.dy; }
    this.dirty = true;
  }
  _dragRotate(m, dir) {
    if (m.hit.type !== 'furniture') return;
    m.drot += dir * Math.PI / 12;
    for (const it of m.roots) it.r.rotation.y = it.ry - m.drot;
    this.dirty = true;
  }

  // ---------------------------------------------------------------- loop
  _loop(now) {
    this._raf = requestAnimationFrame(this._loop);
    if (this.quality === 'low' && now - this._last < 31) return; // Sparsam: 30 pictures a second are plenty
    const dt = Math.min(0.1, (now - this._last) / 1000); this._last = now;
    if (now - (this._fpsT || 0) > 1000) { this.fps = Math.round(((this._fpsN || 0) * 1000) / (now - (this._fpsT || now - 1000))); this._fpsN = 0; this._fpsT = now; }
    let animating = this._animate(dt, now / 1000);
    const changed = this.controls.enabled && !this.look ? this.controls.update(dt) : false;
    if (!(animating || changed || this.dirty)) return;
    if (this.styleB && (changed || animating || this.blendT.all < 0)) this._updateBlend();
    this._updateGlassWalls();
    if (this.sky) this.sky.draw();
    this.dirty = false;
    this._fpsN = (this._fpsN || 0) + 1;
    if (this.autoMode) this._watchPerf(now);
    if (Look.frame(this, THREE)) { if (this.composer && this.bloom && this.bloom.strength > 0.04) this.composer.render(dt); else this.renderer.render(this.scene, this.camera); }
    this._updateLabels();
  }

  _animate(dt, t) {
    let any = false;
    // the sky moves on slowly (stars, moon); on the tablet level it stays a still picture
    if (this.sky && this.quality !== 'low') {
      this._skyT = (this._skyT || 0) + dt; if (this._skyT > 30) { this._skyT = 0; this.sky.update(); this.dirty = true; }
      // twinkling stars and drifting clouds: a new picture four times a second
      if (this.sky.animating) { this._skyTick = (this._skyTick || 0) + dt; if (this._skyTick > (this.quality === 'medium' ? 0.5 : 0.25)) { this._skyTick = 0; this.dirty = true; } }
    }
    if (this.addons.group) any = this.addons.animate(dt, t) || any;
    if (this.look) any = true;
    if (!this.anims.size && !any) return false;
    for (const a of [...this.anims]) {
      if (a === 'fly') {
        const f = this._fly; if (!f) { this.anims.delete(a); continue; }
        f.t += dt / f.dur; const k = ease(Math.min(1, f.t));
        this.camera.position.lerpVectors(f.p0, f.p1, k); this.controls.target.lerpVectors(f.t0, f.t1, k);
        if (f.t >= 1) { this._fly = null; this.anims.delete(a); }
        any = true; continue;
      }
      if (a === 'intro') { this._stepIntro(dt); any = true; continue; }
      if (a === 'orbit') { any = true; continue; }
      if (a === 'alerts') {
        let has = false;
        for (const e of this.rooms.values()) if (e.alert) {
          has = true; const p = 0.5 + 0.5 * Math.sin(t * 6);
          e.mat.emissive.setRGB(0.9 * p, 0.05, 0.1 * p);
        }
        if (!has) this.anims.delete(a);
        any = true; continue;
      }
      if (a === 'flash') {
        const f = this._flash; f.t += dt;
        const vis = Math.floor(f.t * 6) % 2 === 0;
        f.obj.scale.setScalar(vis ? 1.35 : 1);
        if (f.t > 1.6) { f.obj.scale.setScalar(1); this.anims.delete(a); }
        any = true; continue;
      }
      if (a === 'walk') {
        const w = this.walk, k = w.keys;
        let fwd = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0) + w.input.y;
        let side = (k.d ? 1 : 0) - (k.a ? 1 : 0) + w.input.x;
        if (k.arrowleft) w.yaw += dt * 1.6; if (k.arrowright) w.yaw -= dt * 1.6;
        if (k.q) w.yaw += dt * 1.6; if (k.e) w.yaw -= dt * 1.6;
        const sp = 2.2 * dt;
        const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw);
        this.camera.position.x += (fx * fwd - fz * side) * sp;
        this.camera.position.z += (fz * fwd + fx * side) * sp;
        const look = V3(this.camera.position.x + fx * Math.cos(w.pitch), this.camera.position.y + Math.sin(w.pitch), this.camera.position.z + fz * Math.cos(w.pitch));
        this.camera.lookAt(look);
        any = true; continue;
      }
      // dynamic objects
      let busy = false;
      if (a.kind === 'opening') {
        if (a.pivots || a.slide || a.sash || a.garage || a.topHung) {
          a.cur += Math.sign(a.target - a.cur) * Math.min(Math.abs(a.target - a.cur), dt * 1.6);
          if (a.pivots) for (const p of a.pivots) p.rotation.y = p.userData.sign * a.cur;
          if (a.slide) a.slide.position.x = -a.slideW * a.cur;
          if (a.topHung) a.topHung.rotation.x = 0.55 * a.cur;
          if (a.sash) Render.sash(a);
          if (a.garage) { a.garage.scale.y = Math.max(0.02, 1 - a.cur); a.garage.position.y = a.garageH - (a.garageH * Math.max(0.02, 1 - a.cur)) / 2; }
          busy = a.cur !== a.target;
          if (!busy && a.pivots) this._reportDoors();
        }
        busy = Render.animate(a, dt) || busy;
        if (a.blind && a.blindTarget != null && a.blindCur !== a.blindTarget) {
          a.blindCur += Math.sign(a.blindTarget - a.blindCur) * Math.min(Math.abs(a.blindTarget - a.blindCur), dt * 0.8);
          this._setBlind(a, a.blindCur); busy = busy || a.blindCur !== a.blindTarget;
        }
      } else if (a.kind === 'furniture') {
        const p = a.parts;
        if (p.gates) busy = moveGates(a, dt);
        if (p.door) { a.cur = a.cur || 0; a.cur += Math.sign(a.target - a.cur) * Math.min(Math.abs(a.target - a.cur), dt * 2); p.door.rotation.y = (p.doorMax || -1.6) * a.cur; busy = a.cur !== a.target; }
        if (p.spin && a.spinning) { p.spin.rotation.z += dt * 6; busy = true; }
        if (p.spinY && a.spinningY) { p.spinY.rotation.y += dt * 7; busy = true; }
        if (p.drawer && a.drawerTarget != null) { a.drawerCur = a.drawerCur || 0; a.drawerCur += Math.sign(a.drawerTarget - a.drawerCur) * Math.min(Math.abs(a.drawerTarget - a.drawerCur), dt * 2); p.drawer.position.z = a.f.d / 2 - 0.025 + a.drawerCur * a.f.d * 0.6; busy = busy || a.drawerCur !== a.drawerTarget; }
        if (p.leds && a.blink) { p.leds.forEach((l, i) => (l.material.emissiveIntensity = Math.sin(t * (7 + i * 3.1) + i) > -0.2 ? 2 : 0.2)); busy = true; }
        if (p.flicker && a.flick) { p.glow.material.emissiveIntensity = (1.2 + 0.5 * Math.sin(t * 13) * Math.sin(t * 7.7)) * this.style.glow; busy = true; }
        if (p.mower && a.mowing) {
          const lawn = (a.plan.garden || []).find((g) => g.kind === 'lawn');
          if (lawn) {
            const b2 = bounds(lawn.points), lane = 0.6, wl = b2.maxX - b2.minX - 1, lanes = Math.max(1, Math.floor((b2.maxY - b2.minY - 1) / lane));
            const per = wl / 0.4, tt = (t % (lanes * per)), li = Math.floor(tt / per), fr = (tt % per) / per;
            const x = b2.minX + 0.5 + (li % 2 ? 1 - fr : fr) * wl, z = b2.minY + 0.5 + li * lane;
            const inv = new THREE.Matrix4().copy(a.group.matrixWorld).invert();
            const fg = this.floorGroups.get(a.plan.id + ':' + a.floor.id);
            const wp = V3(x, 0, z); if (fg) fg.localToWorld(wp);
            const lp = wp.applyMatrix4(inv); p.mower.position.set(lp.x, 0, lp.z);
          }
          busy = true;
        }
        if (a.playing && p.screen) { const k = 0.9 + 0.5 * Math.sin(t * 7.3) * Math.sin(t * 3.1); p.screen.material.emissiveIntensity = k * this.style.glow; p.screen.material.emissive.setHSL((t * 0.03) % 1, 0.6, 0.55); busy = true; }
        if (a.playing && a.f.kind === 'speaker') { a.group.scale.setScalar(1 + 0.03 * Math.sin(t * 12)); busy = true; }
      } else if (a.kind === 'device') {
        if (a.vacuum && a.cleaning) {
          a.t += dt;
          const room = a.room || a.floorRooms[0];
          if (room) {
            const b = bounds(room.points);
            // boustrophedon lanes inside the room bounds
            const lane = 0.4, w = b.maxX - b.minX - 0.4, hgt = b.maxY - b.minY - 0.4;
            const lanes = Math.max(1, Math.floor(hgt / lane));
            const speed = 0.35, per = w / speed;
            const total = a.t % (lanes * per);
            const li = Math.floor(total / per), f = (total % per) / per;
            const x = b.minX + 0.2 + (li % 2 === 0 ? f : 1 - f) * w, z = b.minY + 0.2 + li * lane;
            if (pointInPoly([x, z], room.points)) a.robot.position.set(x, a.home.y, z);
          }
          busy = true;
        }
        if (a.playing && a.mesh) { a.mesh.scale.setScalar(1 + 0.06 * Math.abs(Math.sin(t * 9))); busy = true; }
      }
      if (!busy) this.anims.delete(a);
      any = any || busy;
    }
    return any;
  }

  _updateLabels() {
    if (!this.labels.length) return;
    const w = this.container.clientWidth, h = this.container.clientHeight;
    const v = new THREE.Vector3();
    for (const l of this.labels) {
      if (l.hidden || !isVisible(l.anchor)) { l.el.style.display = 'none'; continue; }
      l.anchor.getWorldPosition(v);
      const dist = v.distanceTo(this.camera.position);
      v.project(this.camera);
      if (v.z > 1 || v.z < -1 || (dist > 70 && !this.settings?.tablet)) { l.el.style.display = 'none'; continue; }
      l.el.style.display = '';
      l.el.style.transform = `translate(-50%,-50%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
    }
    Household.place(this);
  }

  screenshot() { this.dirty = true; this._loop(performance.now()); return this.renderer.domElement.toDataURL('image/png'); }

  dispose() {
    cancelAnimationFrame(this._raf);
    window.removeEventListener('keydown', this._onKey); window.removeEventListener('keyup', this._onKey);
    this._ro && this._ro.disconnect();
    this._dispose();
    this.controls.dispose(); this.renderer.dispose(); this.renderer.domElement.remove(); this.labelLayer.remove();
  }
}

function distToSegPt(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
function isVisible(o) { while (o) { if (!o.visible) return false; o = o.parent; } return true; }
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
