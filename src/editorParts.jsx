// Editor building blocks: property forms, the furniture library, plan symbols.
import React, { useState } from 'react';
import { FURNITURE, DEVICE_KINDS, OPENING_KINDS, GARDEN_KINDS, LAMP_KINDS, polyArea, straightenPoints } from './model.js';
import { domainOf } from './logic.js';
import { ROOF_SHAPES } from './roof3d.js';

const DEG = 180 / Math.PI;
export const MATERIALS = { wood: 'Holz', oak: 'Eiche', laminate: 'Laminat', tiles: 'Fliesen', stone: 'Stein', carpet: 'Teppich', concrete: 'Beton' };
export function hintFor(tool, draft) {
  if (tool === 'poly') return draft ? 'Weiter klicken · auf den ersten Punkt, Doppelklick oder Enter schließt · Esc bricht ab' : 'Ersten Eckpunkt klicken';
  if (tool === 'rect') return 'Rechteck aufziehen';
  if (tool === 'opening') return 'Auf eine Wand klicken';
  if (tool === 'device' || tool === 'furniture') return 'Klicken zum Platzieren';
  if (tool === 'wall') return 'Wand als Linie ziehen';
  if (tool === 'roof') return 'Dachfläche aufziehen – der First läuft längs der langen Seite';
  if (tool === 'cross') return 'Auf ein Dachteil klicken – der Zwerchgiebel steht quer dazu';
  if (tool === 'dormer' || tool === 'rwin') return 'Auf die Dachfläche klicken';
  if (tool === 'void') return 'Öffnung im Boden aufziehen (z. B. über der Treppe)';
  if (tool === 'stairs') return 'Klicken setzt eine Treppe – Höhe passt zur Etage';
  if (tool === 'garden') return 'Fläche aufziehen (Hecke und Zaun: Linie ziehen)';
  return 'Klicken wählt aus · ziehen verschiebt · Ecken ziehen formt Räume · ＋ an der Kante fügt eine Ecke ein';
}

export function conePath(d, S) {
  const a = d.angle || 0, f = ((d.fov || 90) * Math.PI) / 360, r = (d.range || 4) * S;
  return `M0,0 L${Math.cos(a - f) * r},${Math.sin(a - f) * r} A${r},${r} 0 0 1 ${Math.cos(a + f) * r},${Math.sin(a + f) * r} Z`;
}

export function Opening({ o, S, tx, ty, sel, onDown }) {
  const c = Math.cos(o.angle), s = Math.sin(o.angle), hw = (o.width / 2) * S;
  const x = tx(o.x), y = ty(o.y);
  const door = ['door', 'front', 'double'].includes(o.kind);
  const nx = -s, ny = c;
  const hx = (o.hinge || 'left') === 'left' ? -1 : 1;
  const hinge = [x + hx * c * hw, y + hx * s * hw];
  const tip = [hinge[0] + nx * o.width * S, hinge[1] + ny * o.width * S];
  const end = [x - hx * c * hw, y - hx * s * hw];
  return (
    <g className={'np-o ' + o.kind + (sel ? ' sel' : '') + (o.entity || o.cover ? ' live' : '')} onPointerDown={onDown}>
      <line x1={x - c * hw} y1={y - s * hw} x2={x + c * hw} y2={y + s * hw} className="gap" strokeWidth={Math.max(4, 0.32 * S)} />
      <line x1={x - c * hw} y1={y - s * hw} x2={x + c * hw} y2={y + s * hw} className="pane" />
      {door && o.kind !== 'double' && <path d={`M${hinge[0]},${hinge[1]} L${tip[0]},${tip[1]} A${o.width * S},${o.width * S} 0 0 ${hx > 0 ? 0 : 1} ${end[0]},${end[1]}`} className="swing" />}
      {o.cover && <line x1={x - c * hw + nx * 6} y1={y - s * hw + ny * 6} x2={x + c * hw + nx * 6} y2={y + s * hw + ny * 6} className="cover" />}
    </g>
  );
}

