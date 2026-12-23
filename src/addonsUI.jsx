import React, { useEffect, useMemo, useRef, useState } from 'react';
import { presenceTrackers, trackerArea, SEASONS, activeSeason } from './presence.js';
import { MODULES, daysUntil, remaining } from './addons3d.js';
import { domainOf, formatState, isOn, roomEntities } from './logic.js';
import { EntityControl } from './ui.jsx';
import { EntityPick } from './editorParts.jsx';
import { SnapshotClient, energyBalance } from './ha.js';

export const modOn = (settings, k) => (settings.modules || {})[k] !== false;

// ---------------------------------------------------------------- menu
export function ModulesMenu({ settings, onOpen, onClose }) {
  const ref = useRef();
  useEffect(() => { const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); }; setTimeout(() => window.addEventListener('pointerdown', h), 0); return () => window.removeEventListener('pointerdown', h); }, []);
  const items = [
    ['camwall', '🎥 Kamerawand', 'cockpit'], ['energy', '⚡ Energie', 'energy'], ['sound', '🎵 Sound & Kino', 'sound'], ['car', '🚗 Auto', 'car'],
    ['timetravel', '⏪ Zeitreise', 'timetravel'], ['household', '🧺 Haushalt', 'household'], ['heat', '♨️ Wärme', 'heat'], ['modules', '🧩 Module einstellen', null],
  ].filter(([, , m]) => !m || modOn(settings, m));
  return <div className="np-menu" ref={ref}>{items.map(([k, l]) => <button key={k} onClick={() => { onOpen(k); onClose(); }}>{l}</button>)}</div>;
}

// ---------------------------------------------------------------- camera cockpit
export function CameraWall({ client, getCameras, onLook, onClose }) {
  const [t, setT] = useState(Date.now());
  const [cameras, setCameras] = useState(() => getCameras());
  useEffect(() => { const first = setTimeout(() => setCameras(getCameras()), 400); const i = setInterval(() => { setT(Date.now()); setCameras(getCameras()); }, 3000); return () => { clearTimeout(first); clearInterval(i); }; }, []);
  const all = [...new Set([...cameras.map((c) => c.entity), ...Object.keys(client.states).filter((e) => e.startsWith('camera.'))])];
  return (
    <div className="np-modal" onClick={onClose}>
      <div className="np-modal-box np-camwall" onClick={(e) => e.stopPropagation()}>
        <header><h2>🎥 Kamerawand</h2><button className="np-x" onClick={onClose}>✕</button></header>
        <div className="np-camgrid">
          {all.map((eid) => {
            const s = client.states[eid]; const pic = s && s.attributes.entity_picture;
            const dev = cameras.find((c) => c.entity === eid);
            const motion = dev && dev.motion && client.states[dev.motion] && client.states[dev.motion].state === 'on';
            return (
              <figure key={eid} className={motion ? 'motion' : ''}>
                {pic ? <img src={client.imageUrl(pic) + (pic.includes('?') ? '&' : '?') + '_t=' + t} alt="" /> : <div className="np-cam-demo"><div className="scan" /><span>{client.name(eid)}</span></div>}
                <figcaption>{motion && '🔴 '}{client.name(eid)}{dev && <button onClick={() => { onLook(dev); onClose(); }}>👁 Durchschauen</button>}</figcaption>
              </figure>
            );
          })}
          {!all.length && <p className="np-empty">Keine Kameras gefunden.</p>}
        </div>
      </div>
    </div>
  );
}

export function LookOverlay({ client, cam, onExit, auto }) {
  const [t, setT] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setT(Date.now()), 2000); return () => clearInterval(i); }, []);
  const s = client.states[cam.entity]; const pic = s && s.attributes.entity_picture;
  return (
    <div className="np-look">
      <div className="np-look-bar"><b>👁 {cam.name}</b>{auto && <span className="np-live">LIVE-REGIE · {auto}</span>}<button onClick={onExit}>Zurück zum Haus</button></div>
      <div className="np-pip">{pic ? <img src={client.imageUrl(pic) + (pic.includes('?') ? '&' : '?') + '_t=' + t} alt="" /> : <div className="np-cam-demo"><div className="scan" /><span>Live-Bild</span></div>}</div>
    </div>
  );
}

