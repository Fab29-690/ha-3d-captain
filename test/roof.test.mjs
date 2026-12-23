import assert from 'node:assert/strict';
import { roofPart, dormerTris, partFrame, ROOF_SHAPES } from '../src/roof3d.js';
import { filterPlanRooms, demoPlan } from '../src/model.js';
const base = { x: 5, y: 4, w: 10, d: 8, rot: 0, pitch: 45, overhang: 0 };
for (const type of Object.keys(ROOF_SHAPES)) {
  const r = roofPart({ ...base, type }, 3);
  assert.ok(r.tris.length >= 9 && r.tris.length % 3 === 0, type + ' tris');
  for (const p of r.tris) assert.ok(p.every(Number.isFinite), type + ' finite');
  const top = r.heightAt(5, 4), eave = r.heightAt(5, 0.01);
  assert.ok(top >= 3 && eave >= 3 - 1e-6, type + ' heights ' + top + ' ' + eave);
  if (!['flat', 'parapet', 'pent'].includes(type)) assert.ok(top > eave + 1, type + ' ridge above eave');
  assert.equal(r.heightAt(50, 50), null);
  assert.ok(r.south && r.south.length === 4, type + ' south face');
}
// 45° gable over 8 m depth: ridge 4 m above the eave
const g = roofPart({ ...base, type: 'gable' }, 3);
assert.ok(Math.abs(g.heightAt(5, 4) - 7) < 1e-6);
assert.ok(Math.abs(g.heightAt(5, 2) - 5) < 1e-6);
// rotated part: ridge runs along y now
const rr = roofPart({ ...base, type: 'gable', rot: Math.PI / 2 }, 0);
assert.ok(Math.abs(rr.heightAt(5, 8.9) - rr.heightAt(5, 4)) < 1e-6, 'ridge along y');
assert.ok(rr.heightAt(1.5, 4) < rr.heightAt(5, 4), 'slope across x');
const fr = partFrame({ x: 1, y: 2, rot: 0.7 }); const [u, v] = fr.toLocal(...fr.toWorld(3, -2)); assert.ok(Math.abs(u - 3) < 1e-9 && Math.abs(v + 2) < 1e-9);
// dormer on the south slope sits on the roof
const d = dormerTris({ x: 5, y: 6, w: 1.6, depth: 2, h: 1.3 }, { ...base, type: 'gable' }, g, 3);
assert.ok(d.tris.length > 12 && d.glass.length === 4);
assert.ok(d.glass.every((p) => p[1] > g.heightAt(5, 6) - 0.1));
// single-room filter keeps only that room and what stands in it
const plan = demoPlan();
const f = filterPlanRooms(plan, ['r_kueche']);
assert.equal(f.rooms.length, 1); assert.ok(f.furniture.every((x) => x.floorId === 'floor_eg')); assert.ok(f.furniture.some((x) => x.kind === 'fridge')); assert.ok(!f.furniture.some((x) => x.kind === 'sofa_l'));
assert.ok(f.openings.some((o) => o.cover === 'cover.kueche')); assert.equal(f.roof.type, 'none');
console.log('all roof tests passed');
