// Pro add-on pieces of NeonPlan 3.5.0, rebuilt for 3D Captain:
// - Kamera-Cockpit: people, cars and animals a camera sees stand as figures on the plot (Frigate: where they are, moving along)
// - Klang & Kino: notes fly from speaker to speaker when the music follows you
// - Haushalt Pro: a spot tapped in 3D becomes a zone for the robot vacuum (two-point calibration plan ↔ robot map)
import * as THREE from 'three';
import { pointInPoly } from './model.js';
import { CAM_COLORS as COLOR, cameraObjects, placeInView } from './pro.js';
export { planToRobot, spotCleanCall, cameraObjects, placeInView } from './pro.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
function figure(label, color, kit) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#0a0a14', emissive: new THREE.Color(color), emissiveIntensity: ['car', 'motorcycle', 'bicycle'].includes(label) ? 0.35 : 0.8, transparent: true, opacity: 0.85, roughness: 0.6 });
  kit.push(mat);
  if (label === 'person') {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 1.15, 12), mat); body.position.y = 0.58; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), mat); head.position.y = 1.36; g.add(head);
  } else if (['car', 'motorcycle', 'bicycle'].includes(label)) {
    const L = label === 'car' ? 4.2 : 1.8, W = label === 'car' ? 1.8 : 0.5;
    const b = new THREE.Mesh(new THREE.BoxGeometry(L, 0.6, W), mat); b.position.y = 0.45; g.add(b);
    if (label === 'car') { const t = new THREE.Mesh(new THREE.BoxGeometry(L * 0.55, 0.45, W * 0.9), mat); t.position.set(-L * 0.05, 0.98, 0); g.add(t); }
  } else {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.3, 0.25), mat); b.position.y = 0.35; g.add(b);
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), mat); h.position.set(0.35, 0.55, 0); g.add(h);
  }
  g.traverse((o) => { o.raycast = () => {}; });
  return g;
}

export class CamFigures {
  constructor(addons) { this.a = addons; this.items = new Map(); this.boxes = new Map(); this.noEvents = false; this.ask = 0; }
  get sc() { return this.a.sc; }

  // called on every state change
  update() {
    const sc = this.sc, c = sc.client, seen = new Set(), info = [];
    for (const d of sc.dyn) {
      if (!d.camera || !d.d || !d.d.entity || !d.plan) continue;
      const objs = cameraObjects(c, d.d.entity);
      if (objs.length) info.push(d.d.entity + ':' + objs.map((o) => o.label + '×' + o.n).join(','));
      const fg = sc.floorGroups.get(d.plan.id + ':' + d.floor.id); if (!fg) continue;
      // indoors on its own floor, outdoors on the ground
      const indoor = (d.plan.rooms || []).some((r) => r.floorId === d.floor.id && !r.outdoor && r.points && r.points.length > 2 && pointInPoly([d.d.x, d.d.y], r.points));
      const y = indoor ? 0.01 : -fg.position.y + 0.01;
      const boxes = this.boxes.get(d.d.entity) || {};
      for (const o of objs) for (let i = 0; i < o.n; i++) {
        const key = d.d.entity + ':' + o.label + ':' + i; seen.add(key);
        const box = (boxes[o.label] || [])[i];
        const [x, z] = placeInView(d.d, d.coneRange || d.d.range || 5, d.d.fov, box ? { box } : { i, n: o.n, label: o.label });
        let it = this.items.get(key);
        if (!it) {
          const g = figure(o.label, COLOR[o.label] || '#ff3fd8', sc.mats); fg.add(g);
          g.position.set(x, y, z); it = { g, fg }; this.items.set(key, it);
        }
        it.target = V3(x, y, z);
        it.g.rotation.y = -(d.d.angle || 0) + Math.PI;
      }
    }
    for (const [k, it] of this.items) if (!seen.has(k)) { it.fg.remove(it.g); it.g.traverse((o) => o.geometry && o.geometry.dispose()); this.items.delete(k); }
    if (sc.container && sc.container.dataset) sc.container.dataset.camfigures = info.join(' ');
    if (this.items.size) this._askFrigate();
  }