// live director: doorbell / motion / finished appliances fly the tablet there
export function useDirector({ client, settings, plans, sceneRef, onLook, onFocus, toast }) {
  const prev = useRef({});
  useEffect(() => {
    if (!client || client.snapshot || !modOn(settings, 'cockpit')) return;
    const d = (settings.addon && settings.addon.director) || {};
    if (d.enabled === false) return;
    const check = () => {
      const sc = sceneRef.current; if (!sc) return;
      const cams = sc.cameraDevices();
      const rules = [...(d.rules || [])];
      if (d.motion !== false) for (const c of cams) if (c.motion) rules.push({ trigger: c.motion, camera: c.id, planId: c.planId, label: 'Bewegung' });
      for (const r of rules) {
        const s = client.states[r.trigger]; if (!s) continue;
        const key = r.trigger;
        const fired = r.trigger.startsWith('event.') ? prev.current[key] != null && prev.current[key] !== s.state : prev.current[key] === 'off' && s.state === 'on';
        prev.current[key] = s.state;
        if (!fired) continue;
        const cam = cams.find((c) => c.id === r.camera || c.entity === r.camera) || cams[0];
        if (cam) { onLook(cam, r.label || client.name(r.trigger)); toast((r.label || 'Ereignis') + ': ' + client.name(r.trigger)); }
      }
      if (d.appliances !== false) for (const p of plans) for (const f of p.furniture) {
        if (!['washer', 'dryer', 'dishwasher'].includes(f.kind) || !f.entity || domainOf(f.entity) !== 'sensor') continue;
        const v = parseFloat((client.states[f.entity] || {}).state);
        const was = prev.current['run:' + f.id]; const run = v > (f.threshold ?? 5);
        prev.current['run:' + f.id] = run;
        if (was === true && !run) { onFocus(p.id, f.entity); toast('✅ ' + ({ washer: 'Waschmaschine', dryer: 'Trockner', dishwasher: 'Spülmaschine' }[f.kind]) + ' ist fertig'); }
      }
    };
    check();
    return client.on(check);
  }, [client, settings, plans]);
}

// ---------------------------------------------------------------- energy
export function EnergyPanel({ client, sceneRef, onClose }) {
  const sc = sceneRef.current; const e = (sc && sc.addons.energy) || {};
  const [hist, setHist] = useState({});
  useEffect(() => { const ids = [e.pv, e.home, e.grid, e.battery].filter(Boolean); if (ids.length && client.history) client.history(ids, 24).then(setHist).catch(() => {}); }, [e.pv, e.home]);
  const v = (id) => (id && client.states[id] ? parseFloat(client.states[id].state) || 0 : null);
  const pv = v(e.pv), grid = v(e.grid), bat = v(e.battery), home = v(e.home) ?? Math.max(0, (pv || 0) + (grid || 0) - (bat || 0));
  const self = home > 0 ? Math.max(0, Math.min(100, Math.round((1 - Math.max(0, grid || 0) / home) * 100))) : 100;
  const W = (x) => (x == null ? '–' : Math.round(Math.abs(x)).toLocaleString('de-DE') + ' W');
  return (
    <aside className="np-panel">
      <header><div><h2>⚡ Energie</h2><div className="np-sub"><span>Autarkie jetzt: <b>{self} %</b></span></div></div><button className="np-x" onClick={onClose}>✕</button></header>
      <div className="np-flow">
        <div className="sun">☀<b>{W(pv)}</b><small>PV</small></div>
        <div className="home">🏠<b>{W(home)}</b><small>Haus</small></div>
        <div className="bat">🔋<b>{W(bat)}</b><small>{bat > 15 ? 'lädt' : bat < -15 ? 'entlädt' : 'Speicher'}{e.batterySoc ? ' · ' + formatState(client, e.batterySoc) : ''}</small></div>
        <div className="grid">⚡<b>{W(grid)}</b><small>{grid > 15 ? 'Bezug' : grid < -15 ? 'Einspeisung' : 'Netz'}</small></div>
      </div>
      {[[e.pv, 'PV heute', '#ffd60a'], [e.home, 'Verbrauch heute', '#00e5ff'], [e.grid, 'Netz heute', '#ff3fd8']].map(([id, l, c]) => id && hist[id] && hist[id].length > 1 && <MiniChart key={id} title={l} points={hist[id]} color={c} unit=" W" />)}
      <TodayBalance sc={sc} />
      {!e.pv && !e.grid && <p className="np-hint">Keine Leistungs-Sensoren erkannt. Lege sie unter 🧩 Module → Energie Pro fest.</p>}
    </aside>
  );
}

