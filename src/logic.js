// Pure logic shared by the 3D view and the UI: what is on, what is wrong, which room.
import { pointInPoly } from './model.js';

export const domainOf = (eid) => (eid || '').split('.')[0];
export const isOn = (s) => !!s && ['on', 'open', 'opening', 'playing', 'heat', 'cool', 'heat_cool', 'auto', 'cleaning', 'home', 'unlocked', 'buffering'].includes(s.state);
export const unavailable = (s) => !s || s.state === 'unavailable' || s.state === 'unknown';

const ALARM_CLASSES = { smoke: 'Rauch', gas: 'Gas', carbon_monoxide: 'CO', moisture: 'Wasser', safety: 'Sicherheit', problem: 'Problem', heat: 'Hitze', tamper: 'Sabotage' };
const PRESENCE_CLASSES = ['occupancy', 'presence', 'motion'];
const RAIN = ['rainy', 'pouring', 'lightning-rainy', 'snowy-rainy', 'hail'];

export function kelvinToRgb(k) {
  const t = Math.max(1000, Math.min(40000, k)) / 100;
  let r, g, b;
  if (t <= 66) { r = 255; g = 99.47 * Math.log(t) - 161.12; b = t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04; }
  else { r = 329.7 * Math.pow(t - 60, -0.1332); g = 288.12 * Math.pow(t - 60, -0.0755); b = 255; }
  return [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))));
}
export function hsToRgb(h, s) {
  s /= 100; const c = s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = 1 - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [r + m, g + m, b + m].map((v) => Math.round(v * 255));
}

// colour of a light as [r,g,b] 0..255 and brightness 0..1
export function lightInfo(s) {
  if (!s || s.state !== 'on') return { on: false, rgb: [255, 214, 160], bri: 0 };
  const a = s.attributes || {};
  let rgb = a.rgb_color;
  if (!rgb && a.hs_color) rgb = hsToRgb(a.hs_color[0], a.hs_color[1]);
  if (!rgb && a.color_temp_kelvin) rgb = kelvinToRgb(a.color_temp_kelvin);
  if (!rgb && a.color_temp) rgb = kelvinToRgb(1e6 / a.color_temp);
  if (!rgb) rgb = [255, 214, 160];
  const bri = a.brightness != null ? Math.max(0.08, a.brightness / 255) : 1;
  return { on: true, rgb, bri };
}

export function roomAt(plan, floorId, x, y) {
  return plan.rooms.find((r) => r.floorId === floorId && pointInPoly([x, y], r.points)) || null;
}

export function roomEntities(client, room) {
  const set = new Set(client.entitiesOfArea(room.area));
  for (const e of room.extraEntities || []) set.add(e);
  return [...set];
}

export function roomSensor(client, room, deviceClass) {
  const override = room[deviceClass + 'Entity'];
  if (override && client.states[override]) return client.states[override];
  for (const eid of roomEntities(client, room)) {
    if (!eid.startsWith('sensor.')) continue;
    const s = client.states[eid];
    if (s && !s.attributes.climate_entity && s.attributes.device_class === deviceClass && !isNaN(parseFloat(s.state))) return s;
  }
  if (deviceClass === 'temperature') for (const eid of roomEntities(client, room)) {
    if (!eid.startsWith('climate.')) continue;
    const s = client.states[eid];
    if (s && s.attributes.current_temperature != null) return { entity_id: eid, state: String(s.attributes.current_temperature), attributes: { unit_of_measurement: '°C', device_class: 'temperature' } };
  }
  return null;
}

// all lights that influence a room: area lights + plan lights placed inside it
export function roomLights(client, plan, room) {
  const ids = new Set(roomEntities(client, room).filter((e) => e.startsWith('light.')));
  for (const d of plan.devices) if (d.floorId === room.floorId && domainOf(d.entity) === 'light' && pointInPoly([d.x, d.y], room.points)) ids.add(d.entity);
  for (const f of plan.furniture) if (f.floorId === room.floorId && domainOf(f.entity) === 'light' && pointInPoly([f.x, f.y], room.points)) ids.add(f.entity);
  return [...ids];
}

