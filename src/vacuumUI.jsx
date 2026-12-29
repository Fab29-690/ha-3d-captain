// Saugroboter-Karte: opens when a robot vacuum is tapped (like NextFloor, which opens the robot's full card instead of
// just starting it). Everything comes from Home Assistant: the vacuum's attributes plus the other entities of the
// same device (map camera, selects, switches, buttons). Works with any vacuum; Dreame/Roborock get rooms and more.
import { backdrop } from './backdrop.js';
import React, { useEffect, useState } from 'react';
import { domainOf, formatState } from './logic.js';
import { CamImage } from './addonsUI.jsx';

const STATE_DE = { cleaning: 'saugt', docked: 'in der Station', returning: 'fährt zur Station', idle: 'bereit', paused: 'pausiert', error: 'Fehler', unavailable: 'nicht erreichbar' };
const FAN_DE = { silent: 'Leise', quiet: 'Leise', standard: 'Standard', strong: 'Stark', turbo: 'Turbo', max: 'Max', gentle: 'Sanft', balanced: 'Ausgewogen', off: 'Aus' };
// consumables as Dreame / Roborock report them (percent left)
const PARTS = [['main_brush_left', 'Hauptbürste', 'reset_main_brush'], ['side_brush_left', 'Seitenbürste', 'reset_side_brush'], ['filter_left', 'Filter', 'reset_filter'], ['mop_pad_left', 'Wischpad', 'reset_mop_pad'],
  ['sensor_dirty_left', 'Sensoren', 'reset_sensor'], ['detergent_left', 'Reinigungsmittel', 'reset_detergent'], ['silver_ion_left', 'Silberionen', 'reset_silver_ion']];