function TodayBalance({ sc }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 3000); return () => clearInterval(t); }, []);
  const ad = sc && sc.addons; if (!ad) return null;
  if (!ad.prefs) return <p className="np-hint">Die Tagesbilanz kommt aus den Energie-Einstellungen von Home Assistant (Einstellungen → Dashboards → Energie). Sobald dort Zähler eingetragen sind, erscheint sie hier.</p>;
  const b = energyBalance(ad.prefs, ad.energyToday || {});
  const k = (x, u = ' kWh') => (x == null ? '–' : (Math.round(x * 10) / 10).toLocaleString('de-DE') + u);
  const max = Math.max(1, ...b.devices.map((d) => d.value));
  return (
    <div className="np-balance">
      <h3>Heute</h3>
      <div className="np-bgrid">
        <div><small>☀ Solar</small><b>{k(b.solar)}</b></div>
        <div><small>⬇ Netzbezug</small><b>{k(b.gridIn)}</b></div>
        <div><small>⬆ Einspeisung</small><b>{k(b.gridOut)}</b></div>
        <div><small>🏠 Verbraucht</small><b>{k(b.used)}</b></div>
        {(b.batIn > 0 || b.batOut > 0) && <div><small>🔋 geladen / entladen</small><b>{k(b.batIn, '')} / {k(b.batOut)}</b></div>}
        <div><small>Autarkie</small><b>{b.self == null ? '–' : b.self + ' %'}</b></div>
        {b.ownUse != null && <div><small>Eigenverbrauch</small><b>{b.ownUse} %</b></div>}
        {b.gas != null && <div className="gas"><small>🔥 Gas</small><b>{k(b.gas, ' m³')}</b></div>}
        {b.water != null && <div className="water"><small>💧 Wasser</small><b>{k(b.water, ' L')}</b></div>}
      </div>
      {b.devices.length > 0 && <><h3>Größte Verbraucher heute</h3>{b.devices.slice(0, 8).map((d) => <div key={d.stat} className="np-devbar"><span>{d.name || d.stat}</span><i style={{ width: (d.value / max) * 100 + '%' }} /><b>{k(d.value)}</b></div>)}</>}
    </div>
  );
}

export function MiniChart({ title, points, color, unit = '' }) {
  const t0 = points[0][0], t1 = points[points.length - 1][0];
  let lo = Math.min(...points.map((p) => p[1])), hi = Math.max(...points.map((p) => p[1])); if (hi - lo < 1e-6) hi = lo + 1;
  const d = points.map(([t, v], i) => (i ? 'L' : 'M') + (((t - t0) / (t1 - t0 || 1)) * 300).toFixed(1) + ',' + (80 - ((v - lo) / (hi - lo)) * 76).toFixed(1)).join(' ');
  return (
    <div className="np-chart"><div><b>{title}</b><small>max {Math.round(hi).toLocaleString('de-DE')}{unit}</small></div>
      <svg viewBox="0 0 300 82" preserveAspectRatio="none"><path d={d + ' L300,82 L0,82 Z'} fill={color + '22'} /><path d={d} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg>
    </div>
  );
}

// ---------------------------------------------------------------- sound & cinema
export function SoundPanel({ client, settings, onClose }) {
  const players = Object.keys(client.states).filter((e) => e.startsWith('media_player.')).sort((a, b) => (client.states[b].state === 'playing') - (client.states[a].state === 'playing'));
  const stations = ((settings.addon && settings.addon.sound) || {}).stations || [];
  const [target, setTarget] = useState(players[0] || '');
  const play = (st) => client.callService('media_player', 'play_media', { media_content_id: st.content_id, media_content_type: st.content_type || 'music' }, { entity_id: st.player || target }).catch(() => {});
  return (
    <aside className="np-panel">
      <header><div><h2>🎵 Sound & Kino</h2></div><button className="np-x" onClick={onClose}>✕</button></header>
      {players.map((eid) => {
        const s = client.states[eid], a = s.attributes;
        return (
          <div key={eid} className={'np-np' + (s.state === 'playing' ? ' on' : '')}>
            {a.entity_picture ? <img src={client.imageUrl(a.entity_picture)} alt="" /> : <i>🎵</i>}
            <div><b>{a.media_title || client.name(eid)}</b><small>{[a.media_artist, a.app_name].filter(Boolean).join(' · ') || formatState(client, eid)}</small><EntityControl client={client} eid={eid} compact /></div>
          </div>
        );
      })}
      {stations.length > 0 && (
        <>
          <h3>Sender & Playlists</h3>
          <label className="np-field">Abspielen auf<select value={target} onChange={(e) => setTarget(e.target.value)}>{players.map((p) => <option key={p} value={p}>{client.name(p)}</option>)}</select></label>
          <div className="np-chips">{stations.map((st, i) => <button key={i} onClick={() => play(st)}>📻 {st.name}</button>)}</div>
        </>
      )}
    </aside>
  );
}