export const ROOM_SETS = {
  Wohnzimmer: [['sofa_l', 0.28, 0.5, -1.5708], ['coffee_table', 0.48, 0.5, 1.5708], ['rug', 0.48, 0.5, 1.5708], ['tv_board', 0.93, 0.5, 1.5708], ['tv', 0.96, 0.5, 1.5708], ['floor_lamp', 0.08, 0.9, 0], ['plant', 0.92, 0.1, 0], ['shelf', 0.05, 0.2, -1.5708]],
  Schlafzimmer: [['bed_double', 0.5, 0.62, 3.1416], ['nightstand', 0.27, 0.9, 3.1416], ['nightstand', 0.73, 0.9, 3.1416], ['wardrobe', 0.5, 0.08, 0], ['rug', 0.5, 0.45, 0]],
  Kinderzimmer: [['bed_single', 0.15, 0.5, 1.5708], ['desk', 0.7, 0.1, 0], ['office_chair', 0.7, 0.25, 0], ['toy_box', 0.85, 0.85, 3.1416], ['shelf', 0.95, 0.5, 1.5708], ['rug', 0.55, 0.55, 0]],
  Küche: [['counter', 0.5, 0.08, 0], ['fridge', 0.93, 0.15, 1.5708], ['island', 0.5, 0.55, 0], ['bar_stool', 0.4, 0.75, 0], ['bar_stool', 0.6, 0.75, 0]],
  Esszimmer: [['dining_table', 0.5, 0.5, 0], ['sideboard', 0.5, 0.06, 0], ['plant', 0.08, 0.1, 0]],
  Bad: [['bathtub', 0.5, 0.88, 0], ['basin', 0.75, 0.08, 0], ['toilet', 0.08, 0.3, -1.5708], ['shower', 0.12, 0.12, 0], ['towel_radiator', 0.95, 0.5, 1.5708]],
  Büro: [['desk', 0.5, 0.1, 0], ['office_chair', 0.5, 0.27, 0], ['bookcase', 0.05, 0.5, -1.5708], ['filing_cabinet', 0.75, 0.1, 0], ['plant', 0.92, 0.9, 0]],
  Hauswirtschaft: [['washer', 0.15, 0.92, 3.1416], ['dryer', 0.38, 0.92, 3.1416], ['laundry_basket', 0.65, 0.9, 0], ['shelf', 0.95, 0.4, 1.5708]],
};

const LIB_FILTERS = [
  ['link', '⚡ Verknüpfbar', (k, v) => !!v.entity],
  ['glow', '💡 Leuchtet', (k, v) => v.entity === 'light' || /lamp|tv|aquarium|fireplace|screen|led/.test(k)],
  ['out', '🌳 Außen', (k, v) => v.group === 'Außen'],
  ['alive', '✨ Lebt', (k, v) => /washer|dryer|dishwasher|fan|purifier|robot|mower|printer|tv|speaker|fountain|car|curtain|awning|aquarium|fireplace/.test(k)],
];
const favKey = 'fab3d:libfav';
const loadFav = () => { try { return JSON.parse(localStorage.getItem(favKey) || '[]'); } catch (e) { return []; } };

export function Library({ onPick, onClose, group, blocks = [], onPickBlock, onPickSet, roomSelected }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [flt, setFlt] = useState('');
  const [fav, setFav] = useState(loadFav);
  const toggleFav = (k) => { const n = fav.includes(k) ? fav.filter((x) => x !== k) : [...fav, k]; setFav(n); try { localStorage.setItem(favKey, JSON.stringify(n)); } catch (e) {} };
  const cats = [...new Set(Object.values(FURNITURE).map((v) => v.group))].filter((g) => !group || g === group);
  const ok = (k, v) => (!group || v.group === group) && (group || v.group !== 'Energie') && (!cat || v.group === cat) && (!flt || LIB_FILTERS.find((f) => f[0] === flt)[2](k, v)) && (!q || (v.name + ' ' + k).toLowerCase().includes(q.toLowerCase()));
  const groups = {};
  for (const [k, v] of Object.entries(FURNITURE)) if (ok(k, v)) (groups[v.group] = groups[v.group] || []).push([k, v]);
  const favs = Object.entries(FURNITURE).filter(([k, v]) => fav.includes(k) && ok(k, v));
  const card = ([k, v]) => (
    <div key={k} className="fx-libcard">
      <button onClick={() => onPick(k)}>
        <svg viewBox="-1.6 -1.6 3.2 3.2"><rect x={-v.w / 2 / Math.max(v.w, v.d) * 2.6} y={-v.d / 2 / Math.max(v.w, v.d) * 2.6} width={v.w / Math.max(v.w, v.d) * 2.6} height={v.d / Math.max(v.w, v.d) * 2.6} rx="0.08" /></svg>
        <b>{v.name}</b><small>{Math.round(v.w * 100)} × {Math.round(v.d * 100)} cm{v.entity ? ' · live' : ''}</small>
      </button>
      <button className={'fx-star' + (fav.includes(k) ? ' on' : '')} title="Favorit" onClick={() => toggleFav(k)}>{fav.includes(k) ? '★' : '☆'}</button>
    </div>
  );
  return (
    <div className="np-modal" onClick={onClose}>
      <div className="np-modal-box np-lib" onClick={(e) => e.stopPropagation()}>
        <header><h2>{group === 'Energie' ? '⚡ Energie' : group === 'Außen' ? '🌳 Draußen' : '🛋 Möbel hinzufügen'}</h2><input autoFocus type="search" placeholder="Möbel suchen …" value={q} onChange={(e) => setQ(e.target.value)} /><button className="np-x" onClick={onClose}>✕</button></header>
        {!group && <div className="np-chips fx-libcats"><button className={!cat ? 'sel' : ''} onClick={() => setCat('')}>Alle Räume</button>{cats.map((c) => <button key={c} className={cat === c ? 'sel' : ''} onClick={() => setCat(cat === c ? '' : c)}>{c}</button>)}</div>}
        <div className="np-chips fx-libcats">{LIB_FILTERS.map(([k, n]) => <button key={k} className={flt === k ? 'sel' : ''} onClick={() => setFlt(flt === k ? '' : k)}>{n}</button>)}</div>
        {!group && onPickSet && (
          <section><h4>Raumsets {roomSelected ? '' : '(erst einen Raum auswählen)'}</h4><div className="np-chips">{Object.keys(ROOM_SETS).map((k) => <button key={k} disabled={!roomSelected} onClick={() => onPickSet(k)}>🏠 {k}</button>)}</div></section>
        )}
        {favs.length > 0 && <section><h4>★ Favoriten</h4><div className="np-libgrid">{favs.map(card)}</div></section>}
        {!group && blocks.length > 0 && (
          <section><h4>Meine Blöcke</h4><div className="np-libgrid">{blocks.map((b) => <button key={b.id} onClick={() => onPickBlock(b)}><svg viewBox="-1.6 -1.6 3.2 3.2"><rect x="-1.2" y="-0.9" width="2.4" height="1.8" rx="0.1" /></svg><b>{b.name}</b><small>{b.items.length} Teile</small></button>)}</div></section>
        )}
        {Object.entries(groups).map(([g, items]) => (
          <section key={g}><h4>{g} <small>{items.length}</small></h4><div className="np-libgrid">{items.map(card)}</div></section>
        ))}
        {!Object.keys(groups).length && <p className="np-empty">Nichts gefunden.</p>}
      </div>
    </div>
  );
}

