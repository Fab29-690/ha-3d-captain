// Live presence trackers and seasonal packs: pure logic, no three.js
const COLORS = ['#ff3fd8', '#00e5ff', '#ffd60a', '#2bff88', '#ff9f43', '#7a5cff', '#ff5a5a'];
const PET_RE = /(halsband|collar|hund|dog|katze|cat|pet|haustier|bello|tier)/i;
const CAT_RE = /(katze|cat|kater|mieze)/i;
const NOT_THERE = ['not_home', 'away', 'unknown', 'unavailable', '', 'none', 'nicht_zuhause', 'off'];

// ------------------------------------------------------------------ presence
// Every room tracker the house knows: Bermuda (sensor.*_area), ESPresense / mqtt_room
// (sensor with distance attribute), anything with an area_id attribute, plus the
// trackers you picked by hand under Module → Live-Anwesenheit.
export function presenceTrackers(client, cfg = {}) {
  const st = client.states, out = [];
  const manual = (cfg.trackers || []).filter((t) => t && t.entity);
  const seen = new Set(manual.map((t) => t.entity));
  const auto = cfg.auto === false ? [] : Object.keys(st).filter((id) => {
    if (seen.has(id) || !id.startsWith('sensor.')) return false;
    const a = st[id].attributes || {};
    return /_area$|_room$|_bereich$|_raum$/.test(id) || (a.area_id !== undefined && !a.device_class) || (a.distance !== undefined && a.room !== undefined);
  });
  const persons = Object.keys(st).filter((id) => id.startsWith('person.'));
  const clean = (n) => n.replace(/\b(bereich|area|room|raum|handy|phone|uhr|watch|ble|tracker|halsband|collar|bermuda|espresense)\b/gi, '').replace(/\s+/g, ' ').trim();
  [...manual.map((t) => ({ ...t, manual: true })), ...auto.map((entity) => ({ entity }))].forEach((t, i) => {
    const s = st[t.entity]; if (!s) return;
    const raw = (s.attributes && s.attributes.friendly_name) || t.entity.split('.')[1].replace(/_/g, ' ');
    let name = t.name || clean(raw) || raw;
    const person = t.person || persons.find((p) => { const pn = (st[p].attributes.friendly_name || p.split('.')[1]).toLowerCase(); return name.toLowerCase().startsWith(pn) || t.entity.includes(p.split('.')[1]); });
    if (person && !t.name) name = st[person].attributes.friendly_name || name;
    const pet = t.pet || (PET_RE.test(t.entity + ' ' + raw) ? (CAT_RE.test(t.entity + ' ' + raw) ? 'cat' : 'dog') : null);
    out.push({ id: t.entity, name, person, pet, color: t.color || COLORS[i % COLORS.length] });
  });
  return out;
}

// where the tracker says it is: { areaId, label } or null when away
export function trackerArea(client, t) {
  const s = client.states[t.id]; if (!s) return null;
  if (t.person && client.states[t.person] && client.states[t.person].state === 'not_home') return null;
  const a = s.attributes || {};
  const v = String(a.room ?? s.state ?? '').trim();
  if (NOT_THERE.includes(v.toLowerCase())) return null;
  if (a.area_id) return { areaId: a.area_id, label: v };
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
  const area = client.areas.find((x) => norm(x.name) === norm(v) || norm(x.area_id) === norm(v));
  return { areaId: area ? area.area_id : null, label: v };
}

export function roomOfTracker(sc, client, t, planId) {
  const where = trackerArea(client, t); if (!where) return null;
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
  for (const e of sc.rooms.values()) {
    if (planId && e.plan.id !== planId) continue;
    if ((where.areaId && e.room.area === where.areaId) || norm(e.room.name) === norm(where.label)) return e;
  }
  return null;
}

// ------------------------------------------------------------------ seasons
export function activeSeason(cfg = {}, now = new Date()) {
  const m = cfg.season || 'auto';
  if (m === 'off') return null;
  if (m !== 'auto') return m;
  const mo = now.getMonth() + 1, d = now.getDate(), h = now.getHours();
  if ((mo === 12 && d === 31 && h >= 18) || (mo === 1 && d === 1 && h < 3)) return 'newyear';
  if ((mo === 10 && d >= 20) || (mo === 11 && d <= 1)) return 'halloween';
  if (mo === 12 || (mo === 1 && d <= 6)) return 'christmas';
  return null;
}
export const SEASONS = { auto: 'Automatisch nach Datum', off: 'Aus', halloween: '🎃 Halloween', christmas: '🎄 Weihnachten', newyear: '🎆 Silvester-Feuerwerk' };