// ---------------------------------------------------------------- car
export function CarPanel({ client, settings, plans, onClose }) {
  const carF = plans.flatMap((p) => p.furniture).find((f) => f.kind === 'car') || {};
  const car = { ...((settings.addon && settings.addon.car) || {}), ...(carF.car || {}) };
  const tracker = car.tracker || carF.entity;
  const ids = [tracker, car.soc, car.range, car.charging, car.lock, car.climate, ...(car.extra || [])].filter((e) => e && client.states[e]);
  const soc = car.soc && parseFloat((client.states[car.soc] || {}).state);
  return (
    <aside className="np-panel">
      <header><div><h2>🚗 {tracker ? client.name(tracker) : 'Auto'}</h2><div className="np-sub">{tracker && <span>{formatState(client, tracker)}</span>}</div></div><button className="np-x" onClick={onClose}>✕</button></header>
      {!isNaN(soc) && <div className="np-soc"><i style={{ width: soc + '%' }} /><b>{Math.round(soc)} %</b></div>}
      <div className="np-list">{ids.map((e) => <EntityControl key={e} client={client} eid={e} />)}</div>
      {!ids.length && <p className="np-hint">Lege unter 🧩 Module → Auto Pro die Entitäten deines Autos fest.</p>}
    </aside>
  );
}

// ---------------------------------------------------------------- household
export function HouseholdPanel({ client, plans, onClose }) {
  const items = plans.flatMap((p) => p.furniture);
  const bins = items.filter((f) => f.kind === 'bin' && f.entity).map((f) => ({ f, d: daysUntil((client.states[f.entity] || {}).state) })).sort((a, b) => (a.d ?? 99) - (b.d ?? 99));
  const plants = items.filter((f) => f.kind === 'plant' && f.entity);
  const timers = items.filter((f) => f.timeEntity && client.states[f.timeEntity]);
  const mail = items.filter((f) => f.kind === 'mailbox' && f.entity);
  return (
    <aside className="np-panel">
      <header><div><h2>🧺 Haushalt</h2></div><button className="np-x" onClick={onClose}>✕</button></header>
      <h3>Müll</h3>
      <div className="np-list">{bins.map(({ f, d }) => <div key={f.id} className="np-row"><span className="np-ico" style={{ color: f.color }}>🗑</span><span className="np-name">{f.label || client.name(f.entity)}</span><span className="np-val">{d == null ? formatState(client, f.entity) : d <= 0 ? 'heute' : d === 1 ? 'morgen' : 'in ' + d + ' Tagen'}</span></div>)}{!bins.length && <p className="np-empty">Mülltonnen im Editor mit einem Abhol-Sensor verknüpfen.</p>}</div>
      <h3>Post</h3>
      <div className="np-list">{mail.map((f) => <div key={f.id} className={'np-row' + (isOn(client.states[f.entity]) ? ' on' : '')}><span className="np-ico">📬</span><span className="np-name">{client.name(f.entity)}</span><span className="np-val">{isOn(client.states[f.entity]) ? 'Post ist da' : 'leer'}</span></div>)}{!mail.length && <p className="np-empty">Briefkasten im Editor setzen und mit einem Sensor verknüpfen.</p>}</div>
      <h3>Pflanzen</h3>
      <div className="np-list">{plants.map((f) => { const v = parseFloat((client.states[f.entity] || {}).state); const thirsty = v < (f.threshold ?? 20); return <div key={f.id} className={'np-row' + (thirsty ? ' warn' : '')}><span className="np-ico">{thirsty ? '🥀' : '🪴'}</span><span className="np-name">{f.label || client.name(f.entity)}</span><span className="np-val">{formatState(client, f.entity)}{thirsty ? ' · gießen!' : ''}</span></div>; })}{!plants.length && <p className="np-empty">Pflanzen im Editor mit einem Feuchte-Sensor verknüpfen.</p>}</div>
      <h3>Restlaufzeiten</h3>
      <div className="np-list">{timers.map((f) => { const r = remaining(client.states[f.timeEntity]); return <div key={f.id} className="np-row"><span className="np-ico">⏱</span><span className="np-name">{f.label || client.name(f.entity) || f.kind}</span><span className="np-val">{r != null && r > 0 ? Math.round(r) + ' min' : 'fertig'}</span></div>; })}{!timers.length && <p className="np-empty">Bei Waschmaschine &amp; Co. im Editor einen Restzeit-Sensor eintragen.</p>}</div>
    </aside>
  );
}