export function EntityPick({ client, label, domain, value, onChange }) {
  const doms = Array.isArray(domain) ? domain : domain ? [domain] : null;
  const list = Object.keys(client.states).filter((e) => !doms || doms.includes(domainOf(e))).sort();
  const id = 'dl-' + (doms ? doms.join('-') : 'all');
  return (
    <label>{label}
      <input list={id} value={value || ''} placeholder={doms ? doms[0] + '.…' : 'entity_id'} onChange={(e) => onChange(e.target.value)} className={value && !client.states[value] ? 'bad' : ''} />
      <datalist id={id}>{list.map((e) => <option key={e} value={e}>{client.name(e)}</option>)}</datalist>
      {value && client.states[value] && <small className="np-ok">{client.name(value)}</small>}
    </label>
  );
}

export function Num({ label, value, onChange, step = 0.05 }) {
  return <label>{label}<input type="number" step={step} value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : +e.target.value)} /></label>;
}

function MarkerFields({ o, patch }) {
  return (
    <div className="np-grid3">
      <label>Marker in 3D<select value={o.marker || 'auto'} onChange={(e) => patch({ marker: e.target.value === 'auto' ? undefined : e.target.value })}><option value="auto">Automatisch</option><option value="always">Immer zeigen</option><option value="active">Nur wenn aktiv</option><option value="never">Nie</option></select></label>
      <label>Symbol<input value={o.icon || ''} placeholder="z. B. 💡" onChange={(e) => patch({ icon: e.target.value || undefined })} /></label>
      <label>Name<input value={o.label || ''} onChange={(e) => patch({ label: e.target.value || undefined })} /></label>
    </div>
  );
}

