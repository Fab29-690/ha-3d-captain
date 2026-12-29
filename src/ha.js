// Home Assistant WebSocket client + demo client with the same interface.
// Interface:
//   client.states            { entity_id: stateObj }
//   client.areas, floors, devices, entities (registries)
//   client.config            (get_config result: latitude, longitude, unit_system…)
//   client.on(fn)            subscribe to any change -> returns unsubscribe
//   client.callService(domain, service, data, target)
//   client.call(msg)         raw websocket command (promise)
//   client.areaOf(entity_id) area id of an entity (entity area or device area)
//   client.imageUrl(path)    absolute url for entity_picture etc.

const TOKENS_KEY = 'hassTokens';

export function sameOriginTokens() {
  try {
    const raw = localStorage.getItem(TOKENS_KEY);
    if (!raw) return null;
    const t = JSON.parse(raw);
    if (!t || !t.access_token) return null;
    return t;
  } catch (e) { return null; }
}

async function refreshSameOrigin(t) {
  const base = t.hassUrl || location.origin;
  const body = new URLSearchParams({ grant_type: 'refresh_token', client_id: t.clientId || (location.origin + '/'), refresh_token: t.refresh_token });
  const r = await fetch(base + '/auth/token', { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  if (!r.ok) throw new Error('Token-Erneuerung fehlgeschlagen (' + r.status + ')');
  const j = await r.json();
  const nt = { ...t, access_token: j.access_token, expires: Date.now() + j.expires_in * 1000, expires_in: j.expires_in };
  try { localStorage.setItem(TOKENS_KEY, JSON.stringify(nt)); } catch (e) {}
  return nt;
}

class Emitter {
  constructor() { this._subs = new Set(); this._pending = false; this.version = 0; }
  on(fn) { this._subs.add(fn); return () => this._subs.delete(fn); }
  emit(kind) {
    this.version++;
    // coalesce bursts of state changes into one notification per frame
    if (this._pending) return;
    this._pending = true;
    const run = () => { this._pending = false; for (const f of [...this._subs]) { try { f(kind); } catch (e) { console.error(e); } } };
    if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(run); else setTimeout(run, 16);
  }
}

export function flattenEnergyPrefs(p) {
  if (!p || !Array.isArray(p.energy_sources)) return null;
  const e = { gridIn: [], gridOut: [], solar: [], batIn: [], batOut: [], gas: [], water: [], devices: [], power: {} };
  for (const s of p.energy_sources) {
    if (s.type === 'grid') {
      for (const f of s.flow_from || []) e.gridIn.push(f.stat_energy_from);
      for (const f of s.flow_to || []) e.gridOut.push(f.stat_energy_to);
      const pw = (s.power || [])[0]; if (pw && pw.stat_rate) e.power.grid = pw.stat_rate;
      if (s.stat_rate) e.power.grid = s.stat_rate;
    } else if (s.type === 'solar') { e.solar.push(s.stat_energy_from); if (s.stat_rate) e.power.pv = s.stat_rate; }
    else if (s.type === 'battery') { if (s.stat_energy_to) e.batIn.push(s.stat_energy_to); if (s.stat_energy_from) e.batOut.push(s.stat_energy_from); if (s.stat_rate) e.power.battery = s.stat_rate; }
    else if (s.type === 'gas') e.gas.push(s.stat_energy_from);
    else if (s.type === 'water') e.water.push(s.stat_energy_from);
  }
  for (const d of p.device_consumption || []) e.devices.push({ stat: d.stat_consumption, name: d.name || null, rate: d.stat_rate || null });
  for (const k of ['gridIn', 'gridOut', 'solar', 'batIn', 'batOut', 'gas', 'water']) e[k] = e[k].filter(Boolean);
  return e;
}

// sums the energy balance of one day; values in kWh (gas m³, water L)
export function energyBalance(prefs, today) {
  if (!prefs) return null;
  const sum = (ids) => ids.reduce((a, id) => a + (today[id] || 0), 0);
  const gridIn = sum(prefs.gridIn), gridOut = sum(prefs.gridOut), solar = sum(prefs.solar), batIn = sum(prefs.batIn), batOut = sum(prefs.batOut);
  const used = Math.max(0, gridIn + solar + batOut - gridOut - batIn);
  const self = used > 0 ? Math.max(0, Math.min(100, Math.round((1 - gridIn / used) * 100))) : null;
  const ownUse = solar > 0 ? Math.max(0, Math.min(100, Math.round(((solar - gridOut) / solar) * 100))) : null;
  return { gridIn, gridOut, solar, batIn, batOut, used, self, ownUse, gas: prefs.gas.length ? sum(prefs.gas) : null, water: prefs.water.length ? sum(prefs.water) : null, devices: prefs.devices.map((d) => ({ ...d, value: today[d.stat] || 0 })).sort((a, b) => b.value - a.value) };
}

export class BaseClient extends Emitter {
  constructor() {
    super();
    this.states = {};
    this.areas = []; this.floors = []; this.devices = []; this.entities = [];
    this.config = { latitude: 52.52, longitude: 13.4, location_name: 'Zuhause', unit_system: { temperature: '°C' } };
    this._entityArea = {}; this._deviceArea = {};
    this.connected = false; this.demo = false; this.error = null;
  }
  _indexRegistries() {
    this._deviceArea = {};
    for (const d of this.devices) if (d.area_id) this._deviceArea[d.id] = d.area_id;
    this._entityArea = {};
    this._entityReg = {};
    for (const e of this.entities) {
      this._entityReg[e.entity_id] = e;
      const a = e.area_id || (e.device_id && this._deviceArea[e.device_id]) || null;
      if (a) this._entityArea[e.entity_id] = a;
    }
  }
  areaOf(eid) { return this._entityArea[eid] || null; }
  // the energy dashboard settings of HA, flattened to the sensors 3D Captain needs
  async energyPrefs() {
    let p; try { p = await this.call({ type: 'energy/get_prefs' }); } catch (e) { return null; }
    return flattenEnergyPrefs(p);
  }
  // today's change of long-term statistics (kWh, m³, L …): { id: number }
  async statsToday(ids) {
    const out = {};
    await Promise.all(ids.filter(Boolean).map(async (id) => {
      try {
        const r = await this.call({ type: 'recorder/statistic_during_period', statistic_id: id, calendar: { period: 'day' }, types: ['change'] });
        if (r && typeof r.change === 'number') out[id] = r.change;
      } catch (e) {}
    }));
    return out;
  }
  // numeric history as { entity_id: [[ms, value], ...] }
  async history(ids, hours = 24) {
    const tl = await this.timelines(ids, Date.now() - hours * 3600000, Date.now());
    const out = {};
    for (const id in tl) out[id] = tl[id].map((e) => [e.t, parseFloat(e.s)]).filter((x) => !isNaN(x[1]));
    return out;
  }
  entitiesOfArea(areaId) {
    if (!areaId) return [];
    // one pass over all entities per state version, not one per room
    if (this._indexVersion !== this.version || !this._areaCache) {
      this._indexVersion = this.version; this._areaCache = new Map();
      for (const eid in this.states) {
        const area = this._entityArea[eid], reg = this._entityReg?.[eid];
        if (!area || reg?.hidden_by || reg?.disabled_by || reg?.entity_category) continue;
        if (!this._areaCache.has(area)) this._areaCache.set(area, []);
        this._areaCache.get(area).push(eid);
      }
    }
    return [...(this._areaCache.get(areaId) || [])].sort();
  }
  // all entities of the same device as eid (its selects, buttons, map camera …), registry order; [] without registry
  entitiesOfDevice(eid) {
    const reg = this._entityReg && this._entityReg[eid];
    const dev = reg && reg.device_id; if (!dev) return [];
    return this.entities.filter((e) => e.device_id === dev && e.entity_id !== eid && !e.disabled_by && !e.hidden_by).map((e) => e.entity_id).filter((e) => this.states[e]);
  }
  // an entity the user renamed shows its own name – since HA 2026.11 friendly_name puts the device name in front
  // ("switch_living_a Ceiling light"), the registry keeps the name as typed
  name(eid) {
    const reg = this._entityReg && this._entityReg[eid];
    if (reg && reg.name) return reg.name;
    const s = this.states[eid];
    return (s && s.attributes && s.attributes.friendly_name) || eid;
  }
  imageUrl(p) { return p; }
  toggle(eid) {
    const d = eid.split('.')[0];
    if (d === 'scene') return this.callService('scene', 'turn_on', {}, { entity_id: eid });
    if (d === 'script') return this.callService('script', 'turn_on', {}, { entity_id: eid });
    if (d === 'button' || d === 'input_button') return this.callService(d, 'press', {}, { entity_id: eid });
    if (d === 'cover') return this.callService('cover', 'toggle', {}, { entity_id: eid });
    if (d === 'lock') { const s = this.states[eid]; return this.callService('lock', s && s.state === 'locked' ? 'unlock' : 'lock', {}, { entity_id: eid }); }
    if (d === 'media_player') return this.callService('media_player', 'media_play_pause', {}, { entity_id: eid });
    if (d === 'vacuum') { const s = this.states[eid]; return this.callService('vacuum', s && s.state === 'cleaning' ? 'return_to_base' : 'start', {}, { entity_id: eid }); }
    return this.callService('homeassistant', 'toggle', {}, { entity_id: eid });
  }
}

export class HAClient extends BaseClient {
  constructor(url, token, opts = {}) {
    super();
    this.url = (url || location.origin).replace(/\/+$/, '');
    this.token = token || null;
    this.sameOrigin = !!opts.sameOrigin;
    this._tokens = opts.tokens || null;
    this._id = 1; this._wait = new Map(); this._closed = false; this._retry = 0;
  }
  imageUrl(p) { if (!p) return p; return /^https?:/.test(p) ? p : this.url + p; }
  async _accessToken() {
    if (this._tokens) {
      if (!this._tokens.expires || this._tokens.expires - Date.now() < 60000) this._tokens = await refreshSameOrigin(this._tokens);
      return this._tokens.access_token;
    }
    return this.token;
  }
  connect() {
    return new Promise((resolve, reject) => {
      let settled = false;
      const wsUrl = this.url.replace(/^http/, 'ws') + '/api/websocket';
      let ws;
      try { ws = new WebSocket(wsUrl); } catch (e) { reject(e); return; }
      this.ws = ws;
      ws.onmessage = async (ev) => {
        let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
        const list = Array.isArray(msg) ? msg : [msg];
        for (const m of list) await this._handle(m, () => { if (!settled) { settled = true; resolve(this); } }, (err) => { if (!settled) { settled = true; reject(err); } });
      };
      ws.onerror = () => { if (!settled) { settled = true; reject(new Error('Keine Verbindung zu ' + wsUrl)); } };
      ws.onclose = () => {
        this.connected = false; this.emit('connection');
        for (const [, w] of this._wait) w.reject(new Error('Verbindung getrennt'));
        this._wait.clear();
        if (!this._closed && settled) {
          const delay = Math.min(30000, 1000 * Math.pow(2, this._retry++));
          setTimeout(() => this.connect().then(() => { this._retry = 0; }).catch(() => {}), delay);
        }
      };
    });
  }
  async _handle(m, ok, fail) {
    if (m.type === 'auth_required') {
      try { this.ws.send(JSON.stringify({ type: 'auth', access_token: await this._accessToken() })); }
      catch (e) { fail(e); }
      return;
    }
    if (m.type === 'auth_invalid') { this._closed = true; fail(new Error('Token ungültig: ' + (m.message || ''))); this.ws.close(); return; }
    if (m.type === 'auth_ok') {
      try {
        this.ws.send(JSON.stringify({ id: 0, type: 'supported_features', features: { coalesce_messages: 1 } }));
        await this._bootstrap();
        this.connected = true; this.error = null; this.emit('connection'); ok();
      } catch (e) { fail(e); }
      return;
    }
    if (m.type === 'event' && m.event && m.event.event_type === 'state_changed') {
      const d = m.event.data;
      if (d.new_state) this.states[d.entity_id] = d.new_state; else delete this.states[d.entity_id];
      this.emit('state');
      return;
    }
    if (m.type === 'event' && m.event && /registry_updated$/.test(m.event.event_type)) {
      clearTimeout(this._regTimer);
      this._regTimer = setTimeout(() => this._loadRegistries().then(() => this.emit('registry')).catch(() => {}), 1500);
      return;
    }
    if (m.type === 'result' || m.type === 'pong') {
      const w = this._wait.get(m.id);
      if (!w) return;
      this._wait.delete(m.id);
      if (m.type === 'pong' || m.success) w.resolve(m.result); else w.reject(new Error((m.error && m.error.message) || 'Fehler'));
    }
  }
  call(msg) {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== 1) { reject(new Error('Nicht verbunden')); return; }
      const id = this._id++;
      this._wait.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ ...msg, id }));
    });
  }
  async _loadRegistries() {
    const [areas, floors, devices, entities] = await Promise.all([
      this.call({ type: 'config/area_registry/list' }).catch(() => []),
      this.call({ type: 'config/floor_registry/list' }).catch(() => []),
      this.call({ type: 'config/device_registry/list' }).catch(() => []),
      this.call({ type: 'config/entity_registry/list' }).catch(() => []),
    ]);
    this.areas = areas || []; this.floors = floors || []; this.devices = devices || []; this.entities = entities || [];
    this._indexRegistries();
  }
  async _bootstrap() {
    const [states, config] = await Promise.all([this.call({ type: 'get_states' }), this.call({ type: 'get_config' }).catch(() => null)]);
    this.states = {};
    for (const s of states) this.states[s.entity_id] = s;
    if (config) { this.config = config; if (config.language) this.language = config.language; }
    await this._loadRegistries();
    await this.call({ type: 'subscribe_events', event_type: 'state_changed' });
    for (const t of ['area_registry_updated', 'device_registry_updated', 'entity_registry_updated', 'floor_registry_updated'])
      this.call({ type: 'subscribe_events', event_type: t }).catch(() => {});
  }
  callService(domain, service, data = {}, target) {
    const msg = { type: 'call_service', domain, service, service_data: data };
    if (target) msg.target = target;
    return this.call(msg).catch((e) => { this.error = e.message; this.emit('error'); throw e; });
  }
  // full state timelines { entity_id: [{t, s, a}] } from the recorder
  async timelines(ids, start, end) {
    if (!ids.length) return {};
    const r = await this.call({ type: 'history/history_during_period', start_time: new Date(start).toISOString(), end_time: new Date(end).toISOString(), entity_ids: ids, include_start_time_state: true, significant_changes_only: false, minimal_response: false, no_attributes: false });
    const out = {};
    for (const id in r || {}) {
      let lastA = {};
      out[id] = r[id].map((e) => { if (e.a) lastA = e.a; return { t: Math.round((e.lu || e.lc || 0) * 1000), s: e.s, a: lastA }; });
    }
    return out;
  }
  async getUserData(key) { const r = await this.call({ type: 'frontend/get_user_data', key }); return r ? r.value : null; }
  async setUserData(key, value) { return this.call({ type: 'frontend/set_user_data', key, value }); }
  async assist(text, language) {
    const r = await this.call({ type: 'conversation/process', text, language: language || this.language || 'de' });
    const sp = r && r.response && r.response.speech && r.response.speech.plain;
    return sp ? sp.speech : '';
  }
  close() { this._closed = true; try { this.ws && this.ws.close(); } catch (e) {} }
}

