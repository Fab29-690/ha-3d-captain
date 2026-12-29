// Home Assistant frontend entry: <fab3d-panel> for the sidebar, <fab3d-card> for dashboards and its
// visual editor <fab3d-card-editor>. Loaded by the 3D Captain integration.
import React from 'react';
import { createRoot } from 'react-dom/client';
import css from './css.js';
import { fitPanel } from './Mobile.jsx';
import { gone, shown } from './update.js';
import App from './app.jsx';
import { HassClient, IntegrationStore, LocalStore, screenName } from './hosts.js';
import { STYLES } from './styles.js';
import { VERSION } from './layout.jsx';

const HOST_CSS = css.replace(/:root\s*\{/, ':host {').replace(/html, body, #root\s*\{/, '.fx-hostroot {') + `
:host { display: block; height: 100%; }
.fx-hostroot { position: relative; width: 100%; height: 100%; overflow: clip; }
.fx-hostroot .np-app { position: absolute; }
.fx-menu-btn { position: absolute; z-index: 20; left: 6px; top: 6px; width: 40px; height: 40px; border-radius: 50%; border: 1px solid rgba(0,229,255,.25); background: rgba(10,8,30,.86); color: #e6f6ff; font-size: 20px; cursor: pointer; }
.fx-narrow .fx-top { padding-left: 52px; }
`;
const KEYS = { local: ['fab3d:doc', 'neonplan-react:doc'], ha: ['fab3d', 'neonplan_react'] };

async function pickStore(client, meta) {
  return (await IntegrationStore.detect(client)) ? new IntegrationStore(client, meta) : new LocalStore(client, KEYS);
}

function mount(el, hass, meta, props, height) {
  const shadow = el.shadowRoot || el.attachShadow({ mode: 'open' });
  shadow.innerHTML = '';
  const style = document.createElement('style'); style.textContent = HOST_CSS; shadow.appendChild(style);
  const wrap = document.createElement(props.card ? 'ha-card' : 'div');
  wrap.style.cssText = props.card ? `display:block;overflow:hidden;height:${height};position:relative;` : 'display:block;height:100%;position:relative;';
  // Home Assistant gives the panel no height of its own: then fill the window
  if (!props.card) requestAnimationFrame(() => { if (el.getBoundingClientRect().height < 10) { el.style.display = 'block'; el.style.height = '100vh'; el.style.height = '100dvh'; wrap.style.height = '100%'; } });
  const root = document.createElement('div'); root.className = 'fx-hostroot'; wrap.appendChild(root); shadow.appendChild(wrap);
  el._client = new HassClient(hass);
  el._root = createRoot(root);
  el._wrap = wrap;
  pickStore(el._client, meta).then((store) => { el._store = store; el._render(); });
}

class Fab3DPanel extends HTMLElement {
  set hass(h) { this._hass = h; if (this._client) this._client.setHass(h); else if (this.isConnected) this._init(); }
  get hass() { return this._hass; }
  set narrow(n) { this._narrow = n; this._menuBtn(); }
  set panel(p) { this._panel = p; }
  set route(r) { this._route = r; }
  connectedCallback() { if (this._hass && !this._client) this._init(); }
  disconnectedCallback() { gone(this); if (this._root) { this._stopFit?.(); this._root.unmount(); this._root = null; this._client = null; } }
  _init() { mount(this, this._hass, { kind: 'panel', name: screenName() + ' · Seitenleiste' }, {}, '100%'); this._menuBtn(); this._stopFit = fitPanel(this, this._wrap); shown(this, VERSION); }
  _menuBtn() {
    if (!this.shadowRoot || !this._wrap) return;
    let b = this.shadowRoot.querySelector('.fx-menu-btn');
    this._wrap.classList.toggle('fx-narrow', !!this._narrow);
    if (this._narrow && !b) {
      b = document.createElement('button'); b.className = 'fx-menu-btn'; b.textContent = '☰'; b.title = 'Menü';
      b.onclick = () => this.dispatchEvent(new Event('hass-toggle-menu', { bubbles: true, composed: true }));
      this._wrap.appendChild(b);
    } else if (!this._narrow && b) b.remove();
  }
  _render() { if (this._root && this._store) this._root.render(<App client={this._client} store={this._store} host="panel" />); }
}

class Fab3DCard extends HTMLElement {
  get hass() { return this._hass; }
  static getConfigElement() { return document.createElement('fab3d-card-editor'); }
  static getStubConfig() { return { height: 420 }; }
  setConfig(config) {
    if (!config) throw new Error('3D Captain: keine Konfiguration');
    const changedSize = !this._config || this._config.height !== config.height || this._config.fill !== config.fill;
    this._config = { ...config };
    if (this._client && changedSize && this._wrap) this._wrap.style.height = this._height();
    if (this._client) this._render();
  }
  _height() { const c = this._config || {}; return c.fill ? 'calc(100dvh - var(--header-height, 56px) - 16px)' : (c.height || 420) + 'px'; }
  set hass(h) { this._hass = h; if (this._client) this._client.setHass(h); else if (this.isConnected && this._config) this._init(); }
  connectedCallback() { if (this._hass && this._config && !this._client) this._init(); }
  disconnectedCallback() { gone(this); if (this._root) { this._root.unmount(); this._root = null; this._client = null; } }
  _init() { mount(this, this._hass, { kind: 'card', name: screenName() + ' · Karte', template: this._config.template }, { card: true }, this._height()); shown(this, VERSION); }
  _render() { if (this._root && this._store) this._root.render(<App client={this._client} store={this._store} host="card" card={this._config} />); }
  getCardSize() { return Math.ceil(((this._config && this._config.height) || 420) / 50); }
  getGridOptions() { return { columns: 'full', rows: Math.ceil(((this._config && this._config.height) || 420) / 56), min_rows: 4 }; }
}

const LABELS = {
  template: 'Kartenvorlage aus dem Editor (dann zählt nur sie)', plan: 'Grundriss', floor: 'Etage', room: 'Raum öffnen', rooms: 'Nur diese Räume zeigen',
  height: 'Höhe', fill: 'Ganzer Bildschirm', header: 'Etagen-Leiste zeigen', compact: 'Ohne Etagen-Vorschaubilder', no_chips: 'Ohne Status-Chips', quality: 'Leistung', theme: 'Style', style_entity: 'Design aus Helfer (input_select/select mit Design-Namen)', accent: 'Akzentfarbe (#00e5ff)',
  voice: 'Mikrofon-Knopf', voice_area: 'Raum, in dem dieses Tablet hängt', idle_return: 'Kiosk: zurück zur Startansicht nach (Sekunden)', night: 'Kiosk: nachts dimmen', kiosk: 'Kiosk-Modus', hide_ui: 'Alle Knöpfe ausblenden',
};

class Fab3DCardEditor extends HTMLElement {
  setConfig(c) { this._config = { ...c }; this._render(); }
  set hass(h) {
    this._hass = h;
    if (!this._doc && !this._loading) {
      this._loading = true;
      h.callWS({ type: 'fab3d/get' }).then((r) => { this._doc = r.doc || { plans: [], templates: {} }; this._render(); }).catch(() => { this._doc = { plans: [], templates: {} }; this._render(); });
    }
    if (this._form) this._form.hass = h;
  }
  _schema() {
    const d = this._doc || { plans: [], templates: {} }; const c = this._config || {};
    const plans = d.plans || [];
    const plan = plans.find((p) => p.id === c.plan) || plans.find((p) => p.id === d.activePlan) || plans[0];
    const opt = (list) => list.map(([value, label]) => ({ value, label }));
    const tpls = Object.entries(d.templates || {}).map(([k, t]) => [k, t.name || k]);
    return [
      { name: 'template', selector: { select: { mode: 'dropdown', options: opt([['', '– keine –'], ...tpls]) } } },
      { name: 'plan', selector: { select: { mode: 'dropdown', options: opt([...plans.map((p) => [p.id, p.name]), ['site', 'Grundstück (alle Gebäude)']]) } } },
      { name: 'floor', selector: { select: { mode: 'dropdown', options: opt([['', 'Alle Etagen'], ...((plan && plan.floors) || []).map((f) => [f.id, f.name])]) } } },
      { name: 'rooms', selector: { select: { multiple: true, mode: 'list', options: opt(((plan && plan.rooms) || []).map((r) => [r.id, r.name])) } } },
      { name: 'height', selector: { number: { min: 200, max: 1600, step: 10, mode: 'box', unit_of_measurement: 'px' } } },
      { name: 'fill', selector: { boolean: {} } },
      { name: 'header', selector: { boolean: {} } },
      { name: 'compact', selector: { boolean: {} } },
      { name: 'no_chips', selector: { boolean: {} } },
      { name: 'theme', selector: { select: { mode: 'dropdown', options: opt([['', 'wie im Panel'], ...Object.entries(STYLES).map(([k, s]) => [k, s.name])]) } } },
      { name: 'style_entity', selector: { entity: { domain: ['input_select', 'select', 'input_text'] } } },
      { name: 'accent', selector: { text: {} } },
      { name: 'quality', selector: { select: { mode: 'dropdown', options: opt([['auto', 'Wie das Gerät (Standard)'], ['high', 'Hoch'], ['medium', 'Ausgewogen'], ['low', 'Sparsam']]) } } },
      { name: 'voice', selector: { boolean: {} } },
      { name: 'voice_area', selector: { area: {} } },
      { name: 'kiosk', selector: { boolean: {} } },
      { name: 'hide_ui', selector: { boolean: {} } },
      { name: 'idle_return', selector: { number: { min: 0, max: 3600, step: 5, mode: 'box', unit_of_measurement: 's' } } },
      { name: 'night', selector: { select: { mode: 'dropdown', options: opt([['off', 'aus'], ['sun', 'nach Sonnenuntergang'], ['22:00-06:00', '22–6 Uhr'], ['23:00-06:30', '23–6:30 Uhr']]) } } },
    ];
  }
  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.computeLabel = (s) => LABELS[s.name] || s.name;
      this._form.addEventListener('value-changed', (ev) => {
        const config = { ...ev.detail.value };
        for (const k of Object.keys(config)) if (config[k] === '' || (Array.isArray(config[k]) && !config[k].length)) delete config[k];
        config.type = this._config.type || 'custom:fab3d-card';
        this._config = config;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
        this._form.schema = this._schema();
      });
      const note = document.createElement('p');
      note.style.cssText = 'margin:0 0 8px;color:var(--secondary-text-color);font-size:13px';
      note.textContent = '3D Captain ' + VERSION + ' – Grundrisse zeichnest du in der Seitenleiste unter „3D Captain“ → Editor.';
      this.appendChild(note); this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.data = { header: true, quality: 'auto', ...this._config };
    this._form.schema = this._schema();
  }
}

if (!customElements.get('fab3d-panel')) customElements.define('fab3d-panel', Fab3DPanel);
if (!customElements.get('fab3d-card')) customElements.define('fab3d-card', Fab3DCard);
if (!customElements.get('fab3d-card-editor')) customElements.define('fab3d-card-editor', Fab3DCardEditor);
window.customCards = window.customCards || [];
if (!window.customCards.some((c) => c.type === 'fab3d-card')) window.customCards.push({ type: 'fab3d-card', name: '3D Captain', description: 'Dein Zuhause als lebender 3D-Grundriss – ein Raum, eine Etage oder das ganze Haus.', preview: false });
console.info('%c 3D Captain %c ' + VERSION + ' ', 'background:#00e5ff;color:#05010f;font-weight:700', 'background:#05010f;color:#00e5ff');