// ---------------------------------------------------------------- heat
export function HeatPanel({ client, settings, plans, onClose }) {
  const hp = plans.flatMap((p) => p.furniture).find((f) => f.kind === 'heatpump');
  const h = { ...((settings.addon && settings.addon.heat) || {}), ...((hp && hp.heat) || {}) };
  const ids = [hp && hp.entity, h.cop, h.flow, h.ret, h.dhw, h.outdoor, h.power].filter((e) => e && client.states[e]);
  const climates = Object.keys(client.states).filter((e) => e.startsWith('climate.') && e !== (hp && hp.entity));
  return (
    <aside className="np-panel">
      <header><div><h2>♨️ Wärme</h2>{h.outdoor && client.states[h.outdoor] && <div className="np-sub"><span>Außen {formatState(client, h.outdoor)}</span></div>}</div><button className="np-x" onClick={onClose}>✕</button></header>
      {h.flow && h.ret && client.states[h.flow] && client.states[h.ret] && (
        <svg className="np-heatflow" viewBox="0 0 300 90">
          <rect x="10" y="20" width="70" height="50" rx="8" /><text x="45" y="50" textAnchor="middle">WP</text>
          <rect x="220" y="20" width="70" height="50" rx="8" /><text x="255" y="50" textAnchor="middle">Haus</text>
          <path d="M80 32 H220" className="hot" /><path d="M220 58 H80" className="cold" />
          <text x="150" y="26" textAnchor="middle">Vorlauf {formatState(client, h.flow)}</text><text x="150" y="76" textAnchor="middle">Rücklauf {formatState(client, h.ret)}</text>
        </svg>
      )}
      <div className="np-list">{ids.map((e) => <EntityControl key={e} client={client} eid={e} />)}</div>
      <h3>Heizkreise</h3>
      <div className="np-list">{climates.map((e) => <EntityControl key={e} client={client} eid={e} />)}</div>
      {!ids.length && <p className="np-hint">Wärmepumpe im Editor setzen (Technik → Wärmepumpe) und unter 🧩 Module → Wärme Pro die Sensoren eintragen. Für Fußbodenheizung im Raum „Fußbodenheizung“ anhaken.</p>}
    </aside>
  );
}