  // Frigate: in-progress events carry the box of the object – the figure stands where it really is
  _askFrigate() {
    const c = this.sc.client; if (this.noEvents || !c || !c.call || c.demo || Date.now() - this.ask < 2500) return;
    this.ask = Date.now();
    const cams = [...new Set([...this.items.keys()].map((k) => k.split(':')[0]))];
    const inst = (this.a.cfg.cockpit && this.a.cfg.cockpit.frigate) || 'frigate';
    Promise.all(cams.map((cam) => c.call({ type: 'frigate/events/get', instance_id: inst, cameras: [cam.split('.')[1]], limit: 12, decode_json: true }).then((r) => {
      const list = typeof r === 'string' ? JSON.parse(r) : r;
      const by = {};
      for (const e of Array.isArray(list) ? list : []) {
        if (e.end_time) continue;
        const box = (e.data && e.data.box) || e.box;
        if (Array.isArray(box) && box.length === 4 && box.every((v) => v >= 0 && v <= 1.0001)) (by[e.label] = by[e.label] || []).push(box);
      }
      this.boxes.set(cam, by);
    }))).then(() => this.update()).catch(() => { this.noEvents = true; });
  }

  // figures walk smoothly to their new place
  animate(dt) {
    let any = false;
    for (const it of this.items.values()) {
      if (!it.target) continue;
      const d = it.target.clone().sub(it.g.position), l = d.length();
      if (l > 0.01) { it.g.position.addScaledVector(d, Math.min(1, dt * 2.5)); any = true; }
    }
    return any;
  }
}

// ---------------------------------------------------------------- notes flying between speakers
let noteTex = null;
function noteTexture() {
  if (noteTex) return noteTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'); x.fillStyle = '#ffffff'; x.font = 'bold 48px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('♪', 32, 34);
  noteTex = new THREE.CanvasTexture(c); return noteTex;
}
export class Notes {
  constructor(addons) { this.a = addons; this.flights = []; }
  // world position of the plan object that plays this media player
  where(eid) {
    const sc = this.a.sc;
    for (const d of sc.dyn) {
      const e = d.media || (d.f && d.f.entity) || (d.d && d.d.entity);
      if (e !== eid) continue;
      const o = d.group || d.mesh || d.led; if (!o) continue;
      const v = V3(0, 0, 0); o.getWorldPosition(v); v.y += 0.6; return v;
    }
    return null;
  }
  fly(from, to) {
    const sc = this.a.sc, a = this.where(from), b = this.where(to);
    if (!a || !b) return false;
    for (let i = 0; i < 7; i++) {
      const m = new THREE.SpriteMaterial({ map: noteTexture(), color: i % 2 ? '#ff3fd8' : '#00e5ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); sc.mats.push(m);
      const sp = new THREE.Sprite(m); sp.scale.setScalar(0.45); sp.raycast = () => {}; this.a.group.add(sp);
      this.flights.push({ sp, a, b, t: -i * 0.18, side: (Math.random() - 0.5) * 0.8 });
    }
    if (sc.container && sc.container.dataset) sc.container.dataset.notes = from + '>' + to;
    sc.dirty = true; return true;
  }
  animate(dt) {
    if (!this.flights.length) return false;
    for (const f of this.flights) {
      f.t += dt / 1.8; const k = Math.max(0, Math.min(1, f.t));
      f.sp.visible = f.t > 0;
      f.sp.position.lerpVectors(f.a, f.b, k); f.sp.position.y += Math.sin(k * Math.PI) * 1.6; f.sp.position.x += Math.sin(k * Math.PI * 2) * f.side * 0.3;
      f.sp.material.opacity = k < 0.85 ? 1 : (1 - k) / 0.15;
    }
    const done = this.flights.filter((f) => f.t >= 1);
    for (const f of done) this.a.group.remove(f.sp);
    this.flights = this.flights.filter((f) => f.t < 1);
    return true;
  }
}

