import { LANGUAGES } from './i18n.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { domainOf, formatState, isOn, lightInfo, roomEntities, roomSensor, searchEntities } from './logic.js';

export const ICON = {
  light: '💡', switch: '🔌', cover: '🪟', climate: '🌡️', media_player: '📺', scene: '🎬', script: '⚡', button: '🔘', input_button: '🔘',
  lock: '🔒', vacuum: '🧹', camera: '📷', sensor: '📈', binary_sensor: '🔔', fan: '🌀', input_boolean: '🔘', device_tracker: '🚗', person: '🧍', weather: '⛅',
};

export function useClientVersion(client) {
  const [, set] = useState(0);
  useEffect(() => (client ? client.on(() => set((v) => v + 1)) : undefined), [client]);
}

function Slider({ value, onChange, min = 0, max = 100, step = 1, color }) {
  const [v, setV] = useState(value);
  const dragging = useRef(false);
  useEffect(() => { if (!dragging.current) setV(value); }, [value]);
  return (
    <input className="np-slider" type="range" min={min} max={max} step={step} value={v ?? 0}
      style={color ? { '--c': color } : undefined}
      onPointerDown={() => (dragging.current = true)}
      onChange={(e) => setV(+e.target.value)}
      onPointerUp={(e) => { dragging.current = false; onChange(+e.target.value); }}
      onKeyUp={(e) => onChange(+e.target.value)} />
  );
}

const SWATCHES = [[255, 214, 160], [255, 255, 255], [255, 120, 40], [255, 40, 60], [255, 60, 200], [140, 80, 255], [0, 229, 255], [40, 255, 120], [255, 220, 40]];

