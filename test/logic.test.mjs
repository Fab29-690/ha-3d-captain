import assert from 'node:assert/strict';
import { deriveWalls, demoPlan, polyArea, nearestWall, rectPts, normalizeDoc, emptyDoc, polyLabelPoint, pointInPoly } from '../src/model.js';
import { kelvinToRgb, lightInfo, sunPosition, heatColor, computeAlerts, roomTint } from '../src/logic.js';
import { DemoClient } from '../src/ha.js';
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);

// two rooms sharing one edge -> 7 walls (6 exterior + 1 interior)
const plan = { rooms: [{ id: 'a', floorId: 'f', points: rectPts(0, 0, 4, 4) }, { id: 'b', floorId: 'f', points: rectPts(4, 0, 8, 4) }], walls: [], settings: {} };
let w = deriveWalls(plan, 'f');
assert.equal(w.filter((x) => !x.exterior).length, 1, 'one interior wall');
assert.equal(w.filter((x) => x.exterior).length, 6);
// T-junction: room b is shorter -> shared edge split
const plan2 = { rooms: [{ id: 'a', floorId: 'f', points: rectPts(0, 0, 4, 6) }, { id: 'b', floorId: 'f', points: rectPts(4, 0, 8, 3) }], walls: [], settings: {} };
w = deriveWalls(plan2, 'f');
const shared = w.filter((x) => !x.exterior);
assert.equal(shared.length, 1); assert.deepEqual(shared[0].rooms.sort(), ['a', 'b']);
assert.ok(w.some((x) => x.exterior && Math.abs(x.a[0] - 4) < 1e-9 && Math.abs(x.b[0] - 4) < 1e-9), 'lower part of x=4 stays exterior');
// demo plan: every opening sits on a wall
const d = demoPlan();
for (const f of d.floors) {
  const walls = deriveWalls(d, f.id);
  for (const o of d.openings.filter((o) => o.floorId === f.id)) assert.ok(nearestWall([o.x, o.y], walls, 0.45), 'opening on wall ' + o.id);
  for (const r of d.rooms.filter((r) => r.floorId === f.id)) assert.ok(pointInPoly(polyLabelPoint(r.points), r.points), 'label inside ' + r.id);
}
// rooms of each floor don't overlap
for (const f of d.floors) { const rs = d.rooms.filter((r) => r.floorId === f.id); const area = rs.reduce((s, r) => s + Math.abs(polyArea(r.points)), 0); assert.ok(Math.abs(area - 80) < 0.01, 'floor area ' + area); }
assert.equal(Math.abs(polyArea(rectPts(0, 0, 2, 3))), 6);
assert.deepEqual(kelvinToRgb(6600).map((v) => v > 240), [true, true, true]);
assert.equal(lightInfo({ state: 'off' }).on, false);
assert.equal(lightInfo({ state: 'on', attributes: { brightness: 255, hs_color: [0, 100] } }).rgb[0], 255);
const sp = sunPosition(new Date('2026-06-21T11:15:00Z'), 52.5, 13.4);
assert.ok(sp.el > 55 && sp.el < 65 && sp.az > 160 && sp.az < 200, 'berlin noon sun ' + JSON.stringify(sp));
assert.deepEqual(heatColor('temperature', 16), [40, 90, 255]);
const doc = normalizeDoc({ plans: [{ id: 'x', name: 'x' }] });
assert.equal(doc.plans[0].floors.length, 1); assert.equal(doc.activePlan, 'x');
assert.ok(emptyDoc().plans.length === 1);
// demo client: alerts + services
const c = new DemoClient();
assert.equal(computeAlerts([d], c).length, 0);
c._set('binary_sensor.rauchmelder_kueche', 'on');
const al = computeAlerts([d], c);
assert.equal(al.length, 1); assert.equal(al[0].roomId, 'r_kueche');
c._set('weather.home', 'rainy');
assert.ok(computeAlerts([d], c).some((a) => a.level === 'warn' && a.entity === 'binary_sensor.fenster_kinderzimmer'), 'rain + open window');
await c.callService('light', 'turn_off', {}, { entity_id: 'light.kinderzimmer' });
assert.equal(c.states['light.kinderzimmer'].state, 'off');
await c.callService('homeassistant', 'toggle', {}, { entity_id: 'light.kinderzimmer' });
assert.equal(c.states['light.kinderzimmer'].state, 'on');
await c.callService('cover', 'set_cover_position', { position: 30 }, { entity_id: 'cover.buero' });
assert.equal(c.states['cover.buero'].attributes.current_position, 30);
assert.ok(roomTint(c, d, d.rooms.find((r) => r.id === 'r_wohn')).strength > 0);
// window watch, power outage, silent contacts
c._set('weather.home', 'sunny');
const ws = c.states['binary_sensor.fenster_kinderzimmer']; ws.last_changed = new Date(Date.now() - 40 * 60000).toISOString();
c.states['weather.home'].attributes.temperature = 3;
for (const k of Object.keys(c.states)) if (/aussen|outdoor/.test(k) && k.startsWith('sensor.')) c.states[k].state = '3';
c._set('binary_sensor.rauchmelder_kueche', 'off');
let al2 = computeAlerts([d], c);
assert.ok(al2.some((a) => a.kind === 'windowwatch'), 'window watch ' + JSON.stringify(al2));
c.states['binary_sensor.netz'] = { entity_id: 'binary_sensor.netz', state: 'off', attributes: { device_class: 'power', friendly_name: 'Netz' } };
assert.ok(computeAlerts([d], c).some((a) => a.kind === 'power'), 'power outage');
delete c.states['binary_sensor.netz'];
c.states['binary_sensor.fenster_kinderzimmer'].state = 'unavailable';
assert.ok(computeAlerts([d], c).some((a) => a.kind === 'silent'), 'silent contact');
assert.ok(!computeAlerts([d], c).some((a) => a.kind === 'power'), 'no false power alarm');
// energy prefs, presence, seasons, language
const { flattenEnergyPrefs, energyBalance } = await import('../src/ha.js');
const prefs = await c.energyPrefs();
assert.ok(prefs && prefs.gas.length === 1 && prefs.water.length === 1 && prefs.power.pv === 'sensor.pv_leistung', 'prefs');
const today = await c.statsToday([...prefs.gridIn, ...prefs.solar, ...prefs.gas, ...prefs.water, ...prefs.gridOut]);
const bal = energyBalance(prefs, today);
assert.ok(bal.gas > 0 && bal.water > 0 && bal.used >= 0, 'balance ' + JSON.stringify(bal));
const bal2 = energyBalance(flattenEnergyPrefs({ energy_sources: [{ type: 'grid', flow_from: [{ stat_energy_from: 'a' }], flow_to: [{ stat_energy_to: 'b' }] }, { type: 'solar', stat_energy_from: 's' }] }), { a: 2, b: 3, s: 10 });
assert.equal(bal2.used, 9); assert.equal(bal2.self, 78); assert.equal(bal2.ownUse, 70);
const { presenceTrackers, trackerArea, activeSeason } = await import('../src/presence.js');
const tk = presenceTrackers(c, {});
assert.ok(tk.find((t) => t.name === 'Anna' && t.person === 'person.anna'), 'anna ' + JSON.stringify(tk));
assert.equal(tk.find((t) => t.id === 'sensor.bello_halsband_area').pet, 'dog');
assert.equal(trackerArea(c, tk.find((t) => t.id === 'sensor.mia_handy_area')), null);
assert.equal(activeSeason({}, new Date(2026, 9, 31, 20)), 'halloween');
assert.equal(activeSeason({}, new Date(2026, 11, 24)), 'christmas');
assert.equal(activeSeason({}, new Date(2026, 11, 31, 23)), 'newyear');
assert.equal(activeSeason({}, new Date(2026, 6, 1)), null);
assert.equal(activeSeason({ season: 'off' }, new Date(2026, 11, 24)), null);
const { tr, setLanguage, resolveLanguage } = await import('../src/i18n.js');
assert.equal(resolveLanguage('auto', { language: 'de-DE' }), 'de'); assert.equal(resolveLanguage('en'), 'en');
setLanguage('en');
assert.equal(tr('Alle Etagen'), 'All floors'); assert.equal(tr('🧩 Module'), '🧩 Modules'); assert.equal(tr('Anzeige ▾'), 'Display ▾'); assert.equal(tr('ALLE RÄUME'), 'ALL ROOMS');
assert.equal(tr('in 3 Tagen'), 'in 3 days'); assert.equal(tr('⬆ lädt 820 W'), '⬆ charging 820 W'); assert.equal(tr('Stehlampe'), 'Floor lamp'); assert.equal(tr('Unbekanntes Wort'), 'Unbekanntes Wort');
setLanguage('de'); assert.equal(tr('Alle Etagen'), 'Alle Etagen');
// open walls, straighten
{
  const { deriveWalls, straightenPoints } = await import('../src/model.js');
  const pl = { rooms: [{ id: 'a', floorId: 'f', points: [[0, 0], [4, 0], [4, 3], [0, 3]] }, { id: 'b', floorId: 'f', points: [[4, 0], [7, 0], [7, 3], [4, 3]], noWalls: [3] }], walls: [{ id: 'fw', floorId: 'f', a: [1, 1], b: [2, 1], height: 2, heightEnd: 1 }], settings: {} };
  const ws = deriveWalls(pl, 'f');
  const shared = ws.find((w) => w.rooms.length === 2);
  assert.ok(shared && shared.open, 'shared wall open');
  assert.equal(ws.filter((w) => w.open).length, 1);
  assert.equal(ws.find((w) => w.id === 'fw').heightEnd, 1);
  const sp = straightenPoints([[0, 0], [4, 0.1], [4.05, 3], [2, 3.02], [0, 3]]);
  assert.equal(sp.length, 4, JSON.stringify(sp));
  assert.ok(sp.every((p, i) => { const q = sp[(i + 1) % sp.length]; return Math.abs(p[0] - q[0]) < 1e-9 || Math.abs(p[1] - q[1]) < 1e-9; }), 'axis aligned ' + JSON.stringify(sp));
}
c.close();
console.log('all logic tests passed');
