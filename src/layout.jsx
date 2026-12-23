// Screen furniture around the 3D view, laid out like the original: top bar with tabs, floor and room
// chips, floor thumbnails on the left, round buttons, "Anzeige" menu and time travel at the bottom.
import React, { useEffect, useRef, useState } from 'react';
import { sortedFloors, polyLabelPoint, bounds } from './model.js';
import { domainOf, formatState, isOn, lightInfo, roomEntities, roomSensor, roomTint, roomLights } from './logic.js';
import { allStyles, STYLES } from './styles.js';
import { ICON, EntityControl } from './ui.jsx';

export const VERSION = '1.9.0';

// the design picker: day/evening/night presets plus every single style
export const STYLE_PRESETS = {
  house: { name: 'Hausplan (Tag / Abend / Nacht)', dayStyle: 'homely', eveningStyle: 'homely_evening', nightStyle: 'neon' },
  auto: { name: 'Auto (Tag/Neon nach Sonne)', dayStyle: 'day', eveningStyle: 'day', nightStyle: 'neon' },
};
// second toolbar row (⚙ ansicht): quality, design, clock, symbols, size, dock, start view, hold view, lock, fps
export function ViewBar({ settings, setSettings, onMore, onSaveStart, onResetStart }) {
  const styles = allStyles(settings);
  const set = (k, v) => setSettings({ ...settings, [k]: v });
  const cur = settings.autoStyle ? (settings.stylePreset || 'auto') : settings.style;
  const pick = (v) => {
    if (v === '__more') return onMore();
    if (STYLE_PRESETS[v]) { const { name, ...p } = STYLE_PRESETS[v]; setSettings({ ...settings, ...p, autoStyle: true, stylePreset: v }); }
    else setSettings({ ...settings, style: v, autoStyle: false });
  };
  const seg = (k, opts, def, title) => (
    <div className="fx-seg" title={title}>{opts.map(([v, n, t]) => <button key={String(v)} title={t || title} className={(settings[k] ?? def) === v ? 'sel' : ''} onClick={() => set(k, v)}>{n}</button>)}</div>
  );
  return (
    <div className="fx-viewbar">
      {seg('quality', [['auto', 'Auto'], ['low', 'Tablet'], ['high', 'Hoch']], 'auto', 'Qualität')}
      <label className="fx-stylepick" title="Design">🎨<select value={cur} onChange={(e) => pick(e.target.value)}>
        {Object.entries(STYLE_PRESETS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
        <optgroup label="Designs">{Object.entries(styles).filter(([k]) => !(settings.customStyles || {})[k]).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</optgroup>
        {Object.keys(settings.customStyles || {}).length > 0 && <optgroup label="Eigene">{Object.entries(settings.customStyles).map(([k, v]) => <option key={k} value={k}>{v.name || 'Eigener'}</option>)}</optgroup>}
        <option value="__more">✨ Eigenen Stil gestalten …</option>
      </select></label>
      <label className="fx-stylepick" title="Beim Hineinzoomen">🔍<select value={settings.zoomStyle || ''} onChange={(e) => set('zoomStyle', e.target.value)}>
        <option value="">Beim Hineinzoomen: bleibt</option>{Object.entries(styles).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
      </select></label>
      <input type="color" className="fx-accent" title="Akzentfarbe" value={settings.accent || '#37e0ff'} onChange={(e) => set('accent', e.target.value)} />
      {seg('clock', [[false, 'Aus'], ['tl', '↖', '↖ Uhr'], ['tr', '↗', '↗ Uhr'], ['bl', '↙', '↙ Uhr'], ['br', '↘', '↘ Uhr']], false, 'Uhr')}
      {seg('labels', [['none', 'Keine'], ['room', 'Im Raum'], ['important', 'Wichtige'], ['all', 'Alle']], 'important', 'Symbole')}
      {seg('labelSize', [['s', 'Klein'], ['m', 'Normal'], ['l', 'Groß']], 'm', 'Größe der Beschriftung')}
      {seg('dock', [['left', '◧', 'Bedienleiste links'], ['right', '◨', 'Bedienleiste rechts']], 'right', 'Bedienleiste')}
      <div className="fx-seg">
        <button title="Startansicht: aktuelle 3D-Ansicht als Start merken" className={settings.startCam ? 'sel' : ''} onClick={onSaveStart}>📌</button>
        <button title="Startansicht: Standard" onClick={onResetStart}>📌✕</button>
        <button title="Ansicht halten: Beim Wechsel zwischen Haus und Etagen bleibt die Kamera, wo sie ist – nur die Höhe wandert mit." className={settings.keepView ? 'sel' : ''} onClick={() => set('keepView', !settings.keepView)}>⌖</button>
        <button title="3D-Sperre: Der Blickwinkel bleibt fest – Ziehen verschiebt, Zoomen geht weiter." className={settings.lockView ? 'sel' : ''} onClick={() => set('lockView', !settings.lockView)}>🔒</button>
        <button title="Leistungsanzeige (Bilder pro Sekunde)" className={settings.fps ? 'sel' : ''} onClick={() => set('fps', !settings.fps)}>FPS</button>
      </div>
    </div>
  );
}

import Connect from './Connect.jsx';
export function TopBar({ appearance, captain, toggleCaptain, connectClient, plans, activePlan, onPlan, tab, setTab, showTabs = true, onSettings, onAssist, assist, onViewBar, viewBarOpen }) {
  const [open, setOpen] = useState(false);
  const plan = plans.find((p) => p.id === activePlan) || plans[0];
  return (
    <><header className="fx-top" onScroll={() => setOpen(false)}>
      <b className="fx-brand">3D Captain</b>
      <div className="fx-planpick">
        <button onClick={() => setOpen(!open)}>🏠 {plan.name} <small>▾</small></button>

      </div>
      {showTabs && (
        <nav className="fx-tabs">
          <button className={tab === '3d' ? 'sel' : ''} onClick={() => setTab('3d')}>3D</button>
          <button className={tab === 'editor' ? 'sel' : ''} onClick={() => setTab('editor')}>Editor</button>
          <button className={tab === 'ext' ? 'sel' : ''} onClick={() => setTab('ext')}>✦ Erweiterungen</button>
        </nav>
      )}
      <span className="fx-spacer" />
      {onViewBar && <button className={'fx-round' + (viewBarOpen ? ' sel' : '')} title="Ansicht: Qualität, Look, Symbole, FPS" onClick={onViewBar}>🎛</button>}
      {onAssist && <button className={'fx-round' + (assist ? ' sel' : '')} title="Sprechen / Assist" onClick={onAssist}>🎙</button>}
      {toggleCaptain && <button className="captain-toggle" aria-pressed={captain} title="Captain-Ansicht: Temperatur, Heizung und Rollläden" onClick={toggleCaptain}>Captain</button>}
      {appearance && <select className="cc-theme" aria-label="Farbmodus" value={appearance.theme} onChange={e => appearance.change(e.target.value)}>
        <option value="auto">Auto</option><option value="light">Hell</option><option value="dark">Graphit</option>
      </select>}
      {connectClient && <Connect {...connectClient} />}
      <small className="fx-ver">v{VERSION}</small>
      <button className="fx-round" title="Einstellungen" onClick={onSettings}>⚙</button>
    </header>
        {open && <div className="fx-pop cc-plan-menu" onMouseLeave={() => setOpen(false)}>{plans.map((p) => <button key={p.id} className={p.id === plan.id ? 'sel' : ''} onClick={() => { onPlan(p.id); setOpen(false); }}>{p.name}<small>{p.floors.length} Etagen · {p.rooms.length} Räume</small></button>)}</div>}
    </>
  );
}

export function FloorBar({ plan, view, onAll, onFloor, onRoom, onSite, showSite, onMenu }) {
  const floors = sortedFloors(plan).reverse();
  const cur = plan.floors.find((f) => f.id === view.floorId);
  const rooms = plan.rooms.filter((r) => (cur ? r.floorId === cur.id : true) && !r.outdoor);
  return (
    <div className="fx-floorbar">
      <div className="fx-chips">
        <button className={view.mode === 'house' && !view.site ? 'sel' : ''} onClick={onAll}>Alle Etagen</button>
        {floors.map((f) => <button key={f.id} className={view.floorId === f.id && view.mode !== 'house' ? 'sel' : ''} onClick={() => onFloor(f)}>{f.name}</button>)}
        {showSite && <button className={view.site ? 'sel' : ''} onClick={onSite}>🗺 Grundstück</button>}
        <span className="fx-sep">{(cur ? cur.name : 'Alle Räume').toUpperCase()}</span>
        {rooms.map((r) => <button key={r.id} className={view.roomId === r.id && view.mode === 'room' ? 'sel room' : 'room'} onClick={() => onRoom(r)}>{r.name}</button>)}
      </div>
      {onMenu && <button className="fx-burger" onClick={onMenu} title="Mehr">☰</button>}
    </div>
  );
}

// small 2D pictures of each floor, tinted where lights are on
export function FloorThumbs({ client, plan, view, onFloor, onAll }) {
  const floors = sortedFloors(plan).reverse();
  return (
    <div className="fx-thumbs">
      <button className={'fx-allbtn' + (view.mode === 'house' ? ' sel' : '')} onClick={onAll}>⌂ Alle Etagen</button>
      {floors.map((f) => {
        const rooms = plan.rooms.filter((r) => r.floorId === f.id);
        const b = bounds(rooms.flatMap((r) => r.points));
        const w = Math.max(1, b.maxX - b.minX), h = Math.max(1, b.maxY - b.minY);
        return (
          <button key={f.id} className={'fx-thumb' + (view.floorId === f.id && view.mode !== 'house' ? ' sel' : '')} onClick={() => onFloor(f)}>
            <svg viewBox={`${b.minX - 0.5} ${b.minY - 0.5} ${w + 1} ${h + 1}`} preserveAspectRatio="xMidYMid meet">
              {rooms.map((r) => {
                const t = roomTint(client, plan, r);
                const fill = t ? `rgba(${t.rgb.map(Math.round).join(',')},${0.25 + t.strength * 0.5})` : 'rgba(0,229,255,0.06)';
                return <polygon key={r.id} points={r.points.map((p) => p.join(',')).join(' ')} fill={fill} stroke="rgba(0,229,255,.75)" strokeWidth={Math.max(w, h) / 120} />;
              })}
            </svg>
            <small>{f.name}</small>
          </button>
        );
      })}
    </div>
  );
}

// overview tiles: every house / flat at a glance, with lights on and warnings
export function PlansOverview({ client, plans, activePlan, alerts, onPick, onClose }) {
  return (
    <div className="fx-overview" onClick={onClose}>
      <div className="fx-ovgrid" onClick={(e) => e.stopPropagation()}>
        <header><h2>Alle Grundrisse</h2><button className="np-x" onClick={onClose}>✕</button></header>
        {plans.map((p) => {
          const f = sortedFloors(p).find((x) => (x.elevation || 0) >= 0) || p.floors[0];
          const rooms = p.rooms.filter((r) => f && r.floorId === f.id && !r.outdoor);
          const b = bounds(rooms.length ? rooms.flatMap((r) => r.points) : [[0, 0], [1, 1]]);
          const w = Math.max(1, b.maxX - b.minX), h = Math.max(1, b.maxY - b.minY);
          const on = p.rooms.reduce((n, r) => n + roomLights(client, p, r).filter((e) => isOn(client.states[e])).length, 0);
          const al = alerts.filter((a) => a.planId === p.id);
          return (
            <button key={p.id} className={'fx-ovtile' + (p.id === activePlan ? ' sel' : '') + (al.some((a) => a.level === 'alarm') ? ' alarm' : al.length ? ' warn' : '')} onClick={() => onPick(p.id)}>
              <svg viewBox={`${b.minX - 0.5} ${b.minY - 0.5} ${w + 1} ${h + 1}`} preserveAspectRatio="xMidYMid meet">
                {rooms.map((r) => { const t = roomTint(client, p, r); return <polygon key={r.id} points={r.points.map((q) => q.join(',')).join(' ')} fill={t ? `rgba(${t.rgb.map(Math.round).join(',')},${0.25 + t.strength * 0.5})` : 'rgba(0,229,255,0.06)'} stroke="rgba(0,229,255,.8)" strokeWidth={Math.max(w, h) / 100} />; })}
              </svg>
              <b>{p.name}</b>
              <small>{p.floors.length} Etagen · {p.rooms.length} Räume · 💡 {on}{al.length ? ' · ⚠ ' + al.length : ''}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DisplayMenu({ settings, set, setMany, onClose, onToggleRoof }) {
  const ref = useRef();
  useEffect(() => { const h = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); }; setTimeout(() => window.addEventListener('pointerdown', h), 0); return () => window.removeEventListener('pointerdown', h); }, []);
  const chk = (k, label, def = true) => <label className="np-check"><input type="checkbox" checked={settings[k] === undefined ? def : !!settings[k]} onChange={(e) => set(k, e.target.checked)} /> {label}</label>;
  return (
    <div className="fx-display" ref={ref}>
      <h4>Anzeige</h4>
      <div className="fx-seg fx-seg-wide"><button className={settings.wallMode !== 'cut' ? 'sel' : ''} onClick={() => set('wallMode', 'full')}>Wände hoch</button><button className={settings.wallMode === 'cut' ? 'sel' : ''} onClick={() => set('wallMode', 'cut')}>Schnitt</button></div>
      <div className="fx-seg fx-seg-wide">{[['', 'Normal'], ['temperature', 'Temp.'], ['humidity', 'Feuchte'], ['carbon_dioxide', 'CO₂'], ['values', 'Werte']].map(([k, n]) => <button key={k} className={(settings.showValues ? 'values' : settings.heatmap || '') === k ? 'sel' : ''} onClick={() => setMany({ showValues: k === 'values', heatmap: k === 'values' ? '' : k })}>{n}</button>)}</div>
      <div className="fx-seg fx-seg-wide"><button className={!settings.planOnly ? 'sel' : ''} onClick={() => set('planOnly', false)}>Mit Möbeln</button><button className={settings.planOnly ? 'sel' : ''} onClick={() => set('planOnly', true)}>Nur Grundriss</button></div>
      {chk('explode', 'Etagen auseinanderziehen')}
      {chk('floorCards', 'Etagen-Karten')}
      {chk('showLabels', 'Raumnamen')}
      {chk('showTemps', 'Temperaturen')}
      {chk('badges', 'Geräte-Plaketten (Rollo, Person, Watt)')}
      {chk('compass', 'Kompass')}
      {chk('sunPath', 'Sonnenbahn')}
      {chk('roofInHouseView', 'Dach')}
      {chk('clock', 'Uhr', false)}
      <label className="np-field">Heatmap<select value={settings.heatmap || ''} onChange={(e) => set('heatmap', e.target.value)}><option value="">aus</option><option value="temperature">Temperatur</option><option value="humidity">Luftfeuchte</option><option value="carbon_dioxide">CO₂</option></select></label>
      <label className="np-field">Qualität<select value={settings.quality} onChange={(e) => set('quality', e.target.value)}><option value="auto">Automatisch</option><option value="high">Hoch</option><option value="medium">Mittel</option><option value="low">Tablet (sparsam)</option></select></label>
      <button onClick={onToggleRoof}>🏚 Dach jetzt ein/aus</button>
    </div>
  );
}

const STYLE_COLORS = [['bg0', 'Hintergrund unten'], ['bg1', 'Hintergrund oben'], ['edge', 'Kanten / Neon'], ['wall', 'Wände'], ['floor', 'Böden'], ['furniture', 'Möbel'], ['furnitureEdge', 'Möbelkanten'], ['roof', 'Dach'], ['ground', 'Boden draußen'], ['lawn', 'Rasen'], ['paving', 'Wege'], ['water', 'Wasser'], ['fog', 'Nebel']];
const STYLE_NUMS = [['wallOpacity', 'Wände deckend', 0, 1, 0.05], ['roofOpacity', 'Dach deckend', 0, 1, 0.05], ['edgeOpacity', 'Kanten', 0, 1, 0.05], ['ambient', 'Grundhelligkeit', 0, 1.5, 0.05], ['sun', 'Sonne', 0, 3, 0.1], ['bloom', 'Leuchten (Bloom)', 0, 2.5, 0.05], ['bloomThreshold', 'Bloom ab Helligkeit', 0, 1, 0.05], ['glow', 'Lampen-Glühen', 0.3, 2.5, 0.05], ['roomTint', 'Räume färben sich mit dem Licht', 0, 1.5, 0.05]];
const STYLE_BOOLS = [['solid', 'Echte Materialien statt Glas'], ['floorMat', 'Bodenbeläge (Holz, Fliesen …)'], ['shadows', 'Schatten'], ['warm', 'Warmes Sonnenlicht'], ['snow', 'Schneefall']];

// copy a style and turn every knob; changes show live on the house
export function StyleEditor({ settings, setSettings, from, onClose }) {
  const all = allStyles(settings);
  const isCustom = !!(settings.customStyles || {})[from];
  const [key] = useState(() => (isCustom ? from : 'eigen_' + Math.random().toString(36).slice(2, 6)));
  const [st, setSt] = useState(() => { const b = { ...STYLES.neon, ...(all[from] || STYLES.neon) }; return { ...b, name: isCustom ? b.name : (b.name + ' (eigen)'), bg0: b.bg[0], bg1: b.bg[1] }; });
  const tRef = useRef(null), pend = useRef(null), sref = useRef(settings); sref.current = settings;
  const flush = () => {
    clearTimeout(tRef.current); const next = pend.current; pend.current = null; if (!next) return;
    const { bg0, bg1, ...rest } = next; const cur = sref.current;
    setSettings({ ...cur, style: key, autoStyle: false, customStyles: { ...(cur.customStyles || {}), [key]: { ...rest, bg: [bg0, bg1] } } });
  };
  const commit = (next) => { pend.current = next; clearTimeout(tRef.current); tRef.current = setTimeout(flush, 200); };
  const set = (k, v) => { const next = { ...st, [k]: v }; setSt(next); commit(next); };
  useEffect(() => { commit(st); return flush; }, []);
  const remove = () => { pend.current = null; clearTimeout(tRef.current); const cs = { ...(settings.customStyles || {}) }; delete cs[key]; setSettings({ ...settings, style: 'neon', customStyles: cs }); onClose(); };
  return (
    <aside className="np-panel fx-designs">
      <header><div><h2>✨ Style bearbeiten</h2><div className="np-sub"><span>Jede Änderung siehst du sofort am Haus.</span></div></div><button className="np-x" onClick={onClose}>✕</button></header>
      <label className="np-field">Name<input value={st.name} onChange={(e) => set('name', e.target.value)} /></label>
      <h3>Farben</h3>
      <div className="fx-colorgrid">{STYLE_COLORS.map(([k, l]) => <label key={k}><input type="color" value={/^#[0-9a-f]{6}$/i.test(st[k]) ? st[k] : '#000000'} onChange={(e) => set(k, e.target.value)} />{l}</label>)}</div>
      <h3>Regler</h3>
      {STYLE_NUMS.map(([k, l, min, max, step]) => <label key={k} className="fx-sl2"><small>{l}</small><input className="np-slider" type="range" min={min} max={max} step={step} value={st[k] ?? 0} onChange={(e) => set(k, +e.target.value)} /><b>{(+st[k] || 0).toFixed(2)}</b></label>)}
      <h3>Schalter</h3>
      {STYLE_BOOLS.map(([k, l]) => <label key={k} className="np-check"><input type="checkbox" checked={!!st[k]} onChange={(e) => set(k, e.target.checked)} /> {l}</label>)}
      <div className="np-actions">{(settings.customStyles || {})[key] && <button className="danger" onClick={remove}>Style löschen</button>}<button onClick={onClose}>Fertig</button></div>
    </aside>
  );
}

export function StylesDrawer({ settings, setSettings, onClose, onEdit }) {
  const styles = allStyles(settings);
  const set = (k, v) => setSettings({ ...settings, [k]: v });
  return (
    <aside className="np-panel fx-designs">
      <header><div><h2>🎨 Designs</h2><div className="np-sub"><span>Das Haus trägt den Style – Editor und Knöpfe bleiben neon.</span></div></div><button className="np-x" onClick={onClose}>✕</button></header>
      <div className="np-styles">
        {Object.entries(styles).map(([k, s]) => (
          <button key={k} className={settings.style === k && !settings.autoStyle ? 'sel' : ''} onClick={() => setSettings({ ...settings, style: k, autoStyle: false })}>
            <i style={{ background: `linear-gradient(135deg, ${s.bg[0]}, ${s.bg[1]})`, borderColor: s.edge }}><u style={{ background: s.solid ? s.wall : s.edge }} /></i>{s.name}
          </button>
        ))}
      </div>
      <div className="np-actions"><button onClick={() => onEdit(settings.style || 'neon')}>✨ Aktuellen Style kopieren und anpassen</button>{(settings.customStyles || {})[settings.style] && <button onClick={() => onEdit(settings.style)}>✏️ Bearbeiten</button>}</div>
      <h3>Nach Tageszeit</h3>
      <label className="np-check"><input type="checkbox" checked={!!settings.autoStyle} onChange={(e) => set('autoStyle', e.target.checked)} /> Automatisch nach Sonne wechseln</label>
      {settings.autoStyle && <div className="np-grid3">{[['dayStyle', 'Tag'], ['eveningStyle', 'Abend'], ['nightStyle', 'Nacht']].map(([k, l]) => <label key={k}>{l}<select value={settings[k]} onChange={(e) => set(k, e.target.value)}>{Object.entries(styles).map(([sk, s]) => <option key={sk} value={sk}>{s.name}</option>)}</select></label>)}</div>}
      <h3>Beim Hineinzoomen</h3>
      <label className="np-field">Wechseln zu<select value={settings.zoomStyle || ''} onChange={(e) => set('zoomStyle', e.target.value)}><option value="">– aus –</option>{Object.entries(styles).map(([k, s]) => <option key={k} value={k}>{s.name}</option>)}</select></label>
      {settings.zoomStyle && <div className="np-chips small"><button className={settings.zoomScope !== 'all' ? 'sel' : ''} onClick={() => set('zoomScope', 'room')}>Nur der Raum</button><button className={settings.zoomScope === 'all' ? 'sel' : ''} onClick={() => set('zoomScope', 'all')}>Alle Räume</button></div>}
      <h3>Akzent</h3>
      <label className="np-field">Akzentfarbe (Neon-Styles)<span><input type="color" value={settings.accent || '#00e5ff'} onChange={(e) => set('accent', e.target.value)} /><button onClick={() => set('accent', '')}>Standard</button></span></label>
    </aside>
  );
}

// ---------------------------------------------------------------- room panel, grouped like the original
const SECTIONS = [
  ['scene', 'Szenen', ['scene', 'script']], ['light', 'Licht', ['light']], ['cover', 'Rollläden', ['cover']], ['climate', 'Heizung', ['climate']],
  ['media', 'Medien', ['media_player']], ['switch', 'Schalter', ['switch', 'input_boolean', 'fan', 'lock', 'vacuum', 'button', 'input_button', 'siren', 'humidifier']],
  ['camera', 'Kameras', ['camera']], ['sensor', 'Sensoren', ['sensor', 'binary_sensor']],
];
const SWATCH = [[255, 166, 60], [255, 236, 210], [0, 229, 255], [70, 110, 255], [255, 60, 200], [40, 230, 120]];

function LightRow({ client, eid }) {
  const s = client.states[eid]; if (!s) return null;
  const a = s.attributes || {}; const on = s.state === 'on'; const li = lightInfo(s);
  const modes = a.supported_color_modes || [];
  const ct = modes.some((m) => ['color_temp', 'rgbww', 'rgbw', 'hs', 'xy', 'rgb'].includes(m));
  const color = modes.some((m) => ['hs', 'xy', 'rgb', 'rgbw', 'rgbww'].includes(m));
  const call = (svc, data) => client.callService('light', svc, data, { entity_id: eid }).catch(() => {});
  const minK = a.min_color_temp_kelvin || 2200, maxK = a.max_color_temp_kelvin || 6500;
  return (
    <div className={'fx-light' + (on ? ' on' : '')}>
      <div className="fx-lrow">
        <span className="fx-bulb" style={on ? { background: `rgb(${li.rgb.join(',')})`, boxShadow: `0 0 12px rgb(${li.rgb.join(',')})` } : undefined}>💡</span>
        <span className="np-name">{client.name(eid)}</span>
        <span className="np-val">{on ? Math.round((a.brightness || 255) / 2.55) + ' %' : 'aus'}</span>
        <button className={'np-tog' + (on ? ' on' : '')} onClick={() => client.toggle(eid)}><i /></button>
      </div>
      <div className="fx-sl"><small>Helligkeit</small><input className="np-slider" type="range" min="1" max="100" defaultValue={on ? Math.round((a.brightness || 255) / 2.55) : 0} key={'b' + (a.brightness || 0)} onPointerUp={(e) => call('turn_on', { brightness_pct: +e.target.value })} onKeyUp={(e) => call('turn_on', { brightness_pct: +e.target.value })} /></div>
      {ct && <div className="fx-sl"><small>Farbtemperatur</small><input className="np-slider fx-ct" type="range" min={minK} max={maxK} defaultValue={a.color_temp_kelvin || 3000} key={'k' + (a.color_temp_kelvin || 0)} onPointerUp={(e) => call('turn_on', { color_temp_kelvin: +e.target.value })} /></div>}
      {color && <div className="fx-sw">{SWATCH.map((c, i) => <button key={i} style={{ background: `rgb(${c.join(',')})` }} onClick={() => call('turn_on', { rgb_color: c })} />)}</div>}
    </div>
  );
}

const MORE = ['scene', 'switch'];
const primarySensor = (client) => (e) => { const s = client.states[e]; const dc = (s && s.attributes && s.attributes.device_class) || ''; return domainOf(e) === 'binary_sensor' ? ['door', 'window', 'opening', 'garage_door', 'motion', 'occupancy', 'presence', 'smoke', 'moisture', 'gas'].includes(dc) : ['temperature', 'humidity', 'carbon_dioxide', 'illuminance', 'pm25'].includes(dc); };

function RoomSection({ k, label, list, client, onCamera }) {
  const bulk = (svc, dom) => client.callService(dom, svc, {}, { entity_id: list }).catch(() => {});
  return (
    <section className="fx-sec">
      <h3>{label}
        {k === 'light' && <span className="fx-secbtns"><button onClick={() => bulk('turn_on', 'light')}>Alle an</button></span>}
        {k === 'cover' && list.length > 1 && <span className="fx-secbtns"><button onClick={() => bulk('open_cover', 'cover')}>Alle auf</button><button onClick={() => bulk('close_cover', 'cover')}>Alle zu</button></span>}
      </h3>
      {k === 'scene' ? <div className="np-chips">{list.map((e) => <button key={e} onClick={() => client.toggle(e)}>{ICON[domainOf(e)]} {client.name(e)}</button>)}</div>
        : k === 'light' ? list.map((e) => <LightRow key={e} client={client} eid={e} />)
          : k === 'sensor' ? <div className="fx-sgrid">{list.map((e) => <div key={e} className={'fx-sensor' + (isOn(client.states[e]) && domainOf(e) === 'binary_sensor' ? ' on' : '')}><small>{client.name(e)}</small><b>{formatState(client, e)}</b></div>)}</div>
            : <div className="np-list">{list.map((e) => <EntityControl key={e} client={client} eid={e} onCamera={onCamera} />)}</div>}
    </section>
  );
}

export function RoomPanel2({ client, plan, room, onClose, onCamera, onWalk, vacuums }) {
  const [more, setMore] = useState(false);
  const ents = roomEntities(client, room).filter((e) => client.states[e]);
  for (const eid of roomLights(client, plan, room)) if (!ents.includes(eid)) ents.push(eid);
  const temp = roomSensor(client, room, 'temperature'), hum = roomSensor(client, room, 'humidity');
  const offable = ents.filter((e) => ['light', 'switch', 'media_player', 'fan'].includes(domainOf(e)) && isOn(client.states[e]));
  const allOff = () => offable.length && client.callService('homeassistant', 'turn_off', {}, { entity_id: offable }).catch(() => {});
  const vac = vacuums[0];
  const clean = () => {
    if (!vac) return;
    if (room.vacuumSegment) client.callService('vacuum', 'send_command', { command: 'app_segment_clean', params: String(room.vacuumSegment).split(',').map((x) => +x.trim()) }, { entity_id: vac }).catch(() => {});
    else client.callService('vacuum', 'start', {}, { entity_id: vac }).catch(() => {});
  };
  const sub = [temp && formatState(client, temp.entity_id).replace(' °C', ' °C'), hum && formatState(client, hum.entity_id)].filter(Boolean).join(' · ');
  return (
    <aside className="np-panel fx-room">
      <TwinFacts client={client} plan={plan} room={room}/>
      <header>
        <div><h2>{room.name}</h2>{sub && <div className="np-sub"><span>{sub}</span></div>}</div>
        <div className="fx-hbtns">{onWalk && <button className="fx-round" title="Hier umsehen" onClick={onWalk}>🚶</button>}<button className="fx-round" onClick={onClose}>✕</button></div>
      </header>
      <div className="np-actions">
        <button onClick={allOff} disabled={!offable.length}>⏻ Alles aus ({offable.length})</button>
        {vac && <button onClick={clean}>🧹 Raum saugen</button>}
      </div>
      {!room.area && <p className="np-hint warn">Diesem Raum ist keine Home-Assistant-Area zugeordnet – im Editor auswählen.</p>}
      {SECTIONS.filter(([k]) => !MORE.includes(k)).map(([k, label, doms]) => {
        let list = ents.filter((e) => doms.includes(domainOf(e)));
        if (k === 'sensor') list = list.filter(primarySensor(client));
        if (!list.length) return null;
        return <RoomSection key={k} k={k} label={label} list={list} client={client} onCamera={onCamera} />;
      })}
      {(() => {
        const rest = ents.filter((e) => SECTIONS.some(([k, , doms]) => MORE.includes(k) && doms.includes(domainOf(e))) || (domainOf(e).endsWith('sensor') && !primarySensor(client)(e)));
        if (!rest.length) return null;
        return (
          <section className="fx-sec">
            <button className="np-wide fx-more" onClick={() => setMore(!more)}>{more ? 'Weniger anzeigen' : `Weitere Geräte des Bereichs (${rest.length})`}</button>
            {more && SECTIONS.map(([k, label, doms]) => { let list = rest.filter((e) => doms.includes(domainOf(e))); return list.length ? <RoomSection key={k} k={k} label={label === 'Szenen' ? 'Szenen & Skripte' : label} list={list} client={client} onCamera={onCamera} /> : null; })}
          </section>
        );
      })()}
      {!ents.length && <p className="np-empty">Keine Geräte in dieser Area.</p>}
    </aside>
  );
}

export function Clock({ corner = 'br' }) {
  const [t, setT] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setT(new Date()), 10000); return () => clearInterval(i); }, []);
  return <div className={'fx-clock fx-clock-' + corner}>{t.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}<small>{t.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</small></div>;
}
import {Facts as TwinFacts} from './Twin.jsx';