export function roomTint(client, plan, room) {
  let r = 0, g = 0, b = 0, n = 0, total = 0;
  for (const eid of roomLights(client, plan, room)) {
    const li = lightInfo(client.states[eid]);
    if (!li.on) continue;
    r += li.rgb[0] * li.bri; g += li.rgb[1] * li.bri; b += li.rgb[2] * li.bri; n++; total += li.bri;
  }
  if (!n) return null;
  return { rgb: [r / n, g / n, b / n], strength: Math.min(1, total / Math.max(1, n) * (0.6 + 0.2 * n)) };
}

export function roomPresence(client, room) {
  for (const eid of roomEntities(client, room)) {
    if (!eid.startsWith('binary_sensor.')) continue;
    const s = client.states[eid];
    if (s && s.state === 'on' && PRESENCE_CLASSES.includes(s.attributes.device_class)) return true;
  }
  return false;
}

export function outdoorTemp(client) {
  const st = client.states;
  const named = Object.values(st).find((s) => s.entity_id.startsWith('sensor.') && s.attributes && s.attributes.device_class === 'temperature' && /(aussen|außen|outdoor|outside|garten)/i.test(s.entity_id + ' ' + (s.attributes.friendly_name || '')));
  if (named && !isNaN(parseFloat(named.state))) return parseFloat(named.state);
  const w = Object.values(st).find((s) => s.entity_id.startsWith('weather.'));
  return w && w.attributes && typeof w.attributes.temperature === 'number' ? w.attributes.temperature : null;
}

export function computeAlerts(plans, client, opts = {}) {
  const out = [];
  const weather = (opts.weatherEntity && client.states[opts.weatherEntity]) || Object.values(client.states).find((s) => s.entity_id.startsWith('weather.'));
  const station = opts.rainEntity && client.states[opts.rainEntity];
  const raining = opts.rain !== false && (station ? (station.state === 'on' || parseFloat(station.state) > 0) : weather && RAIN.includes(weather.state));
  const nm = (eid) => (opts.names === false ? '' : client.name(eid));
  for (const plan of plans) {
    for (const room of plan.rooms) {
      for (const eid of roomEntities(client, room)) {
        const s = client.states[eid];
        if (!s || !eid.startsWith('binary_sensor.') || s.state !== 'on') continue;
        const dc = s.attributes.device_class;
        if (ALARM_CLASSES[dc]) out.push({ planId: plan.id, roomId: room.id, floorId: room.floorId, level: 'alarm', entity: eid, text: ALARM_CLASSES[dc] + ': ' + client.name(eid) + ' (' + room.name + ')' });
      }
    }
    if (raining) for (const o of plan.openings) {
      if (!o.entity || !['window', 'wide', 'slide', 'liftslide', 'slidewin', 'tophung'].includes(o.kind)) continue;
      const s = client.states[o.entity];
      if (s && s.state === 'on') {
        const room = roomAt(plan, o.floorId, o.x + 0.3 * Math.sin(o.angle), o.y - 0.3 * Math.cos(o.angle)) || roomAt(plan, o.floorId, o.x - 0.3 * Math.sin(o.angle), o.y + 0.3 * Math.cos(o.angle));
        if (o.noRainWarning) continue;
        out.push({ planId: plan.id, roomId: room ? room.id : null, floorId: o.floorId, level: 'warn', entity: o.entity, text: (room ? room.name + ' · ' : '') + 'Fenster offen bei Regen' + (nm(o.entity) ? ': ' + nm(o.entity) : '') });
      }
    }
  }
  // window watch: a window open while it is cold outside
  const outT = outdoorTemp(client);
  for (const plan of plans) for (const o of plan.openings) {
    if (!o.entity || !['window', 'wide', 'slide', 'roofwindow'].includes(o.kind)) continue;
    const s = client.states[o.entity];
    if (!s || s.state !== 'on' || outT == null || outT >= (o.coldBelow ?? 10)) continue;
    const mins = (Date.now() - Date.parse(s.last_changed || 0)) / 60000;
    if (mins < (o.watchMinutes ?? 15)) continue;
    if (out.some((x) => x.entity === o.entity)) continue;
    out.push({ planId: plan.id, floorId: o.floorId, level: 'warn', entity: o.entity, kind: 'windowwatch', text: 'Fenster seit ' + Math.round(mins) + ' min offen bei ' + Math.round(outT) + ' °C: ' + client.name(o.entity) });
  }
  if (opts.powerEntity && client.states[opts.powerEntity]) { const ps = client.states[opts.powerEntity]; if (['off', 'unavailable', 'on_battery', 'OB'].includes(ps.state) || (ps.attributes.device_class === 'problem' && ps.state === 'on')) out.push({ level: 'alarm', entity: opts.powerEntity, kind: 'power', text: 'Stromausfall: ' + client.name(opts.powerEntity) }); }
  // power outage: a mains/power sensor reports off or a UPS runs on battery
  for (const s of Object.values(client.states)) {
    const id = s.entity_id, a = s.attributes || {};
    if ((id.startsWith('binary_sensor.') && a.device_class === 'power' && s.state === 'off') || /(_|\.)(netz|mains|grid_status|stromausfall|power_outage)/.test(id) && ['off', 'on_battery', 'outage', 'down'].includes(s.state) && !(id.includes('outage') && s.state === 'off') || (id.includes('outage') && s.state === 'on') || (a.ups_status || '').startsWith('OB') || s.state === 'OB' || s.state === 'On Battery') {
      out.push({ level: 'alarm', entity: id, kind: 'power', text: 'Stromausfall: ' + client.name(id) });
    }
  }
  // silent contacts: placed sensors that went unavailable
  const placed = new Set();
  for (const plan of plans) { for (const o of plan.openings) if (o.entity) placed.add(o.entity); for (const d of plan.devices || []) if (d.entity) placed.add(d.entity); }
  const silent = [...placed].filter((e) => client.states[e] && ['unavailable', 'unknown'].includes(client.states[e].state) && /^(binary_sensor|sensor|lock|cover)\./.test(e));
  if (silent.length && opts.unavailable !== false) out.push({ level: 'info', kind: 'silent', entities: silent, entity: silent[0], text: silent.length === 1 ? 'Kontakt meldet sich nicht: ' + client.name(silent[0]) : silent.length + ' Kontakte melden sich nicht (' + silent.slice(0, 3).map((e) => client.name(e)).join(', ') + (silent.length > 3 ? ' …' : '') + ')' });
  for (const s of Object.values(client.states)) {
    if (s.entity_id.startsWith('alarm_control_panel.') && s.state === 'triggered') out.push({ level: 'alarm', entity: s.entity_id, text: 'Alarm ausgelöst: ' + client.name(s.entity_id) });
  }
  return out;
}