// ---------------------------------------------------------------- time travel
export function TimeTravelBar({ client, plans, onClient, onJump, onClose }) {
  const [range, setRange] = useState(24);
  const [tl, setTl] = useState(null);
  const [t, setT] = useState(Date.now());
  const [playing, setPlaying] = useState(false);
  const [err, setErr] = useState('');
  const snap = useRef(null);
  const start = Date.now() - range * 3600000;
  const ids = useMemo(() => {
    const set = new Set();
    for (const p of plans) {
      for (const r of p.rooms) for (const e of roomEntities(client, r)) if (/^(light|cover|binary_sensor|lock|media_player|climate|switch|vacuum|sensor)\./.test(e)) set.add(e);
      for (const x of [...p.devices, ...p.furniture]) if (x.entity) set.add(x.entity);
      for (const o of p.openings) [o.entity, o.cover, o.lock].forEach((e) => e && set.add(e));
    }
    return [...set].filter((e) => client.states[e]).slice(0, 400);
  }, [plans]);
  useEffect(() => {
    setTl(null); setErr('');
    client.timelines(ids, start, Date.now()).then((r) => { setTl(r); const sc = new SnapshotClient(client, r); snap.current = sc; setT(start + (Date.now() - start) * 0.75); onClient(sc); }).catch((e) => setErr(e.message));
    return () => onClient(null);
  }, [range]);
  useEffect(() => { if (snap.current) snap.current.setTime(t); }, [t]);
  useEffect(() => {
    if (!playing) return;
    const i = setInterval(() => setT((x) => { const n = x + (range * 3600000) / 240; if (n >= Date.now()) { setPlaying(false); return Date.now(); } return n; }), 100);
    return () => clearInterval(i);
  }, [playing, range]);
  const events = useMemo(() => {
    if (!tl) return [];
    const out = [];
    for (const id in tl) {
      const d = id.split('.')[0]; const s0 = client.states[id];
      const dc = s0 && s0.attributes.device_class;
      if (!(d === 'lock' || (d === 'binary_sensor' && ['door', 'window', 'motion', 'garage_door', 'smoke', 'moisture', 'opening'].includes(dc)))) continue;
      for (const e of tl[id]) if (e.t > start && (e.s === 'on' || e.s === 'unlocked')) out.push({ t: e.t, id, text: client.name(id) + ' · ' + (d === 'lock' ? 'aufgeschlossen' : dc === 'motion' ? 'Bewegung' : dc === 'smoke' ? 'RAUCH' : dc === 'moisture' ? 'Wasser' : 'geöffnet') });
    }
    return out.sort((a, b) => b.t - a.t).slice(0, 60);
  }, [tl]);
  const fmt = (ms) => new Date(ms).toLocaleString('de-DE', { weekday: range > 24 ? 'short' : undefined, hour: '2-digit', minute: '2-digit' });
  const [showEv, setShowEv] = useState(false);
  return (
    <div className="np-tt">
      <div className="np-tt-row">
        <b>⏪ Zeitreise</b>
        <div className="np-chips small">{[24, 168].map((r) => <button key={r} className={range === r ? 'sel' : ''} onClick={() => setRange(r)}>{r === 24 ? '24 h' : '7 Tage'}</button>)}</div>
        <button onClick={() => setPlaying(!playing)} disabled={!tl}>{playing ? '⏸' : '▶'}</button>
        <input type="range" min={start} max={Date.now()} step={60000} value={t} onChange={(e) => { setPlaying(false); setT(+e.target.value); }} disabled={!tl} />
        <span className="np-tt-time">{tl ? fmt(t) : err || 'lädt Verlauf …'}</span>
        <button onClick={() => setShowEv(!showEv)} className={showEv ? 'sel' : ''}>Während du weg warst ({events.length})</button>
        <button onClick={() => { setT(Date.now()); onClose(); }}>Jetzt ✕</button>
      </div>
      {tl && <div className="np-tt-ticks">{events.map((e, i) => <i key={i} style={{ left: ((e.t - start) / (Date.now() - start)) * 100 + '%' }} title={e.text} />)}</div>}
      {showEv && <ul className="np-tt-events">{events.map((e, i) => <li key={i} onClick={() => { setPlaying(false); setT(e.t); onJump && onJump(e.id); }}><small>{fmt(e.t)}</small> {e.text}</li>)}{!events.length && <li>Nichts passiert.</li>}</ul>}
    </div>
  );
}