const pretty = (s) => { const t = String(s ?? '').replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
const ok = (s) => s && s.state !== 'unavailable' && s.state !== 'unknown';

// rooms the robot knows: Dreame lists them per map, otherwise the rooms of the plan with a vacuum segment
export function vacuumRooms(so, planRooms = []) {
  const a = (so && so.attributes) || {};
  if (a.rooms && typeof a.rooms === 'object') {
    const lists = Array.isArray(a.rooms) ? [a.rooms] : Object.values(a.rooms);
    const list = (a.selected_map && !Array.isArray(a.rooms) && a.rooms[a.selected_map]) || lists[0] || [];
    const out = list.filter((r) => r && r.id != null).map((r) => ({ id: r.id, name: r.name || 'Raum ' + r.id }));
    if (out.length) return out;
  }
  return planRooms.filter((r) => r.vacuumSegment).map((r) => ({ id: String(r.vacuumSegment).split(',').map((x) => +x.trim()), name: r.name }));
}

export function VacuumCard({ client, eid, planRooms, onClose, spotOn, cal, onCal, onSpot }) {
  const [t, setT] = useState(Date.now());
  const [pick, setPick] = useState([]);
  const [ask, setAsk] = useState(null); // reset buttons need a second tap
  useEffect(() => { const i = setInterval(() => setT(Date.now()), 3000); return () => clearInterval(i); }, []);
  const so = client.states[eid];
  const a = (so && so.attributes) || {};
  const dev = client.entitiesOfDevice ? client.entitiesOfDevice(eid) : [];
  const first = (client.name(eid) || '').trim().split(/\s+/)[0] || '';
  const label = (e) => { const n = client.name(e); return first && n.startsWith(first + ' ') ? n.slice(first.length).trim() : n; };
  const call = (domain, service, data = {}, target = { entity_id: eid }) => client.callService(domain, service, data, target).catch(() => {});
  const vac = (service, data) => call('vacuum', service, data);
  const state = so ? so.state : 'unavailable';
  const busy = state === 'cleaning' || state === 'returning';
  const dreame = a.device_class === 'dreame_vacuum' || /^dreame/.test(String(a.device_class || ''));

  // live map: the device's camera that is not a saved map (Dreame: camera.<name>_map), else any camera of the device
  const cams = dev.filter((e) => domainOf(e) === 'camera');
  const map = cams.find((e) => /_map$/.test(e)) || cams[0];

  // room of the robot right now (Dreame: current_segment)
  const rooms = vacuumRooms(so, planRooms);
  const curRoom = a.current_segment != null ? rooms.find((r) => r.id === a.current_segment) : null;
  const cleanRooms = () => {
    const ids = pick.flatMap((id) => (Array.isArray(id) ? id : [id]));
    if (!ids.length) return;
    if (dreame) call('dreame_vacuum', 'vacuum_clean_segment', { segments: ids });
    else vac('send_command', { command: 'app_segment_clean', params: ids });
    setPick([]);
  };

  const fanList = a.fan_speed_list || [];
  const selects = dev.filter((e) => domainOf(e) === 'select' && ok(client.states[e]) && !/_room_\d+_|map_rotation|_name$/.test(e));
  const switches = dev.filter((e) => domainOf(e) === 'switch' && ok(client.states[e]));
  const numbers = dev.filter((e) => domainOf(e) === 'number' && ok(client.states[e]) && !/_room_\d+_/.test(e));
  // buttons are "unknown" until first pressed – only "unavailable" means not usable now
  const usable = (e) => client.states[e] && client.states[e].state !== 'unavailable';
  const buttons = dev.filter((e) => domainOf(e) === 'button' && usable(e) && !/_reset_|clear_warning|reload_shortcuts|fast_mapping|self_repair|backup/.test(e));
  const resetOf = (key) => dev.find((e) => domainOf(e) === 'button' && e.endsWith('_' + key) && usable(e));
  const parts = PARTS.filter(([k]) => typeof a[k] === 'number');
  const error = a.error && !/^no error$/i.test(a.error) ? a.error : state === 'error' ? 'Fehler' : null;
  const tapReset = (e) => { if (ask !== e) { setAsk(e); setTimeout(() => setAsk((x) => (x === e ? null : x)), 3000); return; } setAsk(null); call('button', 'press', {}, { entity_id: e }); };
  const moreInfo = (ev) => ev.currentTarget.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: eid } }));

  return (
    <div className="np-modal" {...backdrop(onClose)}>
      <div className="np-modal-box fx-vac" onClick={(e) => e.stopPropagation()}>
        <header><h2>🧹 {String(client.name(eid)).trim().replace(/^(\S+)\s+\1$/, '$1')}</h2><button className="np-x" aria-label="Schließen" onClick={onClose}>✕</button></header>
        <div className="fx-vac-status">
          <span className={'fx-vac-state ' + state}>{STATE_DE[state] || formatState(client, eid)}</span>
          {(a.battery_level ?? a.battery) != null && <span>🔋 {a.battery_level ?? a.battery} %{a.charging ? ' ⚡' : ''}</span>}
          {curRoom && <span>📍 {curRoom.name}</span>}
          {busy && typeof a.cleaning_progress === 'number' && a.cleaning_progress > 0 && <span>{a.cleaning_progress} %</span>}
          {busy && a.cleaned_area != null && <span>{a.cleaned_area} m² · {a.cleaning_time ?? 0} min</span>}
          {error && <span className="fx-vac-err">⚠ {error}</span>}
        </div>
        <div className="fx-vac-main">
          <button className="np-primary" onClick={() => vac('start')} disabled={state === 'cleaning'}>▶ {state === 'paused' ? 'Weiter' : 'Saugen'}</button>
          <button onClick={() => vac('pause')} disabled={state !== 'cleaning'}>⏸ Pause</button>
          <button onClick={() => vac('stop')} disabled={!busy && state !== 'paused'}>⏹ Stopp</button>
          <button onClick={() => vac('return_to_base')} disabled={state === 'docked'}>⌂ Zur Station</button>
          <button onClick={() => vac('locate')} title="Roboter macht ein Geräusch">📢 Finden</button>
        </div>
        {map && <figure className="fx-vac-map"><CamImage client={client} eid={map} t={t} /><figcaption>{label(map)}</figcaption></figure>}
        {rooms.length > 0 && (
          <section>
            <h4>Räume saugen</h4>
            <div className="fx-vac-rooms">
              {rooms.map((r) => { const k = JSON.stringify(r.id), on = pick.some((p) => JSON.stringify(p) === k); return <button key={k} className={'fx-chip' + (on ? ' sel' : '')} onClick={() => setPick(on ? pick.filter((p) => JSON.stringify(p) !== k) : [...pick, r.id])}>{r.name}</button>; })}
            </div>
            <button className="np-wide" disabled={!pick.length} onClick={cleanRooms}>🧹 {pick.length ? (pick.length === 1 ? '1 Raum' : pick.length + ' Räume') + ' saugen' : 'Räume antippen, dann saugen'}</button>
          </section>
        )}
        {spotOn && onSpot && (onCal || cal) && <SpotSection cal={cal} onCal={onCal} onSpot={onSpot} />}
        {fanList.length > 0 && (
          <section>
            <h4>Saugstärke</h4>
            <div className="fx-seg">{fanList.map((f) => <button key={f} className={a.fan_speed === f ? 'sel' : ''} onClick={() => vac('set_fan_speed', { fan_speed: f })}>{FAN_DE[String(f).toLowerCase()] || pretty(f)}</button>)}</div>
          </section>
        )}
        {(selects.length > 0 || switches.length > 0 || numbers.length > 0) && (
          <details className="fx-vac-more">
            <summary>Einstellungen ({selects.length + switches.length + numbers.length})</summary>
            <div className="fx-vac-grid">
              {selects.map((e) => { const s = client.states[e]; return <label key={e}>{label(e)}<select value={s.state} onChange={(ev) => call('select', 'select_option', { option: ev.target.value }, { entity_id: e })}>{(s.attributes.options || []).map((o) => <option key={o} value={o}>{pretty(o)}</option>)}</select></label>; })}
              {numbers.map((e) => { const s = client.states[e], at = s.attributes; return <label key={e}>{label(e)} <b>{s.state}{at.unit_of_measurement ? ' ' + at.unit_of_measurement : ''}</b><input type="range" min={at.min ?? 0} max={at.max ?? 100} step={at.step ?? 1} defaultValue={s.state} onPointerUp={(ev) => call('number', 'set_value', { value: +ev.currentTarget.value }, { entity_id: e })} onKeyUp={(ev) => call('number', 'set_value', { value: +ev.currentTarget.value }, { entity_id: e })} /></label>; })}
              {switches.map((e) => <label key={e} className="np-check"><input type="checkbox" checked={client.states[e].state === 'on'} onChange={() => client.toggle(e).catch(() => {})} /> {label(e)}</label>)}
            </div>
          </details>
        )}
        {buttons.length > 0 && (
          <section>
            <h4>Station &amp; Aktionen</h4>
            <div className="fx-vac-rooms">{buttons.map((e) => <button key={e} className="fx-chip" onClick={() => call('button', 'press', {}, { entity_id: e })}>{label(e)}</button>)}</div>
          </section>
        )}
        {parts.length > 0 && (
          <details className="fx-vac-more">
            <summary>Wartung {parts.some(([k]) => a[k] <= 10) ? '⚠' : ''}</summary>
            <div className="fx-vac-parts">
              {parts.map(([k, name, reset]) => { const v = a[k], r = resetOf(reset); return (
                <div key={k} className={v <= 10 ? 'low' : ''}>
                  <span>{name}</span><i><b style={{ width: Math.max(0, Math.min(100, v)) + '%' }} /></i><em>{v} %</em>
                  {r ? <button className={'fx-chip' + (ask === r ? ' ask' : '')} title="Nach dem Wechseln zurücksetzen" onClick={() => tapReset(r)}>{ask === r ? 'Sicher?' : 'Zurücksetzen'}</button> : <span />}
                </div>); })}
            </div>
          </details>
        )}
        {(a.cleaning_count != null || a.total_cleaned_area != null) && (
          <p className="np-hint">Bisher {a.cleaning_count ?? '–'} Reinigungen · {a.total_cleaned_area ?? '–'} m² · {a.total_cleaning_time != null ? Math.round(a.total_cleaning_time / 60) + ' h' : '–'}</p>
        )}
        <button className="np-wide" onClick={moreInfo}>Alle Details in Home Assistant</button>
      </div>
    </div>
  );
}