export function formatState(client, eid) {
  const s = client.states[eid];
  if (!s) return '–';
  const d = domainOf(eid);
  const a = s.attributes || {};
  if (d === 'sensor' || d === 'number' || d === 'input_number') {
    const v = parseFloat(s.state);
    if (!isNaN(v)) return (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('de-DE') + (a.unit_of_measurement ? ' ' + a.unit_of_measurement : '');
    return s.state;
  }
  if (d === 'binary_sensor') {
    const dc = a.device_class;
    const map = { door: ['zu', 'offen'], window: ['zu', 'offen'], garage_door: ['zu', 'offen'], opening: ['zu', 'offen'], motion: ['ruhig', 'Bewegung'], occupancy: ['frei', 'belegt'], presence: ['weg', 'da'], moisture: ['trocken', 'NASS'], smoke: ['ok', 'RAUCH'], gas: ['ok', 'GAS'] };
    const m = map[dc] || ['aus', 'an'];
    return s.state === 'on' ? m[1] : m[0];
  }
  if (d === 'cover') return a.current_position != null ? a.current_position + ' % offen' : ({ open: 'offen', closed: 'zu', opening: 'öffnet', closing: 'schließt' }[s.state] || s.state);
  if (d === 'climate') return (a.current_temperature != null ? a.current_temperature + ' °C' : '') + (a.temperature != null ? ' → ' + a.temperature + ' °C' : '') + (a.hvac_action === 'heating' ? ' 🔥' : '');
  if (d === 'media_player') return s.state === 'playing' ? '▶ ' + (a.media_title || a.app_name || 'läuft') : ({ paused: 'Pause', off: 'aus', idle: 'bereit', on: 'an', standby: 'Standby' }[s.state] || s.state);
  if (d === 'light') return s.state === 'on' ? (a.brightness != null ? Math.round(a.brightness / 2.55) + ' %' : 'an') : 'aus';
  if (d === 'lock') return { locked: 'verriegelt', unlocked: 'offen', jammed: 'blockiert', locking: 'verriegelt…', unlocking: 'öffnet…' }[s.state] || s.state;
  if (d === 'vacuum') return { cleaning: 'saugt', docked: 'Station', returning: 'kehrt zurück', idle: 'bereit', paused: 'Pause', error: 'Fehler' }[s.state] || s.state;
  if (d === 'device_tracker' || d === 'person') return s.state === 'home' ? 'zu Hause' : s.state === 'not_home' ? 'unterwegs' : s.state;
  return { on: 'an', off: 'aus', unavailable: 'nicht verfügbar', unknown: '–' }[s.state] || s.state;
}

// value -> colour for the heatmap
export function heatColor(kind, v) {
  const ranges = { temperature: [16, 26], humidity: [30, 75], carbon_dioxide: [450, 1600] };
  const [lo, hi] = ranges[kind] || [0, 100];
  let t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  // blue -> cyan -> green -> yellow -> red
  const stops = [[40, 90, 255], [0, 210, 255], [40, 230, 120], [255, 210, 40], [255, 50, 50]];
  const x = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(x)), f = x - i;
  return stops[i].map((c, k) => Math.round(c + (stops[i + 1][k] - c) * f));
}