export function EntityControl({ client, eid, compact, onCamera }) {
  const s = client.states[eid];
  const d = domainOf(eid);
  if (!s) return <div className="np-row dim"><span className="np-ico">❔</span><span className="np-name">{eid}</span><span className="np-val">fehlt</span></div>;
  const a = s.attributes || {};
  const call = (dom, svc, data = {}) => client.callService(dom, svc, data, { entity_id: eid }).catch(() => {});
  const name = client.name(eid);
  const on = isOn(s);
  const head = (extra) => (
    <div className={'np-row' + (on ? ' on' : '') + (s.state === 'unavailable' ? ' dim' : '')}>
      <span className="np-ico">{ICON[d] || '•'}</span>
      <span className="np-name" title={eid}>{name}</span>
      <span className="np-val">{formatState(client, eid)}</span>
      {extra}
    </div>
  );
  const toggle = <button className={'np-tog' + (on ? ' on' : '')} onClick={() => client.toggle(eid)} aria-label="Umschalten"><i /></button>;
  switch (d) {
    case 'light': {
      const li = lightInfo(s);
      return (
        <div className="np-ctl">
          {head(toggle)}
          {!compact && <Slider value={Math.round((a.brightness || 0) / 2.55)} min={0} max={100} color={on ? `rgb(${li.rgb.join(',')})` : undefined}
            onChange={(v) => (v === 0 ? call('light', 'turn_off') : call('light', 'turn_on', { brightness_pct: v }))} />}
        </div>
      );
    }
    case 'cover': {
      const pos = a.current_position;
      return (
        <div className="np-ctl">
          {head(<span className="np-btns"><button onClick={() => call('cover', 'open_cover')}>▲</button><button onClick={() => call('cover', 'stop_cover')}>■</button><button onClick={() => call('cover', 'close_cover')}>▼</button></span>)}
          {!compact && pos != null && <Slider value={pos} onChange={(v) => call('cover', 'set_cover_position', { position: v })} />}
          {!compact && a.current_tilt_position != null && <Slider value={a.current_tilt_position} onChange={(v) => call('cover', 'set_cover_tilt_position', { tilt_position: v })} />}
        </div>
      );
    }
    case 'climate': {
      const step = a.target_temp_step || 0.5;
      const set = (t) => call('climate', 'set_temperature', { temperature: Math.round(t / step) * step });
      return (
        <div className="np-ctl">
          {head(<span className="np-btns">
            <button onClick={() => set((a.temperature || 20) - step)}>−</button>
            <b className="np-target">{a.temperature != null ? a.temperature + '°' : '–'}</b>
            <button onClick={() => set((a.temperature || 20) + step)}>+</button>
            <button className={s.state !== 'off' ? 'on' : ''} onClick={() => call('climate', 'set_hvac_mode', { hvac_mode: s.state === 'off' ? ((a.hvac_modes || []).find((m) => m !== 'off') || 'heat') : 'off' })}>⏻</button>
          </span>)}
        </div>
      );
    }
    case 'media_player':
      return (
        <div className="np-ctl">
          {head(<span className="np-btns">
            <button onClick={() => call('media_player', 'media_previous_track')}>⏮</button>
            <button onClick={() => call('media_player', 'media_play_pause')}>{s.state === 'playing' ? '⏸' : '▶'}</button>
            <button onClick={() => call('media_player', 'media_next_track')}>⏭</button>
            <button onClick={() => call('media_player', s.state === 'off' ? 'turn_on' : 'turn_off')}>⏻</button>
          </span>)}
          {!compact && a.volume_level != null && <Slider value={Math.round(a.volume_level * 100)} onChange={(v) => call('media_player', 'volume_set', { volume_level: v / 100 })} />}
        </div>
      );
    case 'scene': case 'script': case 'button': case 'input_button':
      return head(<button className="np-run" onClick={() => client.toggle(eid)}>Start</button>);
    case 'lock':
      return head(<button className={'np-run' + (s.state === 'locked' ? '' : ' warn')} onClick={() => call('lock', s.state === 'locked' ? 'unlock' : 'lock')}>{s.state === 'locked' ? 'Öffnen' : 'Verriegeln'}</button>);
    case 'vacuum':
      return head(<span className="np-btns"><button onClick={() => call('vacuum', 'start')}>▶</button><button onClick={() => call('vacuum', 'pause')}>⏸</button><button onClick={() => call('vacuum', 'return_to_base')}>⌂</button></span>);
    case 'camera':
      return head(<button className="np-run" onClick={() => onCamera && onCamera(eid)}>Ansehen</button>);
    case 'switch': case 'input_boolean': case 'fan': case 'siren': case 'humidifier': case 'automation':
      return head(toggle);
    case 'number': case 'input_number':
      return <div className="np-ctl">{head()}<Slider value={+s.state} min={a.min ?? 0} max={a.max ?? 100} step={a.step ?? 1} onChange={(v) => call(d, 'set_value', { value: v })} /></div>;
    default:
      return head();
  }
}

const ORDER = ['scene', 'script', 'light', 'cover', 'climate', 'media_player', 'switch', 'fan', 'lock', 'vacuum', 'camera', 'input_boolean', 'button', 'number', 'sensor', 'binary_sensor'];