export function Props({ type, o, client, patch, remove, duplicate, placeFromArea, onCard, onWallView, onRoomSet, onToggleOpen, onSpots }) {
  const del = (
    <div className="np-actions">
      {duplicate && <button onClick={duplicate}>⧉ Duplizieren</button>}
      {'fixed' in o || type !== 'dwall' ? <button className={o.fixed ? 'sel' : ''} onClick={() => patch({ fixed: !o.fixed })}>{o.fixed ? '📌 Fixiert' : '📌 Fixieren'}</button> : null}
      {remove && <button className="danger" onClick={remove}>🗑 Löschen</button>}
    </div>
  );
  if (type === 'dwall') return (
    <div className="np-form"><h4>▏ Wand</h4>
      <p className="np-hint">{(Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1])).toFixed(2)} m lang · {o.exterior ? 'Außenwand' : 'Innenwand'} · {Math.round(o.thickness * 100)} cm dick. Wände entstehen aus den Räumen – Dicke unter ⚙ Plan.</p>
      <label className="np-check"><input type="checkbox" checked={!!o.open} onChange={() => onToggleOpen && onToggleOpen(o)} /> Keine Wand – offener Übergang (Licht und Blick gehen durch)</label>
      {!o.open && <button className="np-wide" onClick={onWallView}>🧱 Wandansicht öffnen</button>}
    </div>
  );
  if (type === 'roof') return (
    <div className="np-form"><h4>🏠 Dachteil</h4>
      <label>Form<select value={o.type} onChange={(e) => patch({ type: e.target.value })}>{Object.entries(ROOF_SHAPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <div className="np-grid3"><Num label="Länge (First)" value={o.w} onChange={(v) => patch({ w: v })} /><Num label="Breite" value={o.d} onChange={(v) => patch({ d: v })} /><Num label="Drehung (°)" step={15} value={Math.round((o.rot || 0) * DEG)} onChange={(v) => patch({ rot: (v || 0) / DEG })} /></div>
      <div className="np-grid3"><Num label="Neigung (°)" step={1} value={o.pitch ?? 35} onChange={(v) => patch({ pitch: v })} /><Num label="Überstand" value={o.overhang ?? 0.5} onChange={(v) => patch({ overhang: v })} /><Num label="Höher setzen (m)" value={o.base} onChange={(v) => patch({ base: v })} /></div>
      <label className="np-check"><input type="checkbox" checked={!!o.solar} onChange={(e) => patch({ solar: e.target.checked })} /> Solarfeld auf der Südseite</label>
      {o.solar && <EntityPick client={client} label="PV-Leistung (W)" domain="sensor" value={o.entity} onChange={(v) => patch({ entity: v })} />}
      {del}
    </div>
  );
  if (type === 'dormer') return (
    <div className="np-form"><h4>🏠 Gaube</h4>
      <label>Art<select value={o.kind || 'gable'} onChange={(e) => patch({ kind: e.target.value })}><option value="gable">Giebelgaube</option><option value="shed">Schleppgaube</option></select></label>
      <div className="np-grid3"><Num label="Breite" value={o.w ?? 1.6} onChange={(v) => patch({ w: v })} /><Num label="Tiefe" value={o.depth ?? 2.2} onChange={(v) => patch({ depth: v })} /><Num label="Höhe" value={o.h ?? 1.4} onChange={(v) => patch({ h: v })} /></div>
      {del}
    </div>
  );
  if (type === 'rwin') return (
    <div className="np-form"><h4>🪟 Dachfenster</h4>
      <div className="np-grid3"><Num label="Breite" value={o.w ?? 0.8} onChange={(v) => patch({ w: v })} /><Num label="Länge" value={o.h ?? 1.2} onChange={(v) => patch({ h: v })} /></div>
      <EntityPick client={client} label="Kontakt (offen)" domain="binary_sensor" value={o.entity} onChange={(v) => patch({ entity: v })} />
      <EntityPick client={client} label="Rollo" domain="cover" value={o.cover} onChange={(v) => patch({ cover: v })} />
      <EntityPick client={client} label="Motor (zum Öffnen)" domain={['cover', 'switch']} value={o.motor} onChange={(v) => patch({ motor: v })} />
      {del}
    </div>
  );
  if (type === 'void') return (
    <div className="np-form"><h4>⬚ Deckenöffnung</h4><p className="np-hint">Ein Loch im Boden dieser Etage – für Treppen und Lufträume. Ecken ziehen zum Formen.</p>{del}</div>
  );
  if (type === 'room') return (
    <div className="np-form">
      <h4>🏠 Raum</h4>
      <label>Name<input value={o.name} onChange={(e) => patch({ name: e.target.value }, false)} onBlur={(e) => patch({ name: e.target.value })} /></label>
      <label>Home-Assistant-Area<select value={o.area || ''} onChange={(e) => { const a = client.areas.find((x) => x.area_id === e.target.value); patch({ area: e.target.value || null, ...(a && /^Raum \d+$/.test(o.name) ? { name: a.name } : {}) }); }}>
        <option value="">– keine –</option>{client.areas.map((a) => <option key={a.area_id} value={a.area_id}>{a.name}</option>)}
      </select></label>
      <button className="np-wide" onClick={() => placeFromArea(o)}>✨ Geräte aus Area platzieren</button>
      <button className="np-wide" onClick={() => patch({ points: straightenPoints(o.points) })}>📐 Ecken begradigen</button>
      <button className="np-wide" onClick={() => onCard(o)}>🖥 Karte für diesen Raum</button>
      <label>Bodenbelag<select value={o.floorMat || 'wood'} onChange={(e) => patch({ floorMat: e.target.value })}>{Object.entries(MATERIALS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>Wandfarbe innen<span className="np-inline"><input type="color" value={o.wallColor || '#f3ede4'} onChange={(e) => patch({ wallColor: e.target.value })} /><button onClick={() => patch({ wallColor: undefined })}>Stil</button></span></label>
      <label>Eigene Bodenfarbe<span className="np-inline"><input type="color" value={o.color || '#888888'} onChange={(e) => patch({ color: e.target.value })} /><button onClick={() => patch({ color: undefined })}>Stil</button></span></label>
      <label>Weitere Namen für die Sprache<input value={(o.aliases || []).join(', ')} placeholder="z. B. Wohnstube, Stube" onChange={(e) => patch({ aliases: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} /></label>
      <h4>Raumklima</h4>
      <EntityPick client={client} label="Temperatur (sonst automatisch)" domain={['sensor', 'climate']} value={o.temperatureEntity} onChange={(v) => patch({ temperatureEntity: v || undefined })} />
      <EntityPick client={client} label="Luftfeuchte (sonst automatisch)" domain="sensor" value={o.humidityEntity} onChange={(v) => patch({ humidityEntity: v || undefined })} />
      <EntityPick client={client} label="CO₂ (sonst automatisch)" domain="sensor" value={o.carbon_dioxideEntity} onChange={(v) => patch({ carbon_dioxideEntity: v || undefined })} />
      <label>Saug-Segment(e) (z. B. 16,17)<input value={o.vacuumSegment || ''} onChange={(e) => patch({ vacuumSegment: e.target.value })} /></label>
      <label className="np-check"><input type="checkbox" checked={!!o.outdoor} onChange={(e) => patch({ outdoor: e.target.checked })} /> Außenbereich (keine Wände)</label>
      <label className="np-check"><input type="checkbox" checked={!!o.underfloor} onChange={(e) => patch({ underfloor: e.target.checked })} /> Fußbodenheizung (leuchtet, wenn der Raum heizt)</label>
      <label className="np-check"><input type="checkbox" checked={!!o.slope} onChange={(e) => patch({ slope: e.target.checked ? { edge: 0, knee: 1.0, angle: 40 } : undefined })} /> Dachschräge</label>
      {o.slope && <div className="np-grid3">
        <label>An Wand<select value={o.slope.edge || 0} onChange={(e) => patch({ slope: { ...o.slope, edge: +e.target.value } })}>{o.points.map((p, i) => <option key={i} value={i}>Wand {i + 1} ({Math.hypot(o.points[(i + 1) % o.points.length][0] - p[0], o.points[(i + 1) % o.points.length][1] - p[1]).toFixed(1)} m)</option>)}</select></label>
        <Num label="Kniestock (m)" value={o.slope.knee ?? 1} onChange={(v) => patch({ slope: { ...o.slope, knee: v } })} />
        <Num label="Neigung (°)" step={1} value={o.slope.angle ?? 40} onChange={(v) => patch({ slope: { ...o.slope, angle: v } })} />
      </div>}
      <details className="fx-corners"><summary>Eckpunkte ({o.points.length})</summary>
        {o.points.map((p, i) => (
          <div key={i} className="np-grid3"><Num label={'X ' + (i + 1)} value={p[0]} onChange={(v) => patch({ points: o.points.map((q, j) => (j === i ? [v ?? q[0], q[1]] : q)) })} /><Num label="Y" value={p[1]} onChange={(v) => patch({ points: o.points.map((q, j) => (j === i ? [q[0], v ?? q[1]] : q)) })} />{o.points.length > 3 && <button onClick={() => patch({ points: o.points.filter((_, j) => j !== i) })}>×</button>}</div>
        ))}
      </details>
      {onSpots && <button className="np-wide" onClick={() => onSpots(o)}>💡 Spots setzen (Einbaustrahler im Raster)</button>}
      {onRoomSet && <label>Raumset einfügen<select value="" onChange={(e) => e.target.value && onRoomSet(e.target.value)}><option value="">– wählen –</option>{Object.keys(ROOM_SETS).map((k) => <option key={k}>{k}</option>)}</select></label>}
      <p className="np-hint">{Math.abs(polyArea(o.points)).toFixed(2)} m² · {o.points.length} Ecken. Ecken ziehen, Doppelklick auf eine Ecke löscht sie.</p>
      {del}
    </div>
  );
  if (type === 'opening') {
    const glass = ['window', 'wide', 'slide', 'liftslide', 'slidewin', 'tophung', 'glasswall'].includes(o.kind);
    const isDoor = ['door', 'double', 'front', 'front_side', 'slide', 'liftslide'].includes(o.kind);
    return (
      <div className="np-form">
        <h4>🚪 {OPENING_KINDS[o.kind].name}</h4>
        <label>Art<select value={o.kind} onChange={(e) => { const k = OPENING_KINDS[e.target.value]; patch({ kind: e.target.value, width: k.w, height: k.h, sill: k.sill }); }}>{Object.entries(OPENING_KINDS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></label>
        <div className="np-grid3"><Num label="Breite" value={o.width} onChange={(v) => patch({ width: v })} /><Num label="Höhe" value={o.height} onChange={(v) => patch({ height: v })} /><Num label="Brüstung" value={o.sill} onChange={(v) => patch({ sill: v })} /></div>
        {['door', 'double', 'front', 'front_side'].includes(o.kind) && <Num label="Öffnungswinkel (°) – ohne Kontakt bzw. ganz offen" step={5} value={o.openAngle ?? (o.entity ? 80 : 70)} onChange={(v) => patch({ openAngle: v })} />}
        {['door', 'front', 'front_side'].includes(o.kind) && <label>Anschlag<select value={o.hinge || 'left'} onChange={(e) => patch({ hinge: e.target.value })}><option value="left">links</option><option value="right">rechts</option></select></label>}
        <EntityPick client={client} label="Kontakt (offen/zu)" domain="binary_sensor" value={o.entity} onChange={(v) => patch({ entity: v })} />
        {o.entity && <label className="np-check"><input type="checkbox" checked={!!o.invert} onChange={(e) => patch({ invert: e.target.checked || undefined })} /> Kontakt umkehren (meldet „an“ wenn zu)</label>}
        {!o.entity && ['door', 'double'].includes(o.kind) && <label className="np-check"><input type="checkbox" checked={!!o.closed} onChange={(e) => patch({ closed: e.target.checked || undefined })} /> Geschlossen zeichnen</label>}
        {o.entity && <label className="np-check"><input type="checkbox" checked={!!o.markClosed} onChange={(e) => patch({ markClosed: e.target.checked || undefined })} /> Grün umranden, wenn geschlossen</label>}
        {['window', 'wide'].includes(o.kind) && <label className="np-check"><input type="checkbox" checked={!!o.tilt} onChange={(e) => patch({ tilt: e.target.checked })} /> Kippfenster</label>}
        {['window', 'wide'].includes(o.kind) && <EntityPick client={client} label="Kippwinkel-Sensor (°, optional)" domain="sensor" value={o.tiltAngleEntity} onChange={(v) => patch({ tiltAngleEntity: v || undefined })} />}
        {(glass || isDoor || o.kind === 'garage') && <EntityPick client={client} label={o.kind === 'garage' ? 'Tor (cover)' : 'Rollo / Jalousie'} domain="cover" value={o.cover} onChange={(v) => patch({ cover: v })} />}
        {['door', 'front', 'double', 'front_side'].includes(o.kind) && <EntityPick client={client} label="Smart Lock (Tippen schließt auf/zu)" domain="lock" value={o.lock} onChange={(v) => patch({ lock: v })} />}
        {o.kind === 'garage' && <EntityPick client={client} label="Impuls-Taster (statt Tor-Entität)" domain={['button', 'input_button', 'switch', 'script']} value={o.pulse} onChange={(v) => patch({ pulse: v || undefined })} />}
        {del}
      </div>
    );
  }
  if (type === 'device') {
    const k = DEVICE_KINDS[o.kind] || {};
    const doms = o.kind === 'button' ? ['script', 'scene', 'button', 'input_button', 'automation'] : o.kind === 'sensor' ? ['sensor', 'binary_sensor'] : o.kind === 'switch' ? ['switch', 'input_boolean', 'fan'] : [k.domain];
    return (
      <div className="np-form">
        <h4>{k.icon} {k.name}</h4>
        <label>Art<select value={o.kind} onChange={(e) => patch({ kind: e.target.value })}>{Object.entries(DEVICE_KINDS).map(([kk, v]) => <option key={kk} value={kk}>{v.icon} {v.name}</option>)}</select></label>
        <EntityPick client={client} label="Entität" domain={doms} value={o.entity} onChange={(v) => patch({ entity: v })} />
        <div className="np-grid3"><Num label="x" value={o.x} onChange={(v) => patch({ x: v })} /><Num label="y" value={o.y} onChange={(v) => patch({ y: v })} /><Num label="Höhe (leer = Decke)" value={o.z} onChange={(v) => patch({ z: v })} /></div>
        {(o.kind === 'strip' || o.kind === 'camera') && <div className="np-grid3"><Num label="Richtung (°)" step={15} value={Math.round((o.angle || 0) * DEG)} onChange={(v) => patch({ angle: (v || 0) / DEG })} />{o.kind === 'strip' && <Num label="Länge (m)" value={o.len} onChange={(v) => patch({ len: v })} />}{o.kind === 'camera' && <Num label="Blickwinkel (°)" step={5} value={o.fov} onChange={(v) => patch({ fov: v })} />}</div>}
        {o.kind === 'camera' && <EntityPick client={client} label="Bewegungsmelder" domain="binary_sensor" value={o.motion} onChange={(v) => patch({ motion: v })} />}
        {o.kind === 'camera' && <label className="np-check"><input type="checkbox" checked={o.cone !== false} onChange={(e) => patch({ cone: e.target.checked ? undefined : false })} /> Sichtkegel zeigen</label>}
        {o.kind === 'camera' && o.motion && <label className="np-check"><input type="checkbox" checked={!!o.popup} onChange={(e) => patch({ popup: e.target.checked || undefined })} /> Bei Bewegung 20 Sekunden Kamerabild einblenden</label>}
        {o.entity && o.kind !== 'camera' && <MarkerFields o={o} patch={patch} />}
        {o.kind === 'light' && <label>Leuchte<select value={o.lamp || (o.pendant ? 'pendant' : 'bulb')} onChange={(e) => patch({ lamp: e.target.value, pendant: undefined, ...(['bollard', 'spike'].includes(e.target.value) ? { outdoor: true } : {}) })}>{Object.entries(LAMP_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
        {o.kind === 'light' && ['track', 'string', 'wall', 'chandelier'].includes(o.lamp) && <div className="np-grid3"><Num label="Richtung (°)" step={15} value={Math.round((o.angle || 0) * DEG)} onChange={(v) => patch({ angle: (v || 0) / DEG })} />{['track', 'string'].includes(o.lamp) && <Num label="Länge (m)" value={o.len} onChange={(v) => patch({ len: v })} />}</div>}
        <label className="np-check"><input type="checkbox" checked={!!o.outdoor} onChange={(e) => patch({ outdoor: e.target.checked })} /> Außen</label>
        {del}
      </div>
    );
  }
  if (type === 'furniture') {
    const def = FURNITURE[o.kind] || {};
    const doms = def.entity === 'binary_sensor' ? ['binary_sensor'] : def.entity === 'sensor' ? ['sensor', 'switch'] : def.entity ? [def.entity, 'switch', 'binary_sensor', 'light'] : null;
    return (
      <div className="np-form">
        <h4>🛋 {def.name}</h4>
        {o.entity && <MarkerFields o={o} patch={patch} />}
        <div className="np-grid3"><Num label="Breite" value={o.w} onChange={(v) => patch({ w: v })} /><Num label="Tiefe" value={o.d} onChange={(v) => patch({ d: v })} /><Num label="Höhe" value={o.h} onChange={(v) => patch({ h: v })} /></div>
        <div className="np-grid3"><Num label="Drehung (°)" step={15} value={Math.round((o.rot || 0) * DEG)} onChange={(v) => patch({ rot: (v || 0) / DEG })} /><Num label="Über Boden" value={o.elev} onChange={(v) => patch({ elev: v })} /><label>Spiegeln<input type="checkbox" checked={!!o.mirror} onChange={(e) => patch({ mirror: e.target.checked })} /></label></div>
        <div className="np-grid3"><Num label="Neigung (°)" step={5} value={o.tilt || 0} onChange={(v) => patch({ tilt: v || undefined })} /><Num label="Kippen seitlich (°)" step={5} value={o.roll || 0} onChange={(v) => patch({ roll: v || undefined })} />{o.kind === 'solar' ? <Num label="Ständer-Höhe" value={o.standHeight ?? 0.3} onChange={(v) => patch({ standHeight: v })} /> : <span />}</div>
        <label className="fx-range">Neigung<input type="range" min="-90" max="90" step="1" value={o.tilt || 0} onChange={(e) => patch({ tilt: +e.target.value || undefined })} /><small>{o.tilt || 0}° {o.kind === 'solar' ? '· Vorderkante unten – Richtung über „Drehung“' : ''}</small></label>
        <EntityPick client={client} label={def.entity ? 'Live-Entität' : 'Entität (optional)'} domain={doms} value={o.entity} onChange={(v) => patch({ entity: v })} />
        {domainOf(o.entity) === 'sensor' && <Num label="Läuft ab (Wert)" step={1} value={o.threshold ?? 5} onChange={(v) => patch({ threshold: v })} />}
        <label>Farbe / Oberfläche<span className="np-inline"><input type="color" value={o.color || '#999999'} onChange={(e) => patch({ color: e.target.value })} /><button onClick={() => patch({ color: undefined })}>Standard</button></span></label>
        <ModuleProps o={o} client={client} patch={patch} />
        <h4>Nur zeigen, während …</h4>
        <div className="np-grid3" style={{ gridTemplateColumns: '2fr 1fr' }}>
          <EntityPick client={client} label="Entität (z. B. Weihnachtsmodus)" value={(o.showWhen || {}).entity} onChange={(v) => patch({ showWhen: v ? { ...(o.showWhen || {}), entity: v } : undefined })} />
          <label>Zustand<input value={(o.showWhen || {}).state ?? 'on'} onChange={(e) => patch({ showWhen: { ...(o.showWhen || {}), state: e.target.value } })} /></label>
        </div>
        {del}
      </div>
    );
  }
  if (type === 'garden') return (
    <div className="np-form"><h4>🌳 {GARDEN_KINDS[o.kind].name}</h4>
      <label>Art<select value={o.kind} onChange={(e) => patch({ kind: e.target.value })}>{Object.entries(GARDEN_KINDS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></label>
      {['hedge', 'fence', 'mound'].includes(o.kind) && <Num label="Höhe" value={o.height ?? (o.kind === 'fence' ? 1.1 : o.kind === 'mound' ? 0.8 : 1.2)} onChange={(v) => patch({ height: v })} />}
      {del}</div>
  );
  if (type === 'wall') return (
    <div className="np-form"><h4>▏ Freie Wand</h4>
      <div className="np-grid3"><Num label="Dicke" value={o.thickness} onChange={(v) => patch({ thickness: v })} step={0.01} /><Num label="Höhe (leer = Raum)" value={o.height} onChange={(v) => patch({ height: v })} /><Num label="Höhe am Ende (schräg)" value={o.heightEnd} onChange={(v) => patch({ heightEnd: v })} /></div>
      {del}</div>
  );
  return null;
}

// extra fields used by the extension modules
export function ModuleProps({ o, client, patch }) {
  const sub = (key) => (field, v) => patch({ [key]: { ...(o[key] || {}), [field]: v } });
  const car = sub('car'), heat = sub('heat');
  return (
    <>
      {(o.kind === 'bin' || o.kind === 'plant' || o.kind === 'mailbox' || o.timeEntity) && <label>Beschriftung<input value={o.label || ''} onChange={(e) => patch({ label: e.target.value })} /></label>}
      {o.kind === 'bin' && <><p className="np-hint">Entität: Sensor mit Abholdatum oder „Tage bis Abholung“.</p><Num label="Hinweis ab (Tage vorher)" step={1} value={o.showDays ?? 3} onChange={(v) => patch({ showDays: v })} /></>}
      {o.kind === 'plant' && <><p className="np-hint">Entität: Bodenfeuchte-Sensor (%).</p><Num label="Durstig unter (%)" step={1} value={o.threshold ?? 20} onChange={(v) => patch({ threshold: v })} /></>}
      {['washer', 'dryer', 'dishwasher', 'printer_3d', 'oven', 'microwave', 'robot_mower'].includes(o.kind) && <EntityPick client={client} label="Restlaufzeit (Sensor)" domain="sensor" value={o.timeEntity} onChange={(v) => patch({ timeEntity: v || undefined })} />}
      {o.kind === 'tv' && <EntityPick client={client} label="Kamerabild auf diesem Bildschirm" domain="camera" value={o.screenCamera} onChange={(v) => patch({ screenCamera: v || undefined })} />}
      {o.kind === 'car' && <>
        <h4>🚗 Auto Pro</h4>
        <EntityPick client={client} label="Ladestand" domain="sensor" value={(o.car || {}).soc} onChange={(v) => car('soc', v)} />
        <EntityPick client={client} label="Reichweite" domain="sensor" value={(o.car || {}).range} onChange={(v) => car('range', v)} />
        <EntityPick client={client} label="Lädt gerade" domain={['binary_sensor', 'switch']} value={(o.car || {}).charging} onChange={(v) => car('charging', v)} />
        <EntityPick client={client} label="Schloss" domain="lock" value={(o.car || {}).lock} onChange={(v) => car('lock', v)} />
        <EntityPick client={client} label="Klima" domain={['climate', 'switch']} value={(o.car || {}).climate} onChange={(v) => car('climate', v)} />
      </>}
      {o.kind === 'heatpump' && <>
        <h4>♨️ Wärme Pro</h4>
        {[['cop', 'COP'], ['flow', 'Vorlauf'], ['ret', 'Rücklauf'], ['dhw', 'Warmwasser'], ['outdoor', 'Außentemperatur'], ['power', 'Leistung']].map(([k, l]) => <EntityPick key={k} client={client} label={l} domain="sensor" value={(o.heat || {})[k]} onChange={(v) => heat(k, v)} />)}
      </>}
    </>
  );
}

export const round = (v) => Math.round(v * 1000) / 1000;