// NOAA-style approximation of the sun position (azimuth from north clockwise, elevation) in degrees
export function sunPosition(date, lat, lon) {
  const rad = Math.PI / 180;
  const jd = date.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * rad;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad;
  const eps = (23.439 - 0.0000004 * n) * rad;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = (18.697374558 + 24.06570982441908 * n) % 24;
  const lst = (gmst * 15 + lon) * rad;
  const ha = lst - ra;
  const latr = lat * rad;
  const el = Math.asin(Math.sin(latr) * Math.sin(dec) + Math.cos(latr) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(latr) - Math.sin(latr) * Math.cos(ha));
  return { az: ((az / rad) + 360) % 360, el: el / rad };
}

export function searchEntities(client, plans, q) {
  q = q.trim().toLowerCase();
  if (!q) return [];
  const res = [];
  const seen = new Set();
  for (const plan of plans) {
    for (const room of plan.rooms) {
      if (room.name.toLowerCase().includes(q)) res.push({ type: 'room', planId: plan.id, room, label: room.name, sub: plan.name });
      for (const eid of roomEntities(client, room)) {
        if (seen.has(eid)) continue;
        const nm = client.name(eid);
        if (nm.toLowerCase().includes(q) || eid.includes(q)) { seen.add(eid); res.push({ type: 'entity', planId: plan.id, room, entity: eid, label: nm, sub: room.name }); }
      }
    }
    for (const list of [plan.devices, plan.furniture, plan.openings]) for (const d of list) {
      const eid = d.entity; if (!eid || seen.has(eid)) continue;
      const nm = client.name(eid);
      if (nm.toLowerCase().includes(q) || eid.includes(q)) { seen.add(eid); res.push({ type: 'entity', planId: plan.id, room: roomAt(plan, d.floorId, d.x, d.y), entity: eid, label: nm, sub: (roomAt(plan, d.floorId, d.x, d.y) || {}).name || plan.name, pos: d }); }
    }
  }
  return res.slice(0, 30);
}

export function captainStatus(client, room) {
  const covers = [];
  let heating = false;
  for (const id of roomEntities(client, room)) {
    const state = client.states[id];
    if (!state) continue;
    const valid = !['unknown', 'unavailable'].includes(state.state);
    const attrs = state.attributes || {};
    if (id.startsWith('climate.') && valid && attrs.hvac_action === 'heating') heating = true;
    if (!id.startsWith('cover.') || ['garage','gate','door','window','damper'].includes(attrs.device_class)) continue;
    const value = attrs.current_position;
    const position = !valid ? null : Number.isFinite(value) && value >= 0 && value <= 100
      ? Math.round(value) : state.state === 'closed' ? 0 : null;
    covers.push({name: client.name(id), position});
  }
  return {heating, covers};
}