export function RoomPanel({ client, plan, room, onClose, onCamera, vacuums }) {
  const ents = roomEntities(client, room).filter((e) => !['device_tracker', 'update', 'event', 'image', 'select', 'text', 'tts', 'stt', 'conversation', 'zone', 'sun', 'weather', 'person'].includes(domainOf(e)));
  ents.sort((x, y) => (ORDER.indexOf(domainOf(x)) + 99) % 99 - (ORDER.indexOf(domainOf(y)) + 99) % 99 || client.name(x).localeCompare(client.name(y)));
  const scenes = ents.filter((e) => ['scene', 'script'].includes(domainOf(e)));
  const rest = ents.filter((e) => !scenes.includes(e));
  const temp = roomSensor(client, room, 'temperature'), hum = roomSensor(client, room, 'humidity'), co2 = roomSensor(client, room, 'carbon_dioxide');
  const allOff = () => {
    const ids = ents.filter((e) => ['light', 'switch', 'media_player', 'fan'].includes(domainOf(e)) && isOn(client.states[e]));
    if (ids.length) client.callService('homeassistant', 'turn_off', {}, { entity_id: ids }).catch(() => {});
  };
  const vac = vacuums[0];
  const clean = () => {
    if (!vac) return;
    if (room.vacuumSegment) client.callService('vacuum', 'send_command', { command: 'app_segment_clean', params: String(room.vacuumSegment).split(',').map((x) => +x.trim()) }, { entity_id: vac }).catch(() => {});
    else client.callService('vacuum', 'start', {}, { entity_id: vac }).catch(() => {});
  };
  return (
    <aside className="np-panel np-room">
      <header>
        <div>
          <h2>{room.name}</h2>
          <div className="np-sub">
            {temp && <span>🌡 {formatState(client, temp.entity_id)}</span>}
            {hum && <span>💧 {formatState(client, hum.entity_id)}</span>}
            {co2 && <span>🫧 {formatState(client, co2.entity_id)}</span>}
            {!room.area && <span className="warn">Keine HA-Area zugeordnet</span>}
          </div>
        </div>
        <button className="np-x" onClick={onClose} aria-label="Schließen">✕</button>
      </header>
      {scenes.length > 0 && <div className="np-chips">{scenes.map((e) => <button key={e} onClick={() => client.toggle(e)}>{ICON[domainOf(e)]} {client.name(e)}</button>)}</div>}
      <div className="np-actions">
        <button onClick={allOff}>⏻ Alles aus</button>
        {vac && <button onClick={clean}>🧹 Raum saugen</button>}
      </div>
      <div className="np-list">
        {rest.map((e) => <EntityControl key={e} client={client} eid={e} onCamera={onCamera} />)}
        {!rest.length && <p className="np-empty">Keine Geräte in dieser Area.</p>}
      </div>
    </aside>
  );
}

export function QuickMenu({ client, eid, pos, onClose, onCamera }) {
  const s = client.states[eid]; const d = domainOf(eid);
  const ref = useRef();
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    setTimeout(() => window.addEventListener('pointerdown', h), 0);
    return () => window.removeEventListener('pointerdown', h);
  }, []);
  if (!s) return null;
  const style = { left: Math.min(pos.x, window.innerWidth - 300), top: Math.min(pos.y, window.innerHeight - 260) };
  const call = (svc, data) => client.callService(d, svc, data, { entity_id: eid }).catch(() => {});
  return (
    <div className="np-quick" style={style} ref={ref}>
      <EntityControl client={client} eid={eid} onCamera={onCamera} />
      {d === 'light' && (
        <>
          <div className="np-swatches">
            {SWATCHES.map((c, i) => <button key={i} style={{ background: `rgb(${c.join(',')})` }} onClick={() => call('turn_on', { rgb_color: c })} />)}
          </div>
          <div className="np-chips small">
            <button onClick={() => call('turn_on', { color_temp_kelvin: 2700 })}>Warm</button>
            <button onClick={() => call('turn_on', { color_temp_kelvin: 4000 })}>Neutral</button>
            <button onClick={() => call('turn_on', { color_temp_kelvin: 6000 })}>Kalt</button>
            <button onClick={() => call('turn_on', { brightness_pct: 100 })}>100 %</button>
            <button onClick={() => call('turn_on', { brightness_pct: 20 })}>20 %</button>
          </div>
        </>
      )}
    </div>
  );
}

