// Where 3D Captain runs (standalone page, HA sidebar panel, dashboard card) and where it keeps its plans.
import { BaseClient } from './ha.js';
import { say } from './ShutterNote.jsx';
import { route } from './twin.js';

const SCREEN_KEY = 'fab3d:screen';
export function screenId() {
  try {
    let id = localStorage.getItem(SCREEN_KEY);
    if (!id) { id = 'scr_' + Math.random().toString(36).slice(2, 8); localStorage.setItem(SCREEN_KEY, id); }
    return id;
  } catch (e) { return 'scr_' + Math.random().toString(36).slice(2, 8); }
}
export function screenName() {
  const ua = navigator.userAgent;
  const dev = /iPad/.test(ua) ? 'iPad' : /iPhone/.test(ua) ? 'iPhone' : /Silk|KF[A-Z]{2}/.test(ua) ? 'Fire-Tablet' : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android-Handy' : 'Android-Tablet') : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows-PC' : 'Browser';
  return dev + ' · ' + window.innerWidth + '×' + window.innerHeight;
}

// ---------------------------------------------------------------- client on top of the HA frontend's `hass`
export class HassClient extends BaseClient {
  constructor(hass) {
    super();
    this.connected = true;
    this.hosted = true;
    this.setHass(hass);
  }
  setHass(hass) {
    const first = !this.hass;
    const regChanged = !this.hass || hass.areas !== this.hass.areas || hass.entities !== this.hass.entities || hass.devices !== this.hass.devices || hass.floors !== this.hass.floors;
    const statesChanged = !this.hass || hass.states !== this.hass.states;
    this.hass = hass;
    this.states = hass.states;
    this.config = hass.config || this.config;
    this.url = hass.auth && hass.auth.data ? hass.auth.data.hassUrl : location.origin;
    this.language = this.captainLanguage || hass.language || 'de';
    if (regChanged) {
      this.areas = Object.values(hass.areas || {});
      this.floors = Object.values(hass.floors || {});
      this.devices = Object.values(hass.devices || {});
      this.entities = Object.values(hass.entities || {}).map((e) => ({ ...e, hidden_by: e.hidden ? 'user' : null }));
      this._indexRegistries();
    }
    if (!first && (statesChanged || regChanged)) this.emit(regChanged ? 'registry' : 'state');
  }
  imageUrl(p) { if (!p) return p; return /^https?:/.test(p) ? p : this.hass.hassUrl ? this.hass.hassUrl(p) : p; }
  call(msg) { return this.hass.callWS(msg); }
  // lights, shutters and thermostats another Captain plugin looks after are operated through that plugin (twin.js)
  callService(domain, service, data = {}, target) {
    return route(this, domain, service, data, target).then(
      ([d, s, to, note]) => { if (note) say(this, note); return this.hass.callService(d, s, data, to || target); },
      (e) => { say(this, e.message); throw e; },
    ).catch((e) => { this.error = e.message; this.emit('error'); throw e; });
  }
  subscribe(msg, cb) { return this.hass.connection.subscribeMessage(cb, msg); }
  async timelines(ids, start, end) {
    if (!ids.length) return {};
    const r = await this.call({ type: 'history/history_during_period', start_time: new Date(start).toISOString(), end_time: new Date(end).toISOString(), entity_ids: ids, include_start_time_state: true, significant_changes_only: false, minimal_response: false, no_attributes: false });
    const out = {};
    for (const id in r || {}) { let lastA = {}; out[id] = r[id].map((e) => { if (e.a) lastA = e.a; return { t: Math.round((e.lu || e.lc || 0) * 1000), s: e.s, a: lastA }; }); }
    return out;
  }
  async assist(text, language) {
    const r = await this.call({ type: 'conversation/process', text, language: language || this.language });
    const sp = r && r.response && r.response.speech && r.response.speech.plain;
    return sp ? sp.speech : '';
  }
  async getUserData(key) { const r = await this.call({ type: 'frontend/get_user_data', key }); return r ? r.value : null; }
  async setUserData(key, value) { return this.call({ type: 'frontend/set_user_data', key, value }); }
  close() {}
}

// ---------------------------------------------------------------- stores
// store: { kind, load(): Promise<doc|null>, save(doc), subscribe(onEvent) -> unsubscribe, screens(), reloadScreens(), backups(), restore(i) }