// ---------------------------------------------------------------- module settings
function PresenceForm({ client, cfg, set }) {
  const list = cfg.trackers || [];
  const found = presenceTrackers(client, cfg);
  const upd = (i, patch) => set({ trackers: list.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (<>
    <label className="np-check"><input type="checkbox" checked={cfg.auto !== false} onChange={(e) => set({ auto: e.target.checked })} /> Raum-Tracker automatisch finden (Bermuda, ESPresense, mqtt_room)</label>
    <h4>Gefunden ({found.length})</h4>
    <ul className="np-found">{found.map((t) => { const w = trackerArea(client, t); return <li key={t.id}><i style={{ background: t.color }} />{t.pet === 'dog' ? '🐕' : t.pet === 'cat' ? '🐈' : '🧍'} <b>{t.name}</b> <small>{w ? w.label : 'nicht zu Hause'} · {t.id}</small></li>; })}</ul>
    <h4>Von Hand</h4>
    {list.map((t, i) => (
      <div key={i} className="np-rule">
        <EntityPick client={client} label="Raum-Sensor oder Tracker" domain={['sensor', 'device_tracker']} value={t.entity} onChange={(v) => upd(i, { entity: v })} />
        <EntityPick client={client} label="Person (optional, für zu Hause / weg)" domain="person" value={t.person || ''} onChange={(v) => upd(i, { person: v || undefined })} />
        <div className="np-grid3"><label>Name<input value={t.name || ''} onChange={(e) => upd(i, { name: e.target.value })} /></label><label>Farbe<input type="color" value={t.color || '#ff3fd8'} onChange={(e) => upd(i, { color: e.target.value })} /></label>
          <label>Figur<select value={t.pet || ''} onChange={(e) => upd(i, { pet: e.target.value || undefined })}><option value="">Mensch</option><option value="dog">Hund</option><option value="cat">Katze</option></select></label></div>
        <button className="danger" onClick={() => set({ trackers: list.filter((_, j) => j !== i) })}>Entfernen</button>
      </div>
    ))}
    <button onClick={() => set({ trackers: [...list, { entity: '' }] })}>＋ Tracker</button>
  </>);
}

export function ModulesPanel({ settings, setSettings, client, onClose }) {
  const mods = settings.modules || {};
  const cfg = settings.addon || {};
  const setMod = (k, v) => setSettings({ ...settings, modules: { ...mods, [k]: v } });
  const setCfg = (k, patch) => setSettings({ ...settings, addon: { ...cfg, [k]: { ...(cfg[k] || {}), ...patch } } });
  const [open, setOpen] = useState(null);
  const P = (mod, key, label, domain) => <EntityPick client={client} label={label} domain={domain} value={(cfg[mod] || {})[key] || ''} onChange={(v) => setCfg(mod, { [key]: v })} />;
  const stations = (cfg.sound && cfg.sound.stations) || [];
  const rules = (cfg.director && cfg.director.rules) || [];
  return (
    <aside className="np-panel np-modules">
      <header><div><h2>🧩 Module</h2><div className="np-sub"><span>Alle Module sind eingebaut und lokal.</span></div></div><button className="np-x" onClick={onClose}>✕</button></header>
      {Object.entries(MODULES).map(([k, m]) => (
        <div key={k} className="np-mod">
          <div className="np-row">
            <span className="np-ico">{m.icon}</span>
            <span className="np-name"><b>{m.name}</b><small>{m.desc}</small></span>
            <button className={'np-tog' + (mods[k] !== false ? ' on' : '')} onClick={() => setMod(k, mods[k] === false)}><i /></button>
          </div>
          {mods[k] !== false && ['cockpit', 'weather', 'energy', 'sound', 'car', 'heat', 'presence', 'fun'].includes(k) && <button className="np-linkbtn" onClick={() => setOpen(open === k ? null : k)}>{open === k ? 'Einstellungen schließen' : 'Einstellungen'}</button>}
          {open === k && (
            <div className="np-form">
              {k === 'weather' && P('weather', 'entity', 'Wetter-Entität (sonst die erste gefundene)', 'weather')}
              {k === 'energy' && <>{P('energy', 'pv', 'PV-Leistung (W)', 'sensor')}{P('energy', 'grid', 'Netz (W, + Bezug / − Einspeisung)', 'sensor')}{P('energy', 'battery', 'Batterie (W, + lädt)', 'sensor')}{P('energy', 'batterySoc', 'Batterie-Ladestand (%)', 'sensor')}{P('energy', 'home', 'Hausverbrauch (W)', 'sensor')}{P('energy', 'wallbox', 'Wallbox (W)', 'sensor')}<p className="np-hint">Leer gelassen sucht 3D Captain passende Sensoren am Namen. Kabel entstehen zwischen Solarfeld, Wechselrichter, Batterie, Wallbox und Zähler, die du im Editor platzierst.</p></>}
              {k === 'car' && <>{P('car', 'tracker', 'Standort (device_tracker)', 'device_tracker')}{P('car', 'soc', 'Ladestand (%)', 'sensor')}{P('car', 'range', 'Reichweite', 'sensor')}{P('car', 'charging', 'Lädt gerade', ['binary_sensor', 'switch'])}{P('car', 'lock', 'Schloss', 'lock')}{P('car', 'climate', 'Klima', ['climate', 'switch'])}</>}
              {k === 'heat' && <>{P('heat', 'cop', 'COP', 'sensor')}{P('heat', 'flow', 'Vorlauf', 'sensor')}{P('heat', 'ret', 'Rücklauf', 'sensor')}{P('heat', 'dhw', 'Warmwasser-Temperatur', 'sensor')}{P('heat', 'outdoor', 'Außentemperatur', 'sensor')}{P('heat', 'power', 'Leistung', 'sensor')}</>}
              {k === 'cockpit' && <>
                <label className="np-check"><input type="checkbox" checked={(cfg.director || {}).enabled !== false} onChange={(e) => setCfg('director', { enabled: e.target.checked })} /> Live-Regie: bei Ereignissen zur Kamera fliegen</label>
                <label className="np-check"><input type="checkbox" checked={(cfg.director || {}).motion !== false} onChange={(e) => setCfg('director', { motion: e.target.checked })} /> … bei Bewegung an einer Kamera</label>
                <label className="np-check"><input type="checkbox" checked={(cfg.director || {}).appliances !== false} onChange={(e) => setCfg('director', { appliances: e.target.checked })} /> … wenn Waschmaschine & Co. fertig sind</label>
                <h4>Eigene Auslöser (z. B. Türklingel)</h4>
                {rules.map((r, i) => (
                  <div key={i} className="np-rule">
                    <EntityPick client={client} label="Auslöser" domain={['binary_sensor', 'event', 'input_boolean']} value={r.trigger} onChange={(v) => setCfg('director', { rules: rules.map((x, j) => (j === i ? { ...x, trigger: v } : x)) })} />
                    <EntityPick client={client} label="Kamera" domain="camera" value={r.camera} onChange={(v) => setCfg('director', { rules: rules.map((x, j) => (j === i ? { ...x, camera: v } : x)) })} />
                    <label>Bezeichnung<input value={r.label || ''} onChange={(e) => setCfg('director', { rules: rules.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} /></label>
                    <button className="danger" onClick={() => setCfg('director', { rules: rules.filter((_, j) => j !== i) })}>Entfernen</button>
                  </div>
                ))}
                <button onClick={() => setCfg('director', { rules: [...rules, { trigger: '', camera: '', label: 'Türklingel' }] })}>＋ Auslöser</button>
              </>}
              {k === 'presence' && <PresenceForm client={client} cfg={cfg.presence || {}} set={(patch) => setCfg('presence', patch)} />}
              {k === 'fun' && <>
                <label>Saison<select value={(cfg.fun || {}).season || 'auto'} onChange={(e) => setCfg('fun', { season: e.target.value })}>{Object.entries(SEASONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                <p className="np-hint">Automatisch: Halloween vom 20. Oktober bis 1. November, Weihnachten vom 1. Dezember bis 6. Januar, Feuerwerk an Silvester ab 18 Uhr bis 3 Uhr nachts. Jetzt aktiv: <b>{SEASONS[activeSeason(cfg.fun || {})] || 'nichts'}</b>.</p>
                <p className="np-hint">Haustiere bekommst du über die Live-Anwesenheit: Ein Tracker mit „Hund“, „Katze“ oder „Halsband“ im Namen wird zum Hund bzw. zur Katze.</p>
              </>}
              {k === 'sound' && <>
                <h4>Sender & Playlists</h4>
                {stations.map((st, i) => (
                  <div key={i} className="np-rule">
                    <label>Name<input value={st.name} onChange={(e) => setCfg('sound', { stations: stations.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} /></label>
                    <label>media_content_id<input value={st.content_id} onChange={(e) => setCfg('sound', { stations: stations.map((x, j) => (j === i ? { ...x, content_id: e.target.value } : x)) })} /></label>
                    <label>Typ<select value={st.content_type || 'music'} onChange={(e) => setCfg('sound', { stations: stations.map((x, j) => (j === i ? { ...x, content_type: e.target.value } : x)) })}>{['music', 'playlist', 'channel', 'url', 'radio'].map((t) => <option key={t}>{t}</option>)}</select></label>
                    <button className="danger" onClick={() => setCfg('sound', { stations: stations.filter((_, j) => j !== i) })}>Entfernen</button>
                  </div>
                ))}
                <button onClick={() => setCfg('sound', { stations: [...stations, { name: 'Neuer Sender', content_id: '', content_type: 'music' }] })}>＋ Sender</button>
              </>}
            </div>
          )}
        </div>
      ))}
    </aside>
  );
}