export function CentralMenu({ client, plans, settings, onClose, onCamera }) {
  const lights = new Set(), covers = new Set();
  for (const p of plans) {
    for (const r of p.rooms) for (const e of roomEntities(client, r)) { if (e.startsWith('light.')) lights.add(e); if (e.startsWith('cover.')) covers.add(e); }
    for (const d of [...p.devices, ...p.furniture]) if (d.entity && d.entity.startsWith('light.')) lights.add(d.entity);
    for (const o of p.openings) if (o.cover) covers.add(o.cover);
  }
  const L = [...lights], C = [...covers];
  const onCount = L.filter((e) => isOn(client.states[e])).length;
  const svc = (dom, s, ids) => ids.length && client.callService(dom, s, {}, { entity_id: ids }).catch(() => {});
  return (
    <aside className="np-panel np-central">
      <header><div><h2>⭐ Zentrale</h2><div className="np-sub"><span>{onCount} von {L.length} Lichtern an</span></div></div><button className="np-x" onClick={onClose}>✕</button></header>
      <div className="np-actions">
        <button onClick={() => svc('light', 'turn_on', L)}>💡 Alle an</button>
        <button onClick={() => svc('light', 'turn_off', L)}>🌑 Alle aus</button>
        <button onClick={() => svc('cover', 'open_cover', C)}>▲ Rollos auf</button>
        <button onClick={() => svc('cover', 'close_cover', C)}>▼ Rollos zu</button>
      </div>
      {(settings.customButtons || []).length > 0 && <div className="np-chips">{settings.customButtons.map((b, i) => <button key={i} onClick={() => runCustomButton(client, b)}>{b.icon && b.icon.startsWith('mdi:') ? <ha-icon icon={b.icon} /> : b.icon || '⭐'} {b.name || client.name(b.entity)}</button>)}</div>}
      <h3>Favoriten</h3>
      <div className="np-list">
        {(settings.favorites || []).map((e) => <EntityControl key={e} client={client} eid={e} onCamera={onCamera} />)}
        {!(settings.favorites || []).length && <p className="np-empty">Favoriten legst du in den Einstellungen fest.</p>}
      </div>
      <h3>Lichter, die an sind</h3>
      <div className="np-list">{L.filter((e) => isOn(client.states[e])).map((e) => <EntityControl key={e} client={client} eid={e} compact />)}</div>
    </aside>
  );
}

export function SearchBox({ client, plans, onPick, onClose }) {
  const [q, setQ] = useState('');
  const res = useMemo(() => searchEntities(client, plans, q), [q, client.version]);
  return (
    <div className="np-search">
      <input autoFocus placeholder="Wo ist …? Raum oder Gerät suchen" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); if (e.key === 'Enter' && res[0]) onPick(res[0]); }} />
      {res.length > 0 && <ul>{res.map((r, i) => (
        <li key={i} onClick={() => onPick(r)}><span>{r.type === 'room' ? '🏠' : ICON[domainOf(r.entity)] || '•'}</span><b>{r.label}</b><small>{r.sub}</small>{r.entity && <em>{formatState(client, r.entity)}</em>}</li>
      ))}</ul>}
    </div>
  );
}

export function AlertBanner({ alerts, onJump }) {
  if (!alerts.length) return null;
  const a = alerts[0];
  return (
    <div className="fx-alertwrap"><div className={'np-alert ' + a.level} title={a.text} onClick={() => onJump(a)}>
      <span>{a.level === 'alarm' ? (a.kind === 'power' ? '⚡' : '🚨') : a.level === 'info' ? '📡' : a.kind === 'windowwatch' ? '🪟' : '⚠️'}</span><b>{a.text}</b>{alerts.length > 1 && <small>+{alerts.length - 1} weitere</small>}{a.roomId && <button>Hinspringen</button>}
    </div></div>
  );
}

export function CameraModal({ client, eid, onClose }) {
  const [t, setT] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setT(Date.now()), 2000); return () => clearInterval(i); }, []);
  const s = client.states[eid];
  const pic = s && s.attributes.entity_picture;
  const src = pic ? client.imageUrl(pic) + (pic.includes('?') ? '&' : '?') + '_t=' + t : null;
  return (
    <div className="np-modal" onClick={onClose}>
      <div className="np-modal-box" onClick={(e) => e.stopPropagation()}>
        <header><h2>📷 {client.name(eid)}</h2><button className="np-x" onClick={onClose}>✕</button></header>
        {src ? <img src={src} alt={client.name(eid)} /> : <div className="np-cam-demo"><div className="scan" /><span>{client.demo ? 'Demo-Modus: hier erscheint das Live-Bild deiner Kamera' : 'Kein Bild verfügbar'}</span></div>}
      </div>
    </div>
  );
}