// plans kept by the 3D Captain integration: one copy for every user and tablet
export class IntegrationStore {
  constructor(client, meta = {}) { this.client = client; this.kind = 'integration'; this.meta = meta; this.screen = meta.screen || screenId(); this.rev = 0; }
  static async detect(client) {
    try { await client.call({ type: 'fab3d/get' }); return true; } catch (e) { return false; }
  }
  async load() { const r = await this.client.call({ type: 'fab3d/get' }); this.rev = r.rev; return r.doc; }
  // base_rev: Home Assistant refuses the save when another screen saved in between (no silent overwrite).
  // Then the other screen's version is kept as a backup and ours goes on top – nothing is lost, the app says so.
  save(doc, opts = {}) { const run = this._save(doc, opts); this._saving = run.catch(() => {}); return run; }
  async _save(doc, opts = {}) {
    const backup = !!opts.backup || (await this._dailyBackupDue());
    try {
      const r = await this.client.call({ type: 'fab3d/save', doc, backup, base_rev: this.rev });
      this.rev = r.rev; this.lastOwn = r.rev; return r;
    } catch (e) {
      if (!(e && (e.code === 'conflict' || /conflict/i.test(e.message || '')))) throw e;
      const cur = await this.client.call({ type: 'fab3d/get' }); this.rev = cur.rev;
      const r = await this.client.call({ type: 'fab3d/save', doc, backup: true, base_rev: this.rev });
      this.rev = r.rev; this.lastOwn = r.rev; return { ...r, conflict: true };
    }
  }
  // once a day the version before the first change is kept automatically (checked at most every few hours)
  async _dailyBackupDue() {
    if (this._autoChecked && Date.now() - this._autoChecked < 3 * 3600e3) return false;
    this._autoChecked = Date.now();
    try { const list = await this.backups(); const newest = Math.max(0, ...list.map((b) => b.at || 0)); return Date.now() / 1000 - newest > 86400; } catch (e) { return false; }
  }
  subscribe(onEvent) {
    const msg = { type: 'fab3d/subscribe', screen: this.screen, name: this.meta.name || screenName(), kind: this.meta.kind || 'panel' };
    if (this.meta.template) msg.template = this.meta.template;
    let unsub = null, closed = false;
    // Home Assistant announces a save before it answers it: wait for the answer, or the own save would reload the plan
    const handler = async (ev) => { if (ev.event === 'updated') await this._saving; if (ev.event === 'updated' && (ev.rev === this.lastOwn || ev.rev <= this.rev)) return; onEvent(ev); };
    const p = this.client.subscribe ? this.client.subscribe(msg, handler) : subscribeRaw(this.client, msg, handler);
    Promise.resolve(p).then((u) => { if (closed && u) u(); else unsub = u; }).catch(() => {});
    return () => { closed = true; if (unsub) unsub(); };
  }
  async screens() { return (await this.client.call({ type: 'fab3d/screens' })).screens; }
  reloadScreens(screen) { return this.client.callService('fab3d', 'reload_screens', screen ? { screen } : {}); }
  async backups() { return (await this.client.call({ type: 'fab3d/backups' })).backups; }
  restore(index) { return this.client.call({ type: 'fab3d/restore', index }); }
}

// raw websocket client (standalone page) has no subscribeMessage helper
function subscribeRaw(client, msg, cb) {
  if (!client.ws) return null;
  const id = client._id++;
  const h = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } for (const x of Array.isArray(m) ? m : [m]) if (x.id === id && x.type === 'event') cb(x.event); };
  client.ws.addEventListener('message', h);
  client.ws.send(JSON.stringify({ ...msg, id }));
  return () => { client.ws.removeEventListener('message', h); try { client.ws.send(JSON.stringify({ id: client._id++, type: 'unsubscribe_events', subscription: id })); } catch (e) {} };
}

// standalone without the integration: this browser + HA user data
export class LocalStore {
  constructor(client, keys) { this.client = client; this.kind = 'local'; this.keys = keys; }
  async load() {
    let local = null;
    for (const k of this.keys.local) { try { const v = JSON.parse(localStorage.getItem(k)); if (v) { local = v; break; } } catch (e) {} }
    if (this.client && !this.client.demo && this.client.getUserData) {
      try {
        let remote = null;
        for (const k of this.keys.ha) { remote = await this.client.getUserData(k); if (remote) break; }
        if (remote && remote.plans && (!local || (remote.savedAt || 0) > (local.savedAt || 0))) return remote;
      } catch (e) {}
    }
    return local;
  }
  async save(doc) {
    try { localStorage.setItem(this.keys.local[0], JSON.stringify(doc)); } catch (e) {}
    if (this.client && !this.client.demo && this.client.setUserData) {
      clearTimeout(this._t);
      this._t = setTimeout(() => this.client.setUserData(this.keys.ha[0], doc).catch(() => {}), 2500);
    }
  }
  subscribe() { return () => {}; }
  async screens() { return []; }
  reloadScreens() { location.reload(); }
  async backups() { return []; }
}