// ---------------------------------------------------------------- demo client
const st = (entity_id, state, attributes = {}) => ({ entity_id, state, attributes, last_changed: new Date().toISOString(), last_updated: new Date().toISOString() });

export class DemoClient extends BaseClient {
  constructor() {
    super();
    this.demo = true; this.connected = true;
    this.areas = [
      { area_id: 'wohnzimmer', name: 'Wohnzimmer', floor_id: 'eg' },
      { area_id: 'kueche', name: 'Küche', floor_id: 'eg' },
      { area_id: 'flur', name: 'Flur', floor_id: 'eg' },
      { area_id: 'bad_eg', name: 'Gäste-WC', floor_id: 'eg' },
      { area_id: 'schlafzimmer', name: 'Schlafzimmer', floor_id: 'og' },
      { area_id: 'kinderzimmer', name: 'Kinderzimmer', floor_id: 'og' },
      { area_id: 'bad', name: 'Bad', floor_id: 'og' },
      { area_id: 'buero', name: 'Büro', floor_id: 'og' },
      { area_id: 'garten', name: 'Garten', floor_id: 'eg' },
    ];
    this.floors = [{ floor_id: 'eg', name: 'Erdgeschoss', level: 0 }, { floor_id: 'og', name: 'Obergeschoss', level: 1 }];
    const L = (id, name, on, rgb, bri = 200) => st('light.' + id, on ? 'on' : 'off', { friendly_name: name, brightness: on ? bri : null, rgb_color: on ? rgb : null, supported_color_modes: ['rgb'], color_mode: 'rgb' });
    const list = [
      L('wohnzimmer_decke', 'Wohnzimmer Decke', true, [255, 180, 90], 210),
      L('wohnzimmer_stehlampe', 'Stehlampe', true, [255, 60, 200], 160),
      L('wohnzimmer_led', 'LED-Streifen TV', true, [0, 229, 255], 230),
      L('kueche_decke', 'Küche Decke', false, [255, 255, 255]),
      L('kueche_insel', 'Kücheninsel', true, [255, 220, 160], 180),
      L('flur', 'Flur', false, [255, 255, 255]),
      L('wc', 'Gäste-WC', false, [255, 255, 255]),
      L('schlafzimmer', 'Schlafzimmer', false, [255, 200, 150]),
      L('nachttisch', 'Nachttisch', true, [255, 120, 40], 90),
      L('kinderzimmer', 'Kinderzimmer', true, [120, 255, 120], 180),
      L('bad', 'Bad', false, [255, 255, 255]),
      L('buero', 'Büro', true, [140, 160, 255], 220),
      L('garten', 'Gartenlicht', true, [255, 200, 120], 150),
      st('cover.wohnzimmer', 'open', { friendly_name: 'Rollo Wohnzimmer', current_position: 70, supported_features: 15 }),
      st('cover.kueche', 'open', { friendly_name: 'Rollo Küche', current_position: 100, supported_features: 15 }),
      st('cover.schlafzimmer', 'closed', { friendly_name: 'Rollo Schlafzimmer', current_position: 0, supported_features: 15 }),
      st('cover.buero', 'open', { friendly_name: 'Rollo Büro', current_position: 40, supported_features: 15 }),
      st('binary_sensor.haustuer', 'off', { friendly_name: 'Haustür', device_class: 'door' }),
      st('binary_sensor.terrassentuer', 'on', { friendly_name: 'Terrassentür', device_class: 'door' }),
      st('binary_sensor.fenster_kinderzimmer', 'on', { friendly_name: 'Fenster Kinderzimmer', device_class: 'window' }),
      st('binary_sensor.kuehlschrank', 'off', { friendly_name: 'Kühlschrank Tür', device_class: 'door' }),
      st('binary_sensor.rauchmelder_kueche', 'off', { friendly_name: 'Rauchmelder Küche', device_class: 'smoke' }),
      st('binary_sensor.wasser_bad', 'off', { friendly_name: 'Wassersensor Bad', device_class: 'moisture' }),
      st('binary_sensor.bewegung_flur', 'off', { friendly_name: 'Bewegung Flur', device_class: 'motion' }),
      st('binary_sensor.praesenz_buero', 'on', { friendly_name: 'Präsenz Büro', device_class: 'occupancy' }),
      st('binary_sensor.praesenz_wohnzimmer', 'on', { friendly_name: 'Präsenz Wohnzimmer', device_class: 'occupancy' }),
      st('sensor.temp_wohnzimmer', '21.8', { friendly_name: 'Temperatur Wohnzimmer', device_class: 'temperature', unit_of_measurement: '°C' }),
      st('sensor.temp_kueche', '22.9', { friendly_name: 'Temperatur Küche', device_class: 'temperature', unit_of_measurement: '°C' }),
      st('sensor.temp_schlafzimmer', '18.6', { friendly_name: 'Temperatur Schlafzimmer', device_class: 'temperature', unit_of_measurement: '°C' }),
      st('sensor.temp_kinderzimmer', '20.4', { friendly_name: 'Temperatur Kinderzimmer', device_class: 'temperature', unit_of_measurement: '°C' }),
      st('sensor.temp_bad', '23.7', { friendly_name: 'Temperatur Bad', device_class: 'temperature', unit_of_measurement: '°C' }),
      st('sensor.temp_buero', '21.2', { friendly_name: 'Temperatur Büro', device_class: 'temperature', unit_of_measurement: '°C' }),
      st('sensor.feuchte_bad', '64', { friendly_name: 'Luftfeuchte Bad', device_class: 'humidity', unit_of_measurement: '%' }),
      st('sensor.co2_buero', '930', { friendly_name: 'CO₂ Büro', device_class: 'carbon_dioxide', unit_of_measurement: 'ppm' }),
      st('sensor.waschmaschine_leistung', '410', { friendly_name: 'Waschmaschine Leistung', device_class: 'power', unit_of_measurement: 'W' }),
      st('sensor.pv_leistung', '3120', { friendly_name: 'PV Leistung', device_class: 'power', unit_of_measurement: 'W' }),
      st('climate.wohnzimmer', 'heat', { friendly_name: 'Heizung Wohnzimmer', current_temperature: 21.8, temperature: 22, hvac_action: 'heating', hvac_modes: ['off', 'heat'], min_temp: 5, max_temp: 30, target_temp_step: 0.5 }),
      st('climate.bad', 'heat', { friendly_name: 'Heizung Bad', current_temperature: 22.7, temperature: 23.5, hvac_action: 'heating', hvac_modes: ['off', 'heat'], min_temp: 5, max_temp: 30, target_temp_step: 0.5 }),
      st('media_player.tv', 'playing', { friendly_name: 'Fernseher', media_title: 'Tagesschau', app_name: 'ARD', volume_level: 0.3, supported_features: 152463 }),
      st('media_player.kueche', 'paused', { friendly_name: 'Küchenradio', media_title: 'Radio Eins', volume_level: 0.4, supported_features: 152463 }),
      st('switch.kaffeemaschine', 'on', { friendly_name: 'Kaffeemaschine' }),
      st('switch.steckdose_buero', 'on', { friendly_name: 'Steckdose Schreibtisch' }),
      st('vacuum.robbi', 'docked', { friendly_name: 'Robbi', battery_level: 88 }),
      st('lock.haustuer', 'locked', { friendly_name: 'Türschloss' }),
      st('camera.haustuer', 'idle', { friendly_name: 'Kamera Haustür' }),
      st('binary_sensor.kamera_haustuer_bewegung', 'off', { friendly_name: 'Bewegung Haustür', device_class: 'motion' }),
      st('device_tracker.auto', 'home', { friendly_name: 'Auto' }),
      st('scene.wohnzimmer_kino', 'unknown', { friendly_name: 'Kino' }),
      st('scene.wohnzimmer_gemuetlich', 'unknown', { friendly_name: 'Gemütlich' }),
      st('weather.home', 'cloudy', { friendly_name: 'Wetter', temperature: 9 }),
      st('sun.sun', 'above_horizon', { friendly_name: 'Sonne', elevation: 18, azimuth: 215 }),
      st('sensor.netz_leistung', '-650', { friendly_name: 'Netz Leistung', device_class: 'power', unit_of_measurement: 'W' }),
      st('sensor.batterie_leistung', '820', { friendly_name: 'Batterie Leistung', device_class: 'power', unit_of_measurement: 'W' }),
      st('sensor.batterie_soc', '64', { friendly_name: 'Batterie Ladestand', device_class: 'battery', unit_of_measurement: '%' }),
      st('sensor.hausverbrauch', '1650', { friendly_name: 'Hausverbrauch', device_class: 'power', unit_of_measurement: 'W' }),
      st('sensor.wallbox_leistung', '0', { friendly_name: 'Wallbox Leistung', device_class: 'power', unit_of_measurement: 'W' }),
      st('sensor.auto_soc', '78', { friendly_name: 'Auto Ladestand', device_class: 'battery', unit_of_measurement: '%' }),
      st('sensor.auto_reichweite', '312', { friendly_name: 'Auto Reichweite', unit_of_measurement: 'km' }),
      st('binary_sensor.auto_laedt', 'off', { friendly_name: 'Auto lädt', device_class: 'battery_charging' }),
      st('lock.auto', 'locked', { friendly_name: 'Auto Schloss' }),
      st('switch.auto_klima', 'off', { friendly_name: 'Auto Klima' }),
      st('climate.waermepumpe', 'heat', { friendly_name: 'Wärmepumpe', current_temperature: 21.4, temperature: 21.5, hvac_action: 'heating', hvac_modes: ['off', 'heat'], min_temp: 15, max_temp: 25, target_temp_step: 0.5 }),
      st('sensor.wp_cop', '4.1', { friendly_name: 'WP COP' }),
      st('sensor.wp_vorlauf', '34.5', { friendly_name: 'WP Vorlauf', device_class: 'temperature', unit_of_measurement: '°C' }),
      st('sensor.wp_ruecklauf', '29.8', { friendly_name: 'WP Rücklauf', device_class: 'temperature', unit_of_measurement: '°C' }),
      st('sensor.warmwasser', '51', { friendly_name: 'Warmwasser', device_class: 'temperature', unit_of_measurement: '°C' }),
      st('sensor.aussentemperatur', '6.2', { friendly_name: 'Außentemperatur', device_class: 'temperature', unit_of_measurement: '°C' }),
      st('sensor.wp_leistung', '1100', { friendly_name: 'WP Leistung', device_class: 'power', unit_of_measurement: 'W' }),
      st('binary_sensor.briefkasten', 'on', { friendly_name: 'Briefkasten', device_class: 'opening' }),
      st('sensor.muell_bio', new Date(Date.now() + 86400000).toISOString().slice(0, 10), { friendly_name: 'Biotonne', device_class: 'date' }),
      st('sensor.muell_rest', '3', { friendly_name: 'Restmüll', unit_of_measurement: 'Tage' }),
      st('sensor.pflanze_feuchte', '14', { friendly_name: 'Monstera Feuchte', device_class: 'moisture', unit_of_measurement: '%' }),
      st('sensor.waschmaschine_rest', '23', { friendly_name: 'Waschmaschine Restzeit', device_class: 'duration', unit_of_measurement: 'min' }),
      st('sensor.drucker_fortschritt', '42', { friendly_name: '3D-Drucker Fortschritt', unit_of_measurement: '%' }),
      st('fan.deckenventilator', 'on', { friendly_name: 'Deckenventilator' }),
      st('binary_sensor.tuerklingel', 'off', { friendly_name: 'Türklingel', device_class: 'sound' }),
      st('sensor.gaszaehler', '8412.36', { friendly_name: 'Gaszähler', device_class: 'gas', unit_of_measurement: 'm³', state_class: 'total_increasing' }),
      st('sensor.wasserzaehler', '1834512', { friendly_name: 'Wasserzähler', device_class: 'water', unit_of_measurement: 'L', state_class: 'total_increasing' }),
      st('person.anna', 'home', { friendly_name: 'Anna' }),
      st('person.ben', 'home', { friendly_name: 'Ben' }),
      st('person.mia', 'not_home', { friendly_name: 'Mia' }),
      st('sensor.anna_handy_area', 'Küche', { friendly_name: 'Anna Handy Bereich', area_id: 'kueche' }),
      st('sensor.ben_uhr_area', 'Büro', { friendly_name: 'Ben Uhr Bereich', area_id: 'buero' }),
      st('sensor.mia_handy_area', 'not_home', { friendly_name: 'Mia Handy Bereich' }),
      st('sensor.bello_halsband_area', 'Wohnzimmer', { friendly_name: 'Bello Halsband Bereich', area_id: 'wohnzimmer' }),
    ];
    for (const s of list) this.states[s.entity_id] = s;
    const area = {
      wohnzimmer: ['light.wohnzimmer_decke', 'light.wohnzimmer_stehlampe', 'light.wohnzimmer_led', 'cover.wohnzimmer', 'binary_sensor.terrassentuer', 'sensor.temp_wohnzimmer', 'climate.wohnzimmer', 'media_player.tv', 'scene.wohnzimmer_kino', 'scene.wohnzimmer_gemuetlich', 'binary_sensor.praesenz_wohnzimmer'],
      kueche: ['light.kueche_decke', 'light.kueche_insel', 'cover.kueche', 'binary_sensor.kuehlschrank', 'binary_sensor.rauchmelder_kueche', 'sensor.temp_kueche', 'media_player.kueche', 'switch.kaffeemaschine'],
      flur: ['binary_sensor.tuerklingel', 'light.flur', 'binary_sensor.haustuer', 'binary_sensor.bewegung_flur', 'lock.haustuer', 'camera.haustuer', 'binary_sensor.kamera_haustuer_bewegung', 'vacuum.robbi'],
      bad_eg: ['light.wc'],
      schlafzimmer: ['fan.deckenventilator', 'light.schlafzimmer', 'light.nachttisch', 'cover.schlafzimmer', 'sensor.temp_schlafzimmer'],
      kinderzimmer: ['light.kinderzimmer', 'binary_sensor.fenster_kinderzimmer', 'sensor.temp_kinderzimmer'],
      bad: ['light.bad', 'binary_sensor.wasser_bad', 'sensor.temp_bad', 'sensor.feuchte_bad', 'climate.bad', 'sensor.waschmaschine_leistung'],
      buero: ['light.buero', 'cover.buero', 'sensor.drucker_fortschritt', 'sensor.temp_buero', 'sensor.co2_buero', 'switch.steckdose_buero', 'binary_sensor.praesenz_buero'],
      garten: ['light.garten', 'device_tracker.auto'],
    };
    this.entities = [];
    for (const a in area) for (const e of area[a]) this.entities.push({ entity_id: e, area_id: a });
    this._indexRegistries();
    this._tick = setInterval(() => this._simulate(), 4000);
  }
  _set(eid, state, attrs) {
    const old = this.states[eid] || st(eid, 'unknown');
    this.states[eid] = { ...old, state: state != null ? state : old.state, attributes: { ...old.attributes, ...(attrs || {}) }, last_changed: new Date().toISOString() };
    this.emit('state');
  }
  _simulate() {
    // small drift so the house feels alive
    const t = this.states['sensor.waschmaschine_leistung'];
    if (t) this._set('sensor.waschmaschine_leistung', String(Math.max(0, Math.round(+t.state + (Math.random() - 0.5) * 120))));
    const m = this.states['binary_sensor.bewegung_flur'];
    if (m && Math.random() < 0.3) this._set('binary_sensor.bewegung_flur', m.state === 'on' ? 'off' : 'on');
    if (Math.random() < 0.25) {
      const rooms = [['Küche', 'kueche'], ['Wohnzimmer', 'wohnzimmer'], ['Flur', 'flur'], ['Büro', 'buero'], ['Schlafzimmer', 'schlafzimmer']];
      const who = ['sensor.anna_handy_area', 'sensor.ben_uhr_area', 'sensor.bello_halsband_area'][Math.floor(Math.random() * 3)];
      const [n, a] = rooms[Math.floor(Math.random() * rooms.length)];
      this._set(who, n, { area_id: a });
    }
    const pv = this.states['sensor.pv_leistung'];
    if (pv) this._set('sensor.pv_leistung', String(Math.max(0, Math.round(+pv.state + (Math.random() - 0.5) * 300))));
  }
  call(msg) {
    if (msg.type === 'energy/get_prefs') return Promise.resolve({
      energy_sources: [
        { type: 'grid', flow_from: [{ stat_energy_from: 'sensor.netz_bezug_kwh' }], flow_to: [{ stat_energy_to: 'sensor.netz_einspeisung_kwh' }], power: [{ stat_rate: 'sensor.netz_leistung' }] },
        { type: 'solar', stat_energy_from: 'sensor.pv_energie_kwh', stat_rate: 'sensor.pv_leistung' },
        { type: 'battery', stat_energy_from: 'sensor.batterie_entladen_kwh', stat_energy_to: 'sensor.batterie_laden_kwh', stat_rate: 'sensor.batterie_leistung' },
        { type: 'gas', stat_energy_from: 'sensor.gaszaehler' },
        { type: 'water', stat_energy_from: 'sensor.wasserzaehler' },
      ],
      device_consumption: [{ stat_consumption: 'sensor.waschmaschine_kwh', name: 'Waschmaschine' }, { stat_consumption: 'sensor.wp_kwh', name: 'Wärmepumpe' }, { stat_consumption: 'sensor.kaffee_kwh', name: 'Kaffeemaschine' }],
    });
    if (msg.type === 'recorder/statistic_during_period') {
      const h = new Date().getHours() + new Date().getMinutes() / 60, f = h / 24;
      const v = { 'sensor.netz_bezug_kwh': 4.2 * f + 0.8, 'sensor.netz_einspeisung_kwh': Math.max(0, (h - 9) * 1.1), 'sensor.pv_energie_kwh': Math.max(0, Math.sin(Math.min(1, Math.max(0, (h - 7) / 10)) * Math.PI) * 9 + (h > 12 ? 8 : 0)), 'sensor.batterie_laden_kwh': Math.max(0, (h - 10) * 0.7), 'sensor.batterie_entladen_kwh': 1.6 * f + 0.4, 'sensor.gaszaehler': 3.4 * f, 'sensor.wasserzaehler': 260 * f + 20, 'sensor.waschmaschine_kwh': 0.9, 'sensor.wp_kwh': 7.8 * f + 1, 'sensor.kaffee_kwh': 0.25 }[msg.statistic_id];
      return v == null ? Promise.reject(new Error('unknown')) : Promise.resolve({ change: Math.round(v * 100) / 100 });
    }
    if (msg.type === 'conversation/process') return Promise.resolve({ response: { speech: { plain: { speech: 'Demo: „' + msg.text + '“ empfangen.' } } } });
    return Promise.reject(new Error('Im Demo-Modus nicht verfügbar'));
  }
  async assist(text) { return 'Demo-Modus: „' + text + '“ würde an Assist gehen.'; }
  async getUserData() { return null; }
  async setUserData() { throw new Error('Im Demo-Modus nicht verfügbar'); }
  // invented but plausible history for the demo house
  async timelines(ids, start, end) {
    const out = {};
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const id of ids) {
      const cur = this.states[id]; if (!cur) continue;
      const d = id.split('.')[0], list = [];
      const step = id.startsWith('sensor.') ? 15 * 60000 : 0;
      if (step) {
        const base = parseFloat(cur.state) || 0;
        for (let t = start; t <= end; t += step) {
          const h = new Date(t).getHours() + new Date(t).getMinutes() / 60;
          let v = base;
          if (/pv/.test(id)) v = Math.max(0, Math.sin(((h - 7) / 12) * Math.PI)) * 5200 * (0.8 + rnd() * 0.3);
          else if (cur.attributes.device_class === 'temperature') v = base + Math.sin(((h - 15) / 24) * 2 * Math.PI) * 1.4 + (rnd() - 0.5) * 0.2;
          else if (cur.attributes.device_class === 'power') v = h > 9 && h < 11 ? 300 + rnd() * 1800 : rnd() * 40;
          else v = base * (0.9 + rnd() * 0.2);
          list.push({ t, s: String(Math.round(v * 10) / 10), a: cur.attributes });
        }
      } else {
        let t = start, on = rnd() > 0.5;
        const onState = d === 'cover' ? 'open' : d === 'lock' ? 'unlocked' : d === 'media_player' ? 'playing' : 'on';
        const offState = d === 'cover' ? 'closed' : d === 'lock' ? 'locked' : d === 'media_player' ? 'off' : 'off';
        while (t < end) {
          const h = new Date(t).getHours();
          let p = 0.5;
          if (d === 'light') p = h >= 18 || h < 7 ? 0.75 : 0.15;
          if (d === 'binary_sensor') p = /rauch|wasser/.test(id) ? 0 : 0.18;
          if (d === 'cover') p = h >= 7 && h < 21 ? 0.85 : 0.1;
          if (d === 'lock') p = 0.15;
          on = rnd() < p;
          const attrs = d === 'light' ? { ...cur.attributes, brightness: on ? 120 + Math.round(rnd() * 130) : null, rgb_color: cur.attributes.rgb_color || [255, 200, 140] } : d === 'cover' ? { ...cur.attributes, current_position: on ? 100 : 0 } : cur.attributes;
          list.push({ t, s: on ? onState : offState, a: attrs });
          t += (10 + rnd() * 110) * 60000;
        }
      }
      out[id] = list;
    }
    return out;
  }
  callService(domain, service, data = {}, target) {
    let ids = (target && target.entity_id) || data.entity_id || [];
    if (!Array.isArray(ids)) ids = [ids];
    if (target && target.area_id) ids = ids.concat(this.entitiesOfArea(target.area_id).filter((e) => domain === 'homeassistant' || e.startsWith(domain + '.')));
    for (const eid of ids) {
      const d = eid.split('.')[0];
      const s = this.states[eid]; if (!s) continue;
      const on = s.state === 'on';
      if (service === 'toggle') this._apply(eid, d, on || s.state === 'open' || s.state === 'playing' ? 'turn_off' : 'turn_on', data, s);
      else this._apply(eid, d, service, data, s);
    }
    return Promise.resolve();
  }
  _apply(eid, d, service, data, s) {
    if (d === 'light') {
      if (service === 'turn_off') return this._set(eid, 'off', { brightness: null });
      const a = {};
      a.brightness = data.brightness != null ? data.brightness : data.brightness_pct != null ? Math.round(data.brightness_pct * 2.55) : s.attributes.brightness || 200;
      a.rgb_color = data.rgb_color || s.attributes.rgb_color || [255, 214, 160];
      if (a.brightness === 0) return this._set(eid, 'off', { brightness: null });
      return this._set(eid, 'on', a);
    }
    if (d === 'cover') {
      let p = s.attributes.current_position;
      if (service === 'open_cover' || service === 'turn_on') p = 100;
      else if (service === 'close_cover' || service === 'turn_off') p = 0;
      else if (service === 'set_cover_position') p = data.position;
      else if (service === 'stop_cover') return;
      return this._set(eid, p > 0 ? 'open' : 'closed', { current_position: p });
    }
    if (d === 'climate') {
      if (service === 'set_temperature') return this._set(eid, null, { temperature: data.temperature, hvac_action: data.temperature > s.attributes.current_temperature ? 'heating' : 'idle' });
      if (service === 'set_hvac_mode') return this._set(eid, data.hvac_mode, { hvac_action: data.hvac_mode === 'off' ? 'off' : 'idle' });
      if (service === 'turn_off') return this._set(eid, 'off', { hvac_action: 'off' });
      if (service === 'turn_on') return this._set(eid, 'heat', {});
    }
    if (d === 'media_player') {
      if (service === 'media_play_pause') return this._set(eid, s.state === 'playing' ? 'paused' : 'playing');
      if (service === 'turn_off' || service === 'media_pause') return this._set(eid, service === 'turn_off' ? 'off' : 'paused');
      if (service === 'turn_on' || service === 'media_play') return this._set(eid, 'playing');
      if (service === 'volume_set') return this._set(eid, null, { volume_level: data.volume_level });
    }
    if (d === 'vacuum') {
      if (service === 'start') { this._set(eid, 'cleaning'); clearTimeout(this._vac); this._vac = setTimeout(() => this._set(eid, 'docked'), 40000); return; }
      if (service === 'return_to_base' || service === 'stop') return this._set(eid, 'docked');
    }
    if (d === 'lock') return this._set(eid, service === 'unlock' ? 'unlocked' : 'locked');
    if (d === 'scene') {
      if (eid === 'scene.wohnzimmer_kino') { this._apply('light.wohnzimmer_decke', 'light', 'turn_off', {}, this.states['light.wohnzimmer_decke']); this._apply('light.wohnzimmer_led', 'light', 'turn_on', { rgb_color: [80, 0, 255], brightness: 120 }, this.states['light.wohnzimmer_led']); this._apply('cover.wohnzimmer', 'cover', 'close_cover', {}, this.states['cover.wohnzimmer']); }
      if (eid === 'scene.wohnzimmer_gemuetlich') { this._apply('light.wohnzimmer_decke', 'light', 'turn_on', { rgb_color: [255, 150, 60], brightness: 120 }, this.states['light.wohnzimmer_decke']); this._apply('light.wohnzimmer_stehlampe', 'light', 'turn_on', { rgb_color: [255, 120, 40], brightness: 140 }, this.states['light.wohnzimmer_stehlampe']); }
      return;
    }
    if (service === 'turn_on') return this._set(eid, 'on');
    if (service === 'turn_off') return this._set(eid, 'off');
  }
  close() { clearInterval(this._tick); }
}