export function runCustomButton(client, b) {
  const a = b.action || 'toggle';
  if (a === 'url') { if (b.url) window.open(b.url, b.url.startsWith('/') ? '_self' : '_blank'); return; }
  if (a === 'run' && b.entity) { const d = b.entity.split('.')[0]; return client.callService(d, d === 'scene' ? 'turn_on' : d === 'automation' ? 'trigger' : 'turn_on', {}, { entity_id: b.entity }).catch(() => {}); }
  if (a === 'service' && b.service) { const [d, sv] = b.service.split('.'); let data = {}; try { data = b.data ? JSON.parse(b.data) : {}; } catch (e) {} return client.callService(d, sv, data, b.entity ? { entity_id: b.entity } : undefined).catch(() => {}); }
  if (b.entity) client.toggle(b.entity);
}

export function SettingsPanel({ doc, setSettings, client, store, onClose, onExport, onImport, onDisconnect, haStatus, setHaStatus, setDoc, toast }) {
  const st = doc.settings;
  const set = (k, v) => setSettings({ ...st, [k]: v });
  const [fav, setFav] = useState('');
  const [screens, setScreens] = useState(null);
  const [backups, setBackups] = useState(null);
  const allEnts = Object.keys(client.states).sort();
  useEffect(() => {
    if (!store) return;
    store.screens().then(setScreens).catch(() => setScreens([]));
    store.backups().then(setBackups).catch(() => setBackups([]));
  }, [store]);
  const where = !store ? '' : store.kind === 'integration' ? 'Pläne liegen in der 3D Captain-Integration – alle Benutzer und Tablets sehen denselben Stand.' : client.demo ? 'Demo – Änderungen bleiben nur in diesem Browser.' : 'Pläne liegen in diesem Browser und in deinem HA-Benutzerprofil. Mit der 3D Captain-Integration teilen sich alle Tablets einen Stand.';
  return (
    <aside className="np-panel np-settings">
      <header><div><h2>⚙ Einstellungen</h2></div><button className="np-x" onClick={onClose}>✕</button></header>
      <h3>🌦 Wetter & Warnungen</h3>
      {(() => {
        const ad = st.addon || {}, w = ad.weather || {}, wr = st.warn || {};
        const setW = (k, v) => setSettings({ ...st, addon: { ...ad, weather: { ...w, [k]: v } } });
        const setR = (k, v) => setSettings({ ...st, warn: { ...wr, [k]: v } });
        const chkW = (k, l) => <label className="np-check"><input type="checkbox" checked={w[k] !== false} onChange={(e) => setW(k, e.target.checked)} /> {l}</label>;
        const chkR = (k, l) => <label className="np-check"><input type="checkbox" checked={wr[k] !== false} onChange={(e) => setR(k, e.target.checked)} /> {l}</label>;
        const chkS = (k, l, def = true) => <label className="np-check"><input type="checkbox" checked={st[k] === undefined ? def : !!st[k]} onChange={(e) => set(k, e.target.checked)} /> {l}</label>;
        const ws = allEnts.filter((e) => e.startsWith('weather.'));
        return (<>
          <label className="np-field">Wetter-Entität<select value={w.entity || ''} onChange={(e) => { setW('entity', e.target.value); }}><option value="">Automatisch</option>{ws.map((e) => <option key={e} value={e}>{client.name(e)}</option>)}</select></label>
          {chkW('rain', 'Regen')}{chkW('snow', 'Schnee')}{chkW('fog', 'Nebel (graut die Szene ein)')}{chkW('clouds', 'Wolken dunkeln Himmel und Sonne ab')}{chkW('lightning', 'Blitze bei Gewitter')}{chkW('sky', 'Sonne und Mond am Himmel')}
          {chkR('rain', 'Warnung: Fenster offen bei Regen')}
          <label className="np-field">Regen von eigener Wetterstation<select value={wr.rainEntity || ''} onChange={(e) => setR('rainEntity', e.target.value || undefined)}><option value="">– Wetter-Entität –</option>{allEnts.filter((e) => /^(binary_sensor|sensor)\..*(rain|regen|niederschlag)/i.test(e)).map((e) => <option key={e} value={e}>{client.name(e)}</option>)}</select></label>
          {chkR('names', 'Gerätenamen in Warnungen zeigen')}
          {chkR('unavailable', 'Warnen, wenn ein Fenster- oder Türkontakt nicht verfügbar ist')}
          <label className="np-field">Stromausfall melden mit<select value={wr.powerEntity || ''} onChange={(e) => setR('powerEntity', e.target.value || undefined)}><option value="">Automatisch erkennen</option>{allEnts.filter((e) => /^(binary_sensor|sensor)\./.test(e) && /(power|strom|netz|ups|grid|mains)/i.test(e)).map((e) => <option key={e} value={e}>{client.name(e)}</option>)}</select></label>
          {chkS('sunPatches', 'Sonnenlicht durch die Fenster')}{chkS('sunPath', 'Sonnenbahn und Hausschatten')}{chkS('windowGlow', 'Fenster leuchten nachts nach draußen')}
        </>);
      })()}
      <h3>🎨 Designs umschalten</h3>
      <label className="np-field">Umschalten (bei „Hausplan“ und „Auto“)<select value={st.styleSwitch || 'sun'} onChange={(e) => set('styleSwitch', e.target.value)}><option value="sun">nach Sonne</option><option value="time">nach Uhrzeit</option></select></label>
      {st.styleSwitch === 'time' && <div className="np-grid3"><label>Tag ab<input type="time" value={st.dayFrom || '06:30'} onChange={(e) => set('dayFrom', e.target.value)} /></label><label>Abend ab<input type="time" value={st.eveningFrom || '18:00'} onChange={(e) => set('eveningFrom', e.target.value)} /></label><label>Nacht ab<input type="time" value={st.nightFrom || '23:00'} onChange={(e) => set('nightFrom', e.target.value)} /></label></div>}
      <label className="np-field">Design aus Helfer-Entität (input_select mit Design-Namen)<select value={st.styleEntity || ''} onChange={(e) => set('styleEntity', e.target.value || undefined)}><option value="">– keiner –</option>{allEnts.filter((e) => /^(input_select|select|input_text)\./.test(e)).map((e) => <option key={e} value={e}>{client.name(e)}</option>)}</select></label>
      <h3>🖼 Hintergrund</h3>
      {(() => { const bg = st.background || {}; const setB = (k, v) => set('background', { ...bg, [k]: v }); return (<>
        <label className="np-field">Hinter dem Haus<select value={bg.mode || 'sky'} onChange={(e) => setB('mode', e.target.value)}><option value="sky">Himmel des Designs (Standard)</option><option value="color">Eine Farbe</option><option value="gradient">Farbverlauf</option></select></label>
        {bg.mode === 'color' && <label className="np-field">Farbe<input type="color" value={bg.color || '#20242c'} onChange={(e) => setB('color', e.target.value)} /></label>}
        {bg.mode === 'gradient' && <div className="np-grid3"><label>Oben<input type="color" value={bg.color || '#4a5468'} onChange={(e) => setB('color', e.target.value)} /></label><label>Unten<input type="color" value={bg.color2 || '#20242c'} onChange={(e) => setB('color2', e.target.value)} /></label></div>}
      </>); })()}
      <h3>🌐 Sprache</h3>
      <label className="np-field">Sprache<select value={st.language || 'auto'} onChange={(e) => set('language', e.target.value)}>{Object.entries(LANGUAGES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <h3>📱 Wandtablet</h3>
      <label className="np-check"><input type="checkbox" checked={!!st.switchOnlyInRoom} onChange={(e) => set('switchOnlyInRoom', e.target.checked)} /> Geräte nur im geöffneten Raum schalten (erstes Tippen öffnet den Raum)</label>
      <label className="np-check"><input type="checkbox" checked={!!st.lockView} onChange={(e) => set('lockView', e.target.checked)} /> 3D-Blickwinkel sperren (nur noch zoomen und verschieben)</label>
      <label className="np-field">Zurück zur Startansicht nach (Sek., 0 = nie)<input type="number" min="0" value={st.idleReturn} onChange={(e) => set('idleReturn', +e.target.value)} /></label>
      <label className="np-check"><input type="checkbox" checked={!!st.orbitIdle} onChange={(e) => set('orbitIdle', e.target.checked)} /> Langsam drehen, wenn untätig (Bildschirmschoner)</label>
      <label className="np-field">Nachts dimmen<select value={st.nightDim} onChange={(e) => set('nightDim', e.target.value)}><option value="off">Aus</option><option value="sun">Nach Sonnenuntergang</option><option value="22:00-06:00">22:00–06:00</option><option value="23:00-06:30">23:00–06:30</option></select></label>
      <h3>🖥 Bildschirme</h3>
      {screens && screens.length > 0 ? <div className="np-list">{screens.map((sc) => <div key={sc.screen} className="np-row"><span className="np-ico">{sc.kind === 'card' ? '🧩' : '🖥'}</span><span className="np-name">{sc.name}<small className="np-sub2"> · {sc.user || ''} · {sc.screen}</small></span><button onClick={() => store.reloadScreens(sc.screen)}>↻</button></div>)}</div> : <p className="np-hint">{store && store.kind === 'integration' ? 'Keine anderen Bildschirme offen.' : 'Die Liste offener Bildschirme gibt es mit der 3D Captain-Integration.'}</p>}
      {store && store.kind === 'integration' && <div className="np-actions"><button onClick={() => store.reloadScreens().then(() => toast && toast('Alle Bildschirme werden neu geladen.'))}>↻ Alle Bildschirme neu laden</button></div>}
      <h3>🏠 Haus</h3>
      <label className="np-field">Raumnamen-Größe {st.roomNameSize || 100} %<input type="range" min="60" max="200" step="10" value={st.roomNameSize || 100} onChange={(e) => set('roomNameSize', +e.target.value)} /></label>
      <label className="np-field">Start-Etage<select value={st.startFloor || ''} onChange={(e) => set('startFloor', e.target.value || undefined)}><option value="">Ganzes Haus</option>{((doc.plans.find((p) => p.id === doc.activePlan) || doc.plans[0]).floors || []).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
      <h3>⭐ Favoriten</h3>
      <div className="np-chips small">{(st.favorites || []).map((e) => <button key={e} onClick={() => set('favorites', st.favorites.filter((x) => x !== e))}>{client.name(e)} ✕</button>)}</div>
      <div className="np-inline"><input list="np-all-ents" value={fav} placeholder="entity_id hinzufügen" onChange={(e) => setFav(e.target.value)} /><button onClick={() => { if (fav && client.states[fav]) { set('favorites', [...new Set([...(st.favorites || []), fav])]); setFav(''); } }}>＋</button></div>
      <h4>Eigene Knöpfe</h4>
      {(st.customButtons || []).map((b, i) => {
        const upd = (k, v) => set('customButtons', st.customButtons.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
        return (
          <div key={i} className="fx-cbtn">
            <label>Name<input value={b.name || ''} onChange={(e) => upd('name', e.target.value)} /></label>
            <label>Symbol (Emoji oder mdi:…)<input value={b.icon || ''} onChange={(e) => upd('icon', e.target.value)} /></label>
            <label>Aktion<select value={b.action || 'toggle'} onChange={(e) => upd('action', e.target.value)}><option value="toggle">Umschalten</option><option value="run">Szene/Skript starten</option><option value="service">Dienst aufrufen</option><option value="url">Seite öffnen</option></select></label>
            {(b.action || 'toggle') !== 'url' && <label>Entität<input list="np-all-ents" value={b.entity || ''} onChange={(e) => upd('entity', e.target.value)} /></label>}
            {b.action === 'service' && <label>Dienst (domain.service)<input value={b.service || ''} placeholder="light.turn_on" onChange={(e) => upd('service', e.target.value)} /></label>}
            {b.action === 'service' && <label className="wide">Daten (JSON)<input value={b.data || ''} placeholder='{"brightness_pct": 40}' onChange={(e) => upd('data', e.target.value)} /></label>}
            {b.action === 'url' && <label className="wide">Adresse<input value={b.url || ''} placeholder="/lovelace/0" onChange={(e) => upd('url', e.target.value)} /></label>}
            <button className="wide" onClick={() => set('customButtons', st.customButtons.filter((_, j) => j !== i))}>Knopf entfernen</button>
          </div>
        );
      })}
      <button onClick={() => set('customButtons', [...(st.customButtons || []), { name: 'Neuer Knopf', icon: '⭐', action: 'toggle' }])}>＋ Eigener Knopf</button>
      <datalist id="np-all-ents">{allEnts.map((e) => <option key={e} value={e}>{client.name(e)}</option>)}</datalist>
      <h3>💾 Daten & Sicherung</h3>
      <p className="np-hint">{where}</p>
      <div className="np-actions">
        <button onClick={onExport}>⬇ Komplett-Backup (JSON)</button>
        <label className="np-filebtn">⬆ Backup einspielen<input type="file" accept=".json,application/json" onChange={(e) => e.target.files[0] && onImport(e.target.files[0])} /></label>
        {store && store.kind === 'integration' && <button onClick={() => store.save(doc, { backup: true }).then(() => { toast && toast('Sicherungspunkt angelegt.'); store.backups().then(setBackups); })}>📌 Sicherungspunkt</button>}
      </div>
      {backups && backups.length > 0 && <div className="np-list">{[...backups].reverse().map((b) => <div key={b.index} className="np-row"><span className="np-ico">🕓</span><span className="np-name">{new Date(b.at * 1000).toLocaleString('de-DE')}</span><button onClick={() => store.restore(b.index).then(() => toast && toast('Stand wiederhergestellt.'))}>Wiederherstellen</button></div>)}</div>}
      {haStatus && <p className="np-hint">{haStatus}</p>}
      <h3>🔗 Verbindung</h3>
      <p className="np-hint">{client.demo ? 'Demo-Modus mit Beispieldaten.' : client.hosted ? 'Läuft in Home Assistant · ' + Object.keys(client.states).length + ' Entitäten' : 'Verbunden mit ' + client.url + ' · ' + Object.keys(client.states).length + ' Entitäten'}</p>
      {onDisconnect && <div className="np-actions"><button onClick={onDisconnect}>{client.demo ? 'Mit Home Assistant verbinden' : 'Trennen'}</button></div>}
    </aside>
  );
}

export function Toast({ text, onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 4500); return () => clearTimeout(t); }, [text]);
  return <div className="np-toast">{text}</div>;
}

export function Joystick({ onMove }) {
  const ref = useRef(); const [p, setP] = useState(null);
  const move = (e) => {
    const r = ref.current.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    setP([x, y]); onMove({ x, y: -y });
  };
  const end = () => { setP(null); onMove({ x: 0, y: 0 }); };
  return (
    <div className="np-joy" ref={ref} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={(e) => p && move(e)} onPointerUp={end} onPointerCancel={end}>
      <i style={p ? { transform: `translate(${p[0] * 35}px, ${p[1] * 35}px)` } : undefined} />
    </div>
  );
}
