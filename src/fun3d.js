// Live presence (Bluetooth room trackers), pets and seasonal packs
import * as THREE from 'three';
import { glowTexture } from './furniture3d.js';
import { roomAt } from './logic.js';
import { deriveWalls, sortedFloors, planBounds, polyArea } from './model.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
import { presenceTrackers, trackerArea, roomOfTracker, activeSeason, SEASONS } from './presence.js';
export { presenceTrackers, trackerArea, roomOfTracker, activeSeason, SEASONS };

// ------------------------------------------------------------------ 3D
export class Fun {
  constructor(addons, Tag) { this.ad = addons; this.Tag = Tag; this.figs = new Map(); }
  get sc() { return this.ad.sc; }
  mats(m) { this.sc.mats.push(m); return m; }

  build(group) {
    this.group = new THREE.Group(); group.add(this.group);
    this.figs.clear(); this.rockets = []; this.bulbs = []; this.flames = []; this.bats = [];
    this.season = this.ad.enabled('fun') ? activeSeason(this.ad.cfg.fun || {}) : null;
    if (this.season === 'halloween') this._halloween();
    if (this.season === 'christmas') this._christmas();
    if (this.season === 'newyear') { this._christmas(true); this.fireworks = true; } else this.fireworks = false;
  }

  _plan() { return this.sc.activePlan; }
  _world(plan, floor, x, y, h) { const g = this.sc.floorGroups.get(plan.id + ':' + floor.id); const v = V3(x, h, y); if (g) { g.updateMatrixWorld(true); g.localToWorld(v); } return v; }
  _ground(plan) { return sortedFloors(plan).find((f) => (f.elevation || 0) >= -0.5 && (f.elevation || 0) < 1) || plan.floors[0]; }
  _glow(color, size, pos, parent = this.group) {
    const sp = new THREE.Sprite(this.mats(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })));
    sp.scale.setScalar(size); sp.position.copy(pos); sp.raycast = () => {}; parent.add(sp); return sp;
  }
  _std(color, emissive = '#000', ei = 1) { return this.mats(new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(emissive), emissiveIntensity: ei, roughness: 0.7 })); }

  // pumpkins at the outside doors, bats around the roof
  _halloween() {
    const plan = this._plan(); if (!plan) return;
    const ground = this._ground(plan);
    const doors = plan.openings.filter((o) => o.floorId === ground.id && /door/.test(o.kind));
    const outside = doors.map((o) => {
      const n = [-Math.sin(o.angle), Math.cos(o.angle)];
      const a = roomAt(plan, ground.id, o.x + n[0] * 0.4, o.y + n[1] * 0.4), b = roomAt(plan, ground.id, o.x - n[0] * 0.4, o.y - n[1] * 0.4);
      if (a && b && !a.outdoor && !b.outdoor) return null;
      const s = a && !a.outdoor ? -1 : 1;
      return [o.x + n[0] * 0.75 * s + Math.cos(o.angle) * 0.7, o.y + n[1] * 0.75 * s + Math.sin(o.angle) * 0.7];
    }).filter(Boolean).slice(0, 4);
    if (!outside.length) { const b = planBounds(plan, ground.id); outside.push([b.minX - 0.6, b.maxY + 0.6], [b.maxX + 0.6, b.maxY + 0.6]); }
    const skin = this._std('#ff7a00', '#ff4d00', 0.25);
    for (const [x, y] of outside) {
      const p = this._world(plan, ground, x, y, 0.2);
      const pk = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), skin); pk.scale.set(1, 0.8, 1); pk.position.copy(p); pk.raycast = () => {}; this.group.add(pk);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.08, 6), this._std('#3b5d1e')); stem.position.copy(p).add(V3(0, 0.2, 0)); this.group.add(stem);
      this.flames.push(this._glow('#ffb347', 0.9, p.clone().add(V3(0, 0.02, 0))));
    }
    const top = sortedFloors(plan).slice(-1)[0], b = planBounds(plan, ground.id);
    const c = this._world(plan, top, (b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (top.height || 2.6) + 2.2);
    const wing = this._std('#120a18', '#5b1a7a', 0.6);
    for (let i = 0; i < 7; i++) {
      const bat = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), wing); bat.add(body);
      for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.01, 0.12), wing); w.position.x = s * 0.15; bat.add(w); bat.userData['w' + s] = w; }
      this.group.add(bat);
      this.bats.push({ g: bat, c, r: Math.max(b.maxX - b.minX, b.maxY - b.minY) * 0.45 + 1 + Math.random() * 2, a: Math.random() * 7, sp: 0.5 + Math.random() * 0.5, h: Math.random() * 1.6 });
    }
  }

  // fairy lights along the eaves and a lit tree in the biggest room
  _christmas(onlyLights = false) {
    const plan = this._plan(); if (!plan) return;
    const floors = sortedFloors(plan).filter((f) => (f.elevation || 0) >= -0.5);
    const top = floors[floors.length - 1] || plan.floors[0];
    const walls = deriveWalls(plan, top.id).filter((w) => w.exterior);
    const cols = ['#ff2a2a', '#2bff88', '#ffd60a', '#00b7ff', '#ff9f43'];
    let n = 0;
    for (const w of walls) {
      const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), k = Math.max(1, Math.round(L / 0.45));
      for (let i = 0; i <= k; i++) {
        if (n > 400) break;
        const t = i / k, x = w.a[0] + (w.b[0] - w.a[0]) * t, y = w.a[1] + (w.b[1] - w.a[1]) * t;
        const sag = Math.sin(t * Math.PI) * 0.08;
        const sp = this._glow(cols[n % cols.length], 0.42, this._world(plan, top, x, y, (top.height || 2.6) - 0.05 - sag));
        this.bulbs.push({ sp, ph: n * 0.7 }); n++;
      }
    }
    if (onlyLights) return;
    const ground = this._ground(plan);
    const rooms = plan.rooms.filter((r) => r.floorId === ground.id && !r.outdoor && r.points.length >= 3);
    const room = rooms.sort((a, b) => Math.abs(polyArea(b.points)) - Math.abs(polyArea(a.points)))[0];
    if (!room) return;
    const bb = room.points.reduce((a, p) => ({ minX: Math.min(a.minX, p[0]), minY: Math.min(a.minY, p[1]), maxX: Math.max(a.maxX, p[0]), maxY: Math.max(a.maxY, p[1]) }), { minX: 1e9, minY: 1e9, maxX: -1e9, maxY: -1e9 });
    let pos = [bb.maxX - 0.7, bb.minY + 0.7];
    if (!roomAt(plan, ground.id, pos[0], pos[1])) pos = [(bb.minX + bb.maxX) / 2, (bb.minY + bb.maxY) / 2];
    const base = this._world(plan, ground, pos[0], pos[1], 0);
    const tree = new THREE.Group(); tree.position.copy(base); this.group.add(tree);
    const green = this._std('#0f5a2a', '#0b3d1d', 0.4);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 8), this._std('#5a3a1a')); trunk.position.y = 0.15; tree.add(trunk);
    [[0.55, 0.8, 0.6], [0.45, 0.7, 1.05], [0.32, 0.6, 1.45]].forEach(([r, h, y]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), green); c.position.y = y; c.raycast = () => {}; tree.add(c); });
    this.bulbs.push({ sp: this._glow('#fff2a8', 0.7, V3(0, 1.85, 0), tree), ph: 0, star: true });
    for (let i = 0; i < 18; i++) { const a = i * 2.4, y = 0.4 + (i / 18) * 1.3, r = 0.5 * (1 - (y - 0.3) / 1.6) + 0.04; this.bulbs.push({ sp: this._glow(cols[i % cols.length], 0.22, V3(Math.cos(a) * r, y, Math.sin(a) * r), tree), ph: i }); }
  }

  // people and pets walking to the room their tracker reports
  update() {
    const sc = this.sc, c = sc.client, plan = this._plan();
    if (!this.group || !plan) return;
    const on = this.ad.enabled('presence');
    const trackers = on ? presenceTrackers(c, this.ad.cfg.presence || {}) : [];
    const live = new Set(), perRoom = new Map();
    for (const t of trackers) {
      const e = roomOfTracker(sc, c, t, plan.id); if (!e) continue;
      live.add(t.id);
      const k = e.key; const i = perRoom.get(k) || 0; perRoom.set(k, i + 1);
      let f = this.figs.get(t.id);
      if (!f) { f = this._figure(t); this.figs.set(t.id, f); }
      const ang = i * 2.1, r = i ? 0.55 : 0.15;
      f.target = this._world(e.plan, e.floor, e.lp[0] + Math.cos(ang) * r - 0.4, e.lp[1] + Math.sin(ang) * r + 0.35, 0.02);
      f.room = e; f.g.visible = e.mesh.visible !== false && sc.floorGroups.get(e.plan.id + ':' + e.floor.id).visible !== false;
      if (!f.pos) { f.pos = f.target.clone(); f.g.position.copy(f.pos); }
      f.tag.set([(t.pet ? (t.pet === 'cat' ? '🐈 ' : '🐕 ') : '') + t.name, e.room.name], t.color);
    }
    for (const [id, f] of this.figs) if (!live.has(id)) { f.g.visible = false; f.tag.set(null); f.room = null; }
    // the generic room figure steps aside where a named person stands
    this.namedRooms = new Set([...this.figs.values()].filter((f) => f.room && !f.t.pet).map((f) => f.room.key));
  }

  _figure(t) {
    const g = new THREE.Group(); this.group.add(g);
    const mat = this.mats(new THREE.MeshStandardMaterial({ color: '#111', emissive: new THREE.Color(t.color), emissiveIntensity: this.sc.style.solid ? 0.7 : 1.5, transparent: true, opacity: 0.9 }));
    const add = (geo, x, y, z, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.raycast = () => {}; g.add(m); return m; };
    let h = 1.75;
    if (t.pet === 'dog') {
      add(new THREE.BoxGeometry(0.5, 0.22, 0.2), 0, 0.32, 0); add(new THREE.BoxGeometry(0.18, 0.16, 0.16), 0.3, 0.46, 0);
      for (const [x, z] of [[-0.18, -0.07], [-0.18, 0.07], [0.18, -0.07], [0.18, 0.07]]) add(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 6), x, 0.11, z);
      const tail = add(new THREE.CylinderGeometry(0.02, 0.015, 0.2, 6), -0.3, 0.45, 0); tail.rotation.z = 0.8; g.userData.tail = tail; h = 0.75;
    } else if (t.pet === 'cat') {
      add(new THREE.SphereGeometry(0.15, 10, 8), 0, 0.18, 0, 1.5, 0.9, 0.9); add(new THREE.SphereGeometry(0.09, 10, 8), 0.2, 0.3, 0);
      for (const z of [-0.04, 0.04]) add(new THREE.ConeGeometry(0.03, 0.07, 4), 0.22, 0.4, z);
      const tail = add(new THREE.CylinderGeometry(0.018, 0.012, 0.3, 6), -0.25, 0.3, 0); tail.rotation.z = 0.5; g.userData.tail = tail; h = 0.6;
    } else {
      add(new THREE.CylinderGeometry(0.13, 0.17, 1.1, 12), 0, 0.55, 0); add(new THREE.SphereGeometry(0.13, 12, 10), 0, 1.32, 0);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 24).rotateX(-Math.PI / 2), this.mats(new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide })));
    ring.position.y = 0.02; ring.raycast = () => {}; g.add(ring);
    const tag = new this.Tag(g, V3(0, h + 0.25, 0), this.sc.mats); tag.sprite.scale.set(1.3, 0.4, 1);
    return { g, t, tag, mat, ring, pos: null, target: null, walk: 0 };
  }

  animate(dt, t) {
    let any = false;
    for (const f of this.figs.values()) {
      if (!f.g.visible || !f.target) continue;
      const dx = f.target.x - f.pos.x, dz = f.target.z - f.pos.z; let dy = f.target.y - f.pos.y;
      const flat = Math.hypot(dx, dz);
      // floors are stacked: walk across first, then rise or sink
      if (Math.abs(dy) > 0.3 && flat > 0.05) dy = 0;
      const L = Math.hypot(dx, dy, dz);
      if (L > 0.02) {
        const k = Math.min(L, dt * (f.t.pet ? 1.8 : 1.3)) / L;
        f.pos.set(f.pos.x + dx * k, f.pos.y + dy * k, f.pos.z + dz * k);
        if (flat > 0.02) f.g.rotation.y = Math.atan2(-dz, dx) + (f.t.pet ? 0 : Math.PI / 2);
        f.walk += dt * 8; any = true;
      }
      f.g.position.copy(f.pos); f.g.position.y += Math.abs(Math.sin(f.walk)) * (L > 0.02 ? 0.04 : 0);
      f.ring.material.opacity = 0.45 + 0.3 * Math.sin(t * 3); any = true;
      if (f.g.userData.tail) f.g.userData.tail.rotation.x = Math.sin(t * (f.t.pet === 'dog' ? 12 : 3)) * 0.5;
    }
    this.flames.forEach((fl, i) => { fl.material.opacity = 0.65 + 0.35 * Math.sin(t * 13 + i * 2) * Math.sin(t * 7.3 + i); any = true; });
    for (const b of this.bats) {
      b.a += dt * b.sp; b.g.position.set(b.c.x + Math.cos(b.a) * b.r, b.c.y + b.h + Math.sin(b.a * 3) * 0.3, b.c.z + Math.sin(b.a) * b.r);
      b.g.rotation.y = -b.a; const fl = Math.sin(t * 18 + b.a) * 0.7; b.g.userData['w-1'].rotation.z = fl; b.g.userData.w1.rotation.z = -fl; any = true;
    }
    for (const b of this.bulbs) { b.sp.material.opacity = b.star ? 0.8 + 0.2 * Math.sin(t * 2) : 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.6 + b.ph)); any = true; }
    if (this.fireworks) { this._fireworks(dt); any = true; }
    return any;
  }

  _fireworks(dt) {
    const plan = this._plan(); if (!plan) return;
    this.nextRocket = (this.nextRocket ?? 0) - dt;
    if (this.nextRocket <= 0 && this.rockets.length < 6) {
      this.nextRocket = 0.6 + Math.random() * 1.4;
      const g = this._ground(plan), b = planBounds(plan, g.id);
      const x = b.minX - 3 + Math.random() * (b.maxX - b.minX + 6), y = b.minY - 3 + Math.random() * (b.maxY - b.minY + 6);
      const p = this._world(plan, g, x, y, 0.1), col = new THREE.Color().setHSL(Math.random(), 1, 0.6);
      const head = this._glow(col, 0.5, p);
      this.rockets.push({ head, v: V3((Math.random() - 0.5) * 1.5, 14 + Math.random() * 5, (Math.random() - 0.5) * 1.5), fuse: 1 + Math.random() * 0.6, col });
    }
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      if (!r.burst) {
        r.head.position.addScaledVector(r.v, dt); r.v.y -= 6 * dt; r.fuse -= dt;
        if (r.fuse <= 0) {
          const N = 90, pos = new Float32Array(N * 3), vel = [];
          for (let k = 0; k < N; k++) { const d = V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(4 + Math.random() * 3); vel.push(d); pos.set([r.head.position.x, r.head.position.y, r.head.position.z], k * 3); }
          const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          const mat = this.mats(new THREE.PointsMaterial({ color: r.col, size: 0.35, map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
          r.pts = new THREE.Points(geo, mat); r.pts.frustumCulled = false; r.pts.raycast = () => {}; this.group.add(r.pts); r.vel = vel; r.burst = 1.8;
          this.group.remove(r.head);
        }
      } else {
        const a = r.pts.geometry.attributes.position;
        for (let k = 0; k < r.vel.length; k++) { const v = r.vel[k]; v.y -= 3 * dt; v.multiplyScalar(1 - dt * 0.8); a.setXYZ(k, a.getX(k) + v.x * dt, a.getY(k) + v.y * dt, a.getZ(k) + v.z * dt); }
        a.needsUpdate = true; r.burst -= dt; r.pts.material.opacity = Math.max(0, r.burst / 1.8);
        if (r.burst <= 0) { this.group.remove(r.pts); r.pts.geometry.dispose(); this.rockets.splice(i, 1); }
      }
    }
  }
}