// Haushalt Pro – clean right here: tap a spot in 3D, the robot cleans a zone there. The plan and the robot's map
// are tied together once by two points whose robot coordinates you know (the dock, a room corner – from the robot's
// app, Valetudo or a map card).
function SpotSection({ cal, onCal, onSpot }) {
  const c = cal || { pairs: [{}, {}] };
  const pairs = [0, 1].map((i) => (c.pairs || [])[i] || {});
  const ready = pairs.every((p) => p.p && p.r && p.r.length === 2 && p.r.every((v) => isFinite(v)));
  const setR = (i, k, v) => { const ps = pairs.map((p) => ({ ...p })); const r = [...(ps[i].r || ['', ''])]; r[k] = v === '' ? '' : +v; ps[i].r = r; onCal({ ...c, pairs: ps }); };
  return (
    <section>
      <h4>📍 Hier saugen</h4>
      {ready ? <button className="np-wide" onClick={() => onSpot('clean')}>Stelle im 3D antippen – dort wird gesaugt</button>
        : onCal && <p className="np-hint">Einmal einmessen: zwei Stellen, deren Koordinaten auf der Roboterkarte du kennst (z. B. Station und eine Zimmerecke – aus der App, Valetudo oder einer Kartenkarte). Dann eine Stelle im 3D antippen, und der Roboter saugt dort 1,5 × 1,5 m.</p>}
      {onCal && <details className="fx-vac-more" open={!ready}>
        <summary>Einmessen {ready ? '✓' : ''}</summary>
        <div className="fx-vac-grid">
          {pairs.map((p, i) => (
            <div key={i} className="fx-vac-cal">
              <b>Punkt {i + 1}</b>
              <label>Roboter X<input type="number" value={p.r ? p.r[0] : ''} onChange={(e) => setR(i, 0, e.target.value)} /></label>
              <label>Roboter Y<input type="number" value={p.r ? p.r[1] : ''} onChange={(e) => setR(i, 1, e.target.value)} /></label>
              <button className="fx-chip" onClick={() => onSpot(i ? 'cal1' : 'cal0')}>{p.p ? '✓ ' + p.p.map((v) => v.toFixed(2)).join(' / ') + ' m' : 'Im 3D antippen'}</button>
            </div>
          ))}
          <label className="np-check"><input type="checkbox" checked={!!c.mirror} onChange={(e) => onCal({ ...c, mirror: e.target.checked })} /> Roboterkarte ist gespiegelt</label>
        </div>
      </details>}
    </section>
  );
}