// ---------------------------------------------------------------- time travel
// a read-only client that shows the house at a moment in the past
export class SnapshotClient extends BaseClient {
  constructor(real, timelines) {
    super();
    this.real = real; this.tl = timelines; this.snapshot = true; this.demo = real.demo; this.connected = true;
    this.areas = real.areas; this.floors = real.floors; this.devices = real.devices; this.entities = real.entities; this.config = real.config;
    this._entityArea = real._entityArea; this._entityReg = real._entityReg;
    this.time = Date.now();
    this.setTime(this.time);
  }
  setTime(ms) {
    this.time = ms;
    const st = { ...this.real.states };
    for (const id in this.tl) {
      const list = this.tl[id]; let lo = 0, hi = list.length - 1, idx = -1;
      while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m].t <= ms) { idx = m; lo = m + 1; } else hi = m - 1; }
      if (idx >= 0) st[id] = { entity_id: id, state: list[idx].s, attributes: list[idx].a || {}, last_changed: new Date(list[idx].t).toISOString() };
    }
    st['sun.sun'] = this.real.states['sun.sun'];
    this.states = st;
    this.emit('state');
  }
  imageUrl(p) { return this.real.imageUrl(p); }
  callService() { return Promise.reject(new Error('Zeitreise: nur ansehen')); }
  toggle() { return Promise.reject(new Error('Zeitreise: nur ansehen')); }
  call(m) { return this.real.call(m); }
  timelines(...a) { return this.real.timelines(...a); }
  close() {}
}
