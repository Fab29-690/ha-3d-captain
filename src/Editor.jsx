// Floor plan editor, laid out like the original: tool bar with menus on top, plan in the middle
// (3D beside it on request), properties at the bottom.
import { backdrop } from './backdrop.js';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { straightenPoints, FURNITURE, DEVICE_KINDS, OPENING_KINDS, GARDEN_KINDS, ROOF_TYPES, uid, clone, stripEntities, deriveWalls, nearestWall, pointInPoly, polyArea, polyLabelPoint, rectPts, bounds, sortedFloors, emptyPlan, distToSeg } from './model.js';
import { order } from './Furniture.js';
import { STYLES, styleByKey } from './styles.js';
import { ROOF_SHAPES, partFrame } from './roof3d.js';
import View3D from './View3D.jsx';
import WallView from './WallView.jsx';
import { importFile, IMPORT_FORMATS } from './importers.js';
import { hintFor, conePath, Opening, Library, EntityPick, Num, Props, ROOM_SETS, round, MATERIALS, LookSettings, DesignPick } from './editorParts.jsx';
import { GlassWalls, StyleEditor } from './layout.jsx';

const DEG = 180 / Math.PI;
const LISTS = { room: 'rooms', opening: 'openings', device: 'devices', furniture: 'furniture', garden: 'garden', wall: 'walls', roof: 'roofParts', dormer: 'dormers', rwin: 'roofWindows', void: 'voids' };
const BUILD = [
  ['rect', '▭ Raum (Rechteck)'], ['poly', '⬠ Raum (freie Form)'], ['lengths', '📐 Raum nach Wandlängen …'], ['wall', '▏ Freistehende Wand'],
  ['-'], ['opening:door', '🚪 Tür'], ['opening:double', '🚪 Doppeltür'], ['opening:front', '🚪 Haustür'], ['opening:front_side', '🚪 Haustür mit Seitenteil'], ['opening:slide', '🚪 Schiebe-/Terrassentür'], ['opening:liftslide', '🚪 Hebeschiebetür'], ['opening:garage', '🚗 Garagentor'], ['opening:opening', '⬜ Durchgang'],
  ['-'], ['opening:window', '🪟 Fenster'], ['opening:slidewin', '🪟 Schiebefenster'], ['opening:tophung', '🪟 Klappfenster (oben angeschlagen)'], ['opening:wide', '🪟 Fensterband'], ['opening:glasswall', '🪟 Glaswand'], ['opening:lightwell', '🪟 Kellerfenster mit Lichtschacht'],
  ['-'], ['stairs', '🪜 Treppe'], ['void', '⬚ Deckenöffnung'],
  ['-'], ['roof', '🏠 Dachteil'], ['cross', '🏠 Zwerchgiebel'], ['dormer', '🏠 Gaube'], ['rwin', '🪟 Dachfenster'],
];
const OUTSIDE = [['lawn', '🌱 Rasen'], ['terrace', '🟫 Terrasse'], ['path', '▫ Weg'], ['driveway', '⬛ Einfahrt'], ['bed', '🌷 Beet'], ['wild', '🌾 Wildfläche'], ['pool', '🏊 Pool eckig'], ['pool_round', '◯ Pool rund'], ['pool_oval', '⬭ Pool oval'], ['pool_free', '✎ Pool freie Form'], ['hedge', '🌳 Hecke'], ['fence', '🚧 Zaun'], ['mound', '⛰ Hügel / Böschung'], ['balcony', '▭ Balkon'], ['furn:pergola', '⛱ Pergola'], ['-'], ['lib:Außen', '🌲 Bäume, Möbel & Carport …']];

function ShiftFloor({ onShift }) {
  const [x, setX] = useState(''), [y, setY] = useState('');
  return (
    <div className="np-grid3 fx-shift"><label>Etage verschieben X (m)<input type="number" step="0.05" value={x} onChange={(e) => setX(e.target.value)} /></label><label>Y (m)<input type="number" step="0.05" value={y} onChange={(e) => setY(e.target.value)} /></label>
      <button onClick={() => { onShift(parseFloat(x) || 0, parseFloat(y) || 0); setX(''); setY(''); }}>↔ Verschieben</button></div>
  );
}

// look: settings and style of the tablet view, null when the panel shows the designs
export default function Editor({ look, doc, setDoc, client, onClose, toast, store, onArrange, perf, onPerf }) {
  const plan = doc.plans.find((p) => p.id === doc.activePlan) || doc.plans[0];
  const floors = sortedFloors(plan);
  const [floorId, setFloorId] = useState(floors[0] && floors[0].id);
  const floor = plan.floors.find((f) => f.id === floorId) || floors[0];
  useEffect(() => { if (!plan.floors.find((f) => f.id === floorId)) setFloorId(floors[0] && floors[0].id); }, [plan.id, plan.floors.length]);
  const [tool, setTool] = useState('select');
  const [sub, setSub] = useState({ opening: 'door', device: 'light', furniture: 'sofa', garden: 'lawn', block: null });
  const [sel, setSelRaw] = useState([]);
  const [view, setViewT] = useState({ s: 48, ox: 80, oy: 80 });
  const [draft, setDraft] = useState(null);
  const [preview, setPreview] = useState(true);
  const [lib, setLib] = useState(null);
  const [menu, setMenu] = useState(null);
  const [ctx, setCtx] = useState(null);
  const [bottomTab, setBottomTab] = useState('floor');
  const [wallView, setWallView] = useState(null);
  const [showAll, setShowAll] = useState(false);
  // small screens: the tool rows fold away so the drawing area gets the room (starts folded on phones)
  const [toolsOpen, setToolsOpen] = useState(() => !(typeof window !== 'undefined' && window.innerWidth < 600));
  const [lengthsDlg, setLengthsDlg] = useState(false);
  const [cursor, setCursor] = useState(null);
  const [cardYaml, setCardYaml] = useState(null);
  const [impAsFloor, setImpAsFloor] = useState(false);
  const [impNotes, setImpNotes] = useState(null);
  const [armDel, setArmDel] = useState(false);
  const svgRef = useRef(null);
  const past = useRef([]), future = useRef([]);
  const dragRef = useRef(null);
  const pointers = useRef(new Map());
  // Space held: dragging always pans the plan, never moves the room or furniture under the pointer
  const spaceRef = useRef(false);
  const [spacePan, setSpacePan] = useState(false);
  useEffect(() => {
    const typing = (e) => ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName) || e.target.isContentEditable;
    const down = (e) => { if (e.code === 'Space' && !typing(e)) { e.preventDefault(); if (!spaceRef.current) { spaceRef.current = true; setSpacePan(true); } } };
    const up = (e) => { if (e.code === 'Space') { spaceRef.current = false; setSpacePan(false); } };
    const blur = () => { spaceRef.current = false; setSpacePan(false); };
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, []);
  const onSpacePanDown = (e) => {
    if (!spaceRef.current || e.button !== 0) return;
    e.stopPropagation(); e.preventDefault();
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    svgRef.current.setPointerCapture(e.pointerId);
    dragRef.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, view };
  };
  const settings = doc.settings;
  const snap = settings.editorSnap !== false;
  const units = settings.units || 'm';
  const locked = !!plan.locked;
  const roofTools = ['roof', 'cross', 'dormer', 'rwin'];
  const showRoof = roofTools.includes(tool) || settings.editorRoof === true || (sel[0] && ['roof', 'dormer', 'rwin'].includes(sel[0].type));
  const setSel = (s) => setSelRaw(Array.isArray(s) ? s : s ? [s] : []);
  const primary = sel[0] || null;

  // ---------------------------------------------------------------- mutations
  const replacePlan = useCallback((np) => setDoc((d) => ({ ...d, plans: d.plans.map((p) => (p.id === np.id ? np : p)) })), [setDoc]);
  const snapshot = () => { past.current.push(clone(plan)); if (past.current.length > 150) past.current.shift(); future.current = []; };
  const update = (fn, history = true, force = false) => {
    if (locked && !force) { toast('Der Grundriss ist gesperrt – unter ⚙ entsperren.'); return; }
    if (history) snapshot();
    const np = clone(plan); fn(np); replacePlan(np);
  };
  const undo = () => { const p = past.current.pop(); if (!p) return; future.current.push(clone(plan)); replacePlan(p); };
  const redo = () => { const p = future.current.pop(); if (!p) return; past.current.push(clone(plan)); replacePlan(p); };
  const setSetting = (k, v) => setDoc((d) => ({ ...d, settings: { ...d.settings, [k]: v } }));

  const walls = useMemo(() => (floor ? deriveWalls(plan, floor.id) : []), [plan, floor && floor.id]);
  const onFloor = (list) => (list || []).filter((x) => x.floorId === (floor && floor.id));
  const below = useMemo(() => { const i = floors.findIndex((f) => f.id === (floor && floor.id)); return i > 0 ? floors[i - 1] : null; }, [floors, floor]);
  const topFloor = floors[floors.length - 1];
  const roofFloorId = (part) => part.floorId || (topFloor && topFloor.id);

  // ---------------------------------------------------------------- coordinates & snapping
  const toWorld = (e) => { const r = svgRef.current.getBoundingClientRect(); return [(e.clientX - r.left - view.ox) / view.s, (e.clientY - r.top - view.oy) / view.s]; };
  const snapPt = (p, opts = {}) => {
    if (!snap) return p;
    let best = null, bd = 0.22;
    if (!opts.noVertex) for (const r of onFloor(plan.rooms)) for (const v of r.points) {
      if (opts.skip && opts.skip === v) continue;
      const d = Math.hypot(v[0] - p[0], v[1] - p[1]); if (d < bd) { bd = d; best = [v[0], v[1]]; }
    }
    if (best) return best;
    const g = opts.grid || 0.05;
    return [Math.round(p[0] / g) * g, Math.round(p[1] / g) * g].map((v) => Math.round(v * 1000) / 1000);
  };
  const fit = (all) => {
    const pts = [...plan.rooms.filter((r) => all || r.floorId === floor.id).flatMap((r) => r.points), ...((all || floor.level === floors[0].level) ? plan.garden.flatMap((g) => g.points) : [])];
    const b = bounds(pts.length ? pts : [[0, 0], [10, 8]]);
    const el = svgRef.current; if (!el) return;
    const w = el.clientWidth, h = el.clientHeight;
    const s = Math.min((w - 80) / Math.max(2, b.maxX - b.minX), (h - 80) / Math.max(2, b.maxY - b.minY));
    setViewT({ s, ox: w / 2 - ((b.minX + b.maxX) / 2) * s, oy: h / 2 - ((b.minY + b.maxY) / 2) * s });
  };
  // fit again once the layout has settled (phones, folded tools) – the first measure can be too early
  useEffect(() => { const a = setTimeout(() => fit(false), 30), b = setTimeout(() => fit(false), 350); return () => { clearTimeout(a); clearTimeout(b); }; }, [plan.id, floorId, wallView, toolsOpen]);
  const fmtLen = (m) => (units === 'ft' ? (() => { const inch = Math.round(m * 39.3701); return Math.floor(inch / 12) + '′ ' + (inch % 12) + '″'; })() : m.toFixed(2) + ' m');
  const fmtArea = (a) => (units === 'ft' ? Math.round(a * 10.7639) + ' ft²' : a.toFixed(1) + ' m²');

  // ---------------------------------------------------------------- selection helpers
  const objOf = (s) => (s && s.type === 'dwall' ? walls.find((w) => w.id === s.id) : s && (plan[LISTS[s.type]] || []).find((x) => x.id === s.id));
  const selObj = objOf(primary);
  const isSel = (id) => sel.some((x) => x.id === id);
  const pick = (e, type, id) => { if (e.shiftKey) setSelRaw((cur) => (cur.some((x) => x.id === id) ? cur.filter((x) => x.id !== id) : [...cur, { type, id }])); else if (!isSel(id)) setSel({ type, id }); };
  const removeSel = () => {
    if (!sel.length) return;
    const ids = new Set(sel.map((x) => x.id));
    update((p) => { for (const k of Object.values(LISTS)) if (Array.isArray(p[k])) p[k] = p[k].filter((x) => !ids.has(x.id) || x.fixed); });
    setSel([]);
  };
  const duplicateSel = () => {
    const made = [];
    update((p) => {
      for (const s of sel) {
        if (s.type === 'dwall') continue;
        const o = (p[LISTS[s.type]] || []).find((x) => x.id === s.id); if (!o) continue;
        const n = clone(o); n.id = uid(s.type); delete n.fixed;
        if (n.points) n.points = n.points.map(([x, y]) => [x + 0.5, y + 0.5]); else if (n.a) { n.a = [n.a[0] + 0.5, n.a[1] + 0.5]; n.b = [n.b[0] + 0.5, n.b[1] + 0.5]; } else { n.x += 0.4; n.y += 0.4; }
        if (n.name) n.name += ' (Kopie)';
        p[LISTS[s.type]].push(n); made.push({ type: s.type, id: n.id });
      }
    });
    setSel(made);
  };
  const rotateSel = () => update((p) => { for (const s of sel) { const o = (p[LISTS[s.type]] || []).find((x) => x.id === s.id); if (o && 'rot' in o || (o && (s.type === 'furniture' || s.type === 'roof'))) o.rot = ((o.rot || 0) + Math.PI / 2) % (Math.PI * 2); } });
  const fixSel = () => update((p) => { const v = !(selObj && selObj.fixed); for (const s of sel) { const o = (p[LISTS[s.type]] || []).find((x) => x.id === s.id); if (o) o.fixed = v; } });
  const patchSel = (patch, history = true) => {
    if (!primary || primary.type === 'dwall') return;
    update((p) => { const o = p[LISTS[primary.type]].find((x) => x.id === primary.id); if (o) { Object.assign(o, patch); for (const k in patch) if (patch[k] === undefined) delete o[k]; } }, history);
  };
  const saveBlock = () => {
    const items = sel.filter((s) => s.type === 'furniture').map((s) => plan.furniture.find((f) => f.id === s.id)).filter(Boolean);
    if (!items.length) { toast('Für einen Block mindestens ein Möbelstück auswählen (Shift+Klick für mehrere).'); return; }
    const cx = items.reduce((a, f) => a + f.x, 0) / items.length, cy = items.reduce((a, f) => a + f.y, 0) / items.length;
    const name = 'Block ' + ((doc.blocks || []).length + 1);
    setDoc((d) => ({ ...d, blocks: [...(d.blocks || []), { id: uid('blk'), name, items: items.map(({ id, floorId, x, y, fixed, ...rest }) => ({ ...rest, dx: round(x - cx), dy: round(y - cy) })) }] }));
    toast('„' + name + '“ gespeichert – zu finden unter Möbel → Meine Blöcke.');
  };
  const insertRoomSet = (name) => {
    const room = primary && primary.type === 'room' && plan.rooms.find((r) => r.id === primary.id);
    if (!room) { toast('Erst einen Raum auswählen.'); return; }
    const b = bounds(room.points); let n = 0;
    update((p) => {
      for (const [kind, rx, ry, rot] of ROOM_SETS[name] || []) {
        const def = FURNITURE[kind]; if (!def) continue;
        const x = b.minX + rx * (b.maxX - b.minX), y = b.minY + ry * (b.maxY - b.minY);
        if (!pointInPoly([x, y], room.points)) continue;
        p.furniture.push({ id: uid('f'), floorId: room.floorId, kind, x: round(x), y: round(y), rot, w: def.w, d: def.d, h: def.h, entity: '' }); n++;
      }
    });
    toast(n + ' Möbel aus dem Raumset „' + name + '“ eingefügt.');
  };

  // ---------------------------------------------------------------- keyboard
  useEffect(() => {
    const h = (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); redo(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'd') { e.preventDefault(); duplicateSel(); return; }
      if ((e.ctrlKey || e.metaKey) && k === 'a') { e.preventDefault(); setSel([...onFloor(plan.rooms).map((r) => ({ type: 'room', id: r.id })), ...onFloor(plan.furniture).map((f) => ({ type: 'furniture', id: f.id }))]); return; }
      if (k === 'delete' || k === 'backspace') { removeSel(); return; }
      if (k === 'escape') { setDraft(null); setSel([]); setTool('select'); setMenu(null); setCtx(null); return; }
      if (k === 'enter' && draft && draft.type === 'poly') { finishPoly(); return; }
      if (k === 'r' && sel.length) { rotateSel(); return; }
      const arrows = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
      if (arrows[k] && sel.length && !sel.some((s) => s.type === 'dwall')) { e.preventDefault(); const st = e.shiftKey ? 0.5 : 0.05; nudge(arrows[k][0] * st, arrows[k][1] * st); return; }
      const map = { v: 'select', r: 'rect', p: 'poly' };
      if (map[k] && !e.ctrlKey && !e.metaKey) setTool(map[k]);
    };
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  });

  // ---------------------------------------------------------------- pointer handling
  const roofPartAt = (p) => (plan.roofParts || []).find((rp) => { const [u, v] = partFrame(rp).toLocal(p[0], p[1]); return Math.abs(u) <= rp.w / 2 + (rp.overhang ?? 0.5) && Math.abs(v) <= rp.d / 2 + (rp.overhang ?? 0.5); });
  const onBgDown = (e) => {
    if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
    setCtx(null); setMenu(null);
    const p = toWorld(e);
    pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    svgRef.current.setPointerCapture(e.pointerId);
    if (pointers.current.size === 2) { dragRef.current = { kind: 'pinch', start: [...pointers.current.values()], view }; return; }
    if (e.button === 1 || e.button === 2 || (tool === 'select' && e.button === 0)) {
      if (tool === 'select' && !e.shiftKey) setSel([]);
      dragRef.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, view };
      return;
    }
    if (locked) { toast('Der Grundriss ist gesperrt – unter ⚙ entsperren.'); return; }
    const sp = snapPt(p);
    if (['rect', 'wall', 'garden', 'void', 'roof'].includes(tool)) { setDraft({ type: tool, a: sp, b: sp }); dragRef.current = { kind: 'draft' }; return; }
    if (tool === 'poly') {
      if (draft && draft.type === 'poly') {
        const f0 = draft.pts[0];
        if (draft.pts.length >= 3 && Math.hypot(f0[0] - sp[0], f0[1] - sp[1]) < 0.25) { finishPoly(); return; }
        setDraft((d) => (d && d.type === 'poly' ? { ...d, pts: [...d.pts, sp] } : d));
      } else setDraft({ type: 'poly', pts: [sp] });
      return;
    }
    if (tool === 'opening') {
      const nw = nearestWall(p, walls, 0.6);
      if (!nw) { toast('Türen und Fenster gehören auf eine Wand – näher an eine Wand klicken.'); return; }
      const k = OPENING_KINDS[sub.opening];
      const o = { id: uid('o'), floorId: floor.id, kind: sub.opening, x: round(nw.q[0]), y: round(nw.q[1]), angle: nw.angle, width: k.w, height: sub.opening === 'glasswall' ? Math.min(k.h, floor.height || 2.6) : k.h, sill: k.sill, entity: '', cover: '', lock: '', hinge: 'left' };
      update((pl) => pl.openings.push(o)); setSel({ type: 'opening', id: o.id }); return;
    }
    if (tool === 'device') {
      const d = { id: uid('d'), floorId: floor.id, kind: sub.device, entity: '', x: round(sp[0]), y: round(sp[1]) };
      Object.assign(d, { strip: { len: 1.5, angle: 0, z: 0.3 }, camera: { angle: 0, z: 2.3, fov: 90 }, switch: { z: 1.1 }, media: { z: 0.3 }, sensor: { z: 1.5 }, vacuum: { z: 0 }, button: { z: 1.4 } }[sub.device] || {});
      update((pl) => pl.devices.push(d)); setSel({ type: 'device', id: d.id }); return;
    }
    if (tool === 'furniture' || tool === 'stairs') {
      if (tool === 'furniture' && sub.block) {
        const blk = (doc.blocks || []).find((b) => b.id === sub.block); if (!blk) return;
        const made = [];
        update((pl) => { for (const it of blk.items) { const { dx, dy, ...rest } = it; const f = { ...rest, id: uid('f'), floorId: floor.id, x: round(sp[0] + dx), y: round(sp[1] + dy) }; pl.furniture.push(f); made.push({ type: 'furniture', id: f.id }); } });
        setSel(made); return;
      }
      const kind = tool === 'stairs' ? 'stairs' : sub.furniture;
      const def = FURNITURE[kind];
      const f = { id: uid('f'), floorId: floor.id, kind, x: round(sp[0]), y: round(sp[1]), rot: 0, w: def.w, d: def.d, h: kind === 'stairs' ? (floor.height || 2.6) + 0.2 : def.h, entity: '', ...(def.tilt ? { tilt: def.tilt } : {}) };
      update((pl) => pl.furniture.push(f)); setSel({ type: 'furniture', id: f.id }); return;
    }
    if (tool === 'dormer' || tool === 'rwin') {
      const part = roofPartAt(p);
      if (!part && !(plan.roofParts || []).length && plan.roof.type === 'none') { toast('Erst ein Dach anlegen (Bauen → Dachteil).'); return; }
      const o = tool === 'dormer' ? { id: uid('dm'), partId: part ? part.id : undefined, x: round(p[0]), y: round(p[1]), w: 1.6, depth: 2.2, h: 1.4, kind: 'gable' } : { id: uid('rw'), partId: part ? part.id : undefined, x: round(p[0]), y: round(p[1]), w: 0.8, h: 1.2, entity: '', cover: '' };
      update((pl) => pl[tool === 'dormer' ? 'dormers' : 'roofWindows'].push(o)); setSel({ type: tool, id: o.id }); return;
    }
    if (tool === 'cross') {
      const part = roofPartAt(p);
      if (!part) { toast('Auf ein bestehendes Dachteil klicken – der Zwerchgiebel steht quer dazu.'); return; }
      const [u] = partFrame(part).toLocal(p[0], p[1]);
      const at = partFrame(part).toWorld(u, 0);
      const o = { id: uid('roof'), type: 'gable', x: round(at[0]), y: round(at[1]), w: part.d + 1, d: Math.min(part.w * 0.4, 4), rot: (part.rot || 0) + Math.PI / 2, pitch: part.pitch ?? 35, overhang: part.overhang ?? 0.5, floorId: part.floorId, base: -0.3 };
      update((pl) => pl.roofParts.push(o)); setSel({ type: 'roof', id: o.id }); setTool('select'); return;
    }
  };
  const startItemDrag = (e, type, id, extra = {}) => {
    if (tool !== 'select') return;
    e.stopPropagation();
    if (e.button === 2) return;
    svgRef.current.setPointerCapture(e.pointerId);
    pick(e, type, id);
    if (type === 'dwall') return;
    const p = toWorld(e);
    const group = (isSel(id) ? sel : [{ type, id }]).filter((s) => s.type !== 'dwall');
    const origs = group.map((s) => ({ s, o: clone((plan[LISTS[s.type]] || []).find((x) => x.id === s.id)) })).filter((x) => x.o);
    dragRef.current = { kind: 'item', type, id, start: p, origs, snapped: false, ...extra };
  };
  const onCtx = (e, type, id) => { e.preventDefault(); e.stopPropagation(); if (!isSel(id)) setSel({ type, id }); const r = svgRef.current.getBoundingClientRect(); setCtx({ x: e.clientX - r.left, y: e.clientY - r.top, type }); };
  const onMove = (e) => {
    const p = toWorld(e);
    setCursor(p);
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, [e.clientX, e.clientY]);
    const dr = dragRef.current;
    if (!dr) { if (draft && draft.type === 'poly') { const h = snapPt(p); setDraft((d) => (d && d.type === 'poly' ? { ...d, hover: h } : d)); } return; }
    if (dr.kind === 'pinch' && pointers.current.size === 2) {
      const [a0, b0] = dr.start, [a1, b1] = [...pointers.current.values()];
      const k = Math.hypot(a1[0] - b1[0], a1[1] - b1[1]) / Math.hypot(a0[0] - b0[0], a0[1] - b0[1]); const r = svgRef.current.getBoundingClientRect();
      const cx = (a0[0] + b0[0]) / 2 - r.left, cy = (a0[1] + b0[1]) / 2 - r.top;
      const s = Math.max(8, Math.min(400, dr.view.s * k));
      setViewT({ s, ox: cx - (cx - dr.view.ox) * (s / dr.view.s) + ((a1[0] + b1[0]) / 2 - (a0[0] + b0[0]) / 2), oy: cy - (cy - dr.view.oy) * (s / dr.view.s) + ((a1[1] + b1[1]) / 2 - (a0[1] + b0[1]) / 2) });
      return;
    }
    if (dr.kind === 'pan') { setViewT({ ...dr.view, ox: dr.view.ox + e.clientX - dr.sx, oy: dr.view.oy + e.clientY - dr.sy }); return; }
    if (dr.kind === 'draft') { setDraft((d) => d && { ...d, b: snapPt(p) }); return; }
    if (dr.kind === 'item') {
      const dx = p[0] - dr.start[0], dy = p[1] - dr.start[1];
      if (!dr.snapped) { if (Math.hypot(dx, dy) * view.s < 4) return; if (locked) return; snapshot(); dr.snapped = true; }
      update((pl) => {
        for (const { s, o: orig } of dr.origs) {
          const o = pl[LISTS[s.type]].find((x) => x.id === s.id); if (!o || o.fixed) continue;
          if (dr.vertex != null && s.id === dr.id) { o.points[dr.vertex] = snapPt([orig.points[dr.vertex][0] + dx, orig.points[dr.vertex][1] + dy], { skip: o.points[dr.vertex] }); continue; }
          if (dr.rotate && s.id === dr.id) { o.rot = Math.round(Math.atan2(p[1] - o.y, p[0] - o.x) / (Math.PI / 12)) * (Math.PI / 12) + Math.PI / 2; continue; }
          if (o.points) {
            const [sx, sy] = snapPt([orig.points[0][0] + dx, orig.points[0][1] + dy], { noVertex: s.type !== 'room' });
            const ox = sx - orig.points[0][0], oy = sy - orig.points[0][1];
            o.points = orig.points.map(([x, y]) => [round(x + ox), round(y + oy)]);
          } else if (o.a && o.b) {
            o.a = [round(orig.a[0] + dx), round(orig.a[1] + dy)]; o.b = [round(orig.b[0] + dx), round(orig.b[1] + dy)];
          } else if (s.type === 'opening') {
            const nw = nearestWall([orig.x + dx, orig.y + dy], deriveWalls(pl, o.floorId), 0.8);
            if (nw) { o.x = round(nw.q[0]); o.y = round(nw.q[1]); o.angle = nw.angle; }
          } else {
            const [nx, ny] = snapPt([orig.x + dx, orig.y + dy], { noVertex: true, grid: 0.05 });
            o.x = round(nx); o.y = round(ny);
          }
        }
      }, false);
    }
  };
  const onUp = (e) => {
    pointers.current.delete(e.pointerId);
    const dr = dragRef.current; dragRef.current = null;
    if (!(dr && dr.kind === 'draft' && draft)) return;
    const { a, b, type } = draft; setDraft(null);
    const big = Math.abs(b[0] - a[0]) >= 0.3 && Math.abs(b[1] - a[1]) >= 0.3;
    if (type === 'wall') { if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.2) { const w = { id: uid('w'), floorId: floor.id, a, b, thickness: 0.1 }; update((p) => p.walls.push(w)); setSel({ type: 'wall', id: w.id }); } return; }
    if (type === 'garden' && ['hedge', 'fence'].includes(sub.garden)) { if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.3) { const g = { id: uid('g'), floorId: floor.id, kind: sub.garden, points: [a, b] }; update((p) => p.garden.push(g)); setSel({ type: 'garden', id: g.id }); } return; }
    if (!big) return;
    if (type === 'garden' && /^pool_(round|oval)$/.test(sub.garden)) {
      const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2; let rx = Math.abs(b[0] - a[0]) / 2, ry = Math.abs(b[1] - a[1]) / 2;
      if (sub.garden === 'pool_round') rx = ry = Math.max(rx, ry);
      if (rx < 0.3) return;
      const pts = Array.from({ length: 28 }, (_, i) => [round(cx + rx * Math.cos((i / 28) * Math.PI * 2)), round(cy + ry * Math.sin((i / 28) * Math.PI * 2))]);
      const g = { id: uid('g'), floorId: floor.id, kind: 'pool', points: pts }; update((p) => p.garden.push(g)); setSel({ type: 'garden', id: g.id }); return;
    }
    if (type === 'garden') { const g = { id: uid('g'), floorId: floor.id, kind: sub.garden, points: rectPts(a[0], a[1], b[0], b[1]) }; update((p) => p.garden.push(g)); setSel({ type: 'garden', id: g.id }); return; }
    if (type === 'void') { const v = { id: uid('void'), floorId: floor.id, points: rectPts(a[0], a[1], b[0], b[1]) }; update((p) => p.voids.push(v)); setSel({ type: 'void', id: v.id }); return; }
    if (type === 'roof') {
      const w = Math.abs(b[0] - a[0]), d = Math.abs(b[1] - a[1]);
      const part = { id: uid('roof'), type: 'gable', x: round((a[0] + b[0]) / 2), y: round((a[1] + b[1]) / 2), w: round(Math.max(w, d)), d: round(Math.min(w, d)), rot: w >= d ? 0 : Math.PI / 2, pitch: 35, overhang: 0.4, floorId: floor.id };
      update((p) => { if (!p.roofParts.length && p.roof.type !== 'none') p.roof = { ...p.roof, type: 'none' }; p.roofParts.push(part); });
      setSel({ type: 'roof', id: part.id }); return;
    }
    const r = { id: uid('room'), floorId: floor.id, name: 'Raum ' + (plan.rooms.length + 1), area: null, points: rectPts(a[0], a[1], b[0], b[1]), floorMat: 'wood' };
    update((p) => p.rooms.push(r)); setSel({ type: 'room', id: r.id }); setTool('select');
  };
  const finishPoly = () => {
    if (!draft || draft.pts.length < 3) { setDraft(null); return; }
    let pts = draft.pts; if (polyArea(pts) < 0) pts = [...pts].reverse();
    if (sub.gardenFree) { const g = { id: uid('g'), floorId: floor.id, kind: sub.garden, points: pts }; update((p) => p.garden.push(g)); setDraft(null); setSel({ type: 'garden', id: g.id }); setTool('select'); setSub({ ...sub, gardenFree: false }); return; }
    const r = { id: uid('room'), floorId: floor.id, name: 'Raum ' + (plan.rooms.length + 1), area: null, points: pts, floorMat: 'wood' };
    update((p) => p.rooms.push(r)); setDraft(null); setSel({ type: 'room', id: r.id }); setTool('select');
  };
  useEffect(() => {
    const el = svgRef.current; if (!el) return;
    const h = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect(); const mx = e.clientX - r.left, my = e.clientY - r.top;
      const s = Math.max(8, Math.min(400, view.s * Math.exp(-e.deltaY * 0.0015)));
      setViewT({ s, ox: mx - (mx - view.ox) * (s / view.s), oy: my - (my - view.oy) * (s / view.s) });
    };
    el.addEventListener('wheel', h, { passive: false }); return () => el.removeEventListener('wheel', h);
  });

  // room from wall lengths: "4.5 3.2 4.5 3.2", optional turn per wall as "3@135"
  const roomFromLengths = (text) => {
    const tokens = text.split(/[\s;]+/).map((t) => t.trim()).filter(Boolean);
    let x = 0, y = 0, heading = 0; const pts = [[0, 0]];
    for (const t of tokens) {
      const [lenS, angS] = t.replace(',', '.').split('@');
      const len = parseFloat(lenS); if (!(len > 0)) continue;
      x += Math.cos(heading) * len; y += Math.sin(heading) * len; pts.push([round(x), round(y)]);
      heading += ((angS ? 180 - parseFloat(angS) : 90) * Math.PI) / 180;
    }
    if (pts.length > 2 && Math.hypot(pts[pts.length - 1][0], pts[pts.length - 1][1]) < 0.05) pts.pop();
    if (pts.length < 3) { toast('Mindestens drei Wandlängen eingeben.'); return; }
    const el = svgRef.current; const cx = el ? (el.clientWidth / 2 - view.ox) / view.s : 0, cy = el ? (el.clientHeight / 2 - view.oy) / view.s : 0;
    const b = bounds(pts); const off = [round(cx - (b.minX + b.maxX) / 2), round(cy - (b.minY + b.maxY) / 2)];
    let pp = pts.map(([px, py]) => [round(px + off[0]), round(py + off[1])]); if (polyArea(pp) < 0) pp = pp.reverse();
    const r = { id: uid('room'), floorId: floor.id, name: 'Raum ' + (plan.rooms.length + 1), area: null, points: pp, floorMat: 'wood' };
    update((p) => p.rooms.push(r)); setSel({ type: 'room', id: r.id }); setLengthsDlg(false);
    const last = pts[pts.length - 1]; if (Math.hypot(last[0], last[1]) > 0.05) toast('Hinweis: Der Umriss schließt nicht genau (' + Math.hypot(last[0], last[1]).toFixed(2) + ' m Lücke) – letzte Ecke wurde verbunden.');
  };

  // ---------------------------------------------------------------- HA helpers
  const areaName = (id) => (client.areas.find((a) => a.area_id === id) || {}).name || id;
  const placeFromArea = (room) => {
    if (!room.area) { toast('Erst eine HA-Area zuordnen.'); return; }
    const ents = client.entitiesOfArea(room.area);
    const used = new Set([...plan.devices, ...plan.furniture].map((d) => d.entity).concat(plan.openings.flatMap((o) => [o.entity, o.cover, o.lock])));
    const b = bounds(room.points); const c = polyLabelPoint(room.points);
    let n = 0;
    update((p) => {
      const free = (eid) => !used.has(eid);
      const lights = ents.filter((e) => e.startsWith('light.') && free(e));
      lights.forEach((eid, i) => {
        const cols = Math.ceil(Math.sqrt(lights.length)), rows = Math.ceil(lights.length / cols);
        const x = b.minX + (b.maxX - b.minX) * ((i % cols) + 0.5) / cols, y = b.minY + (b.maxY - b.minY) * (Math.floor(i / cols) + 0.5) / rows;
        const pt = pointInPoly([x, y], room.points) ? [x, y] : c;
        p.devices.push({ id: uid('d'), floorId: room.floorId, kind: 'light', entity: eid, x: round(pt[0]), y: round(pt[1]) }); n++;
      });
      const roomOpenings = p.openings.filter((o) => o.floorId === room.floorId && room.points.some((pt, i) => distToSeg([o.x, o.y], pt, room.points[(i + 1) % room.points.length]).d < 0.2));
      for (const eid of ents.filter((e) => e.startsWith('cover.') && free(e))) { const w = roomOpenings.find((o) => !o.cover && ['window', 'wide', 'slide', 'garage', 'glasswall'].includes(o.kind)); if (w) { w.cover = eid; n++; } }
      for (const eid of ents.filter((e) => e.startsWith('binary_sensor.') && free(e))) {
        const dc = client.states[eid] && client.states[eid].attributes.device_class;
        if (dc === 'window') { const w = roomOpenings.find((o) => !o.entity && ['window', 'wide'].includes(o.kind)); if (w) { w.entity = eid; n++; } }
        if (dc === 'door' || dc === 'garage_door') { const w = roomOpenings.find((o) => !o.entity && ['door', 'front', 'front_side', 'double', 'slide', 'garage'].includes(o.kind)); if (w) { w.entity = eid; n++; } }
      }
      for (const eid of ents.filter((e) => e.startsWith('lock.') && free(e))) { const w = roomOpenings.find((o) => !o.lock && ['front', 'front_side', 'door'].includes(o.kind)); if (w) { w.lock = eid; n++; } }
      let k = 0;
      const put = (kind, eid, extra = {}) => { const x = c[0] - 0.6 + (k % 4) * 0.4, y = c[1] + 0.6 + Math.floor(k / 4) * 0.4; k++; p.devices.push({ id: uid('d'), floorId: room.floorId, kind, entity: eid, x: round(x), y: round(y), ...extra }); n++; };
      for (const eid of ents.filter((e) => e.startsWith('camera.') && free(e))) put('camera', eid, { z: 2.3, angle: 0, fov: 90 });
      for (const eid of ents.filter((e) => e.startsWith('vacuum.') && free(e))) put('vacuum', eid, { z: 0 });
      for (const eid of ents.filter((e) => e.startsWith('media_player.') && free(e))) put('media', eid, { z: 0.3 });
      for (const eid of ents.filter((e) => e.startsWith('switch.') && free(e))) put('switch', eid, { z: 1.1 });
    });
    toast(n ? n + ' Geräte platziert bzw. zugeordnet.' : 'Keine neuen Geräte in dieser Area gefunden.');
  };
  const createFromHA = () => {
    const haFloors = [...client.floors].sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
    let made = 0;
    update((p) => {
      const fmap = {};
      for (const hf of haFloors) {
        let f = p.floors.find((x) => x.haFloor === hf.floor_id || x.name === hf.name);
        if (!f) { const lvl = hf.level ?? p.floors.length; f = { id: uid('floor'), name: hf.name, level: lvl, elevation: lvl * 3, height: 2.6, haFloor: hf.floor_id }; p.floors.push(f); made++; } else f.haFloor = hf.floor_id;
        fmap[hf.floor_id] = f.id;
      }
      const firstFloor = sortedFloors(p)[0].id; const perFloor = {}, origin = {};
      // new rooms go to the origin of an empty floor, otherwise in a row below the rooms already there
      const originOf = (fid) => { if (!origin[fid]) { const pts = p.rooms.filter((r) => r.floorId === fid).flatMap((r) => r.points); const bb = pts.length ? bounds(pts) : null; origin[fid] = bb ? [bb.minX, bb.maxY + 1] : [0, 0]; } return origin[fid]; };
      for (const a of client.areas) {
        if (p.rooms.some((r) => r.area === a.area_id)) continue;
        const fid = fmap[a.floor_id] || firstFloor;
        const i = (perFloor[fid] = (perFloor[fid] || 0) + 1) - 1;
        const o = originOf(fid), x = o[0] + (i % 4) * 4.2, y = o[1] + Math.floor(i / 4) * 4.2;
        p.rooms.push({ id: uid('room'), floorId: fid, name: a.name, area: a.area_id, points: rectPts(x, y, x + 4, y + 4), floorMat: 'wood' }); made++;
      }
    });
    toast(made ? made + ' Etagen/Räume aus Home Assistant angelegt – jetzt an die richtige Stelle ziehen.' : 'Alle HA-Etagen und Areas sind schon im Plan.');
    if (made) setTimeout(() => fit(false), 60);
  };
  const cardForRoom = (room) => {
    const id = 'tpl_' + room.name.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '_').replace(/^_|_$/g, '');
    setDoc((d) => ({ ...d, templates: { ...(d.templates || {}), [id]: { name: room.name, config: { plan: plan.id, rooms: [room.id], room: room.id } } } }));
    setCardYaml({ id, name: room.name, yaml: 'type: custom:fab3d-card\ntemplate: ' + id + '\nheight: 420' });
  };

  // ---------------------------------------------------------------- floors & plans
  const toggleOpenWall = (w) => update((p) => {
    const open = !w.open;
    for (const { room, edge } of w.edges || []) {
      const r = p.rooms.find((x) => x.id === room); if (!r) continue;
      const set = new Set(r.noWalls || []); if (open) set.add(edge); else set.delete(edge);
      r.noWalls = [...set]; if (!r.noWalls.length) delete r.noWalls;
    }
  });
  // copy a whole floor on top (rooms, walls, doors, windows, furniture – without Home Assistant links)
  const duplicateFloor = () => {
    const top = floors[floors.length - 1];
    const nf = { id: uid('floor'), name: floor.name + ' (Kopie)', level: top.level + 1, elevation: top.elevation + (top.height || 2.6) + 0.3, height: floor.height || 2.6 };
    update((p) => {
      p.floors.push(nf);
      const rid = new Map();
      for (const r of p.rooms.filter((x) => x.floorId === floor.id)) { const n = stripEntities({ ...clone(r), id: uid('room'), floorId: nf.id, area: null, name: r.name }); delete n.temperatureEntity; delete n.humidityEntity; delete n.underfloorEntity; rid.set(r.id, n.id); p.rooms.push(n); }
      // every link to Home Assistant goes, wherever it sits (entity, media player, screen camera, power sensor, conditions …):
      // like NeonPlan 3.5.2, a copy must never keep a half link (a condition or a picture without its entity)
      const strip = (o) => stripEntities(clone(o));
      for (const k of ['walls', 'openings', 'furniture', 'voids']) for (const o of p[k].filter((x) => x.floorId === floor.id)) p[k].push({ ...strip(o), id: uid(k), floorId: nf.id });
    });
    setFloorId(nf.id); toast('Etage kopiert – ohne Home-Assistant-Verknüpfungen.');
  };
  const shiftFloor = (dx, dy) => {
    if (!dx && !dy) return;
    update((p) => {
      const mv = (o) => { if (o.points) o.points = o.points.map(([x, y]) => [round(x + dx), round(y + dy)]); if (o.a) { o.a = [round(o.a[0] + dx), round(o.a[1] + dy)]; o.b = [round(o.b[0] + dx), round(o.b[1] + dy)]; } if (typeof o.x === 'number') { o.x = round(o.x + dx); o.y = round(o.y + dy); } };
      for (const k of ['rooms', 'walls', 'openings', 'devices', 'furniture', 'garden', 'voids']) for (const o of p[k]) if (o.floorId === floor.id) mv(o);
    });
  };
  // rotate everything on this floor by 90° around its centre
  // a grid of recessed spots inside a room (about one per 2.5 m²)
  const placeSpots = (room) => {
    const b = bounds(room.points), w = b.maxX - b.minX, h = b.maxY - b.minY;
    const nx = Math.max(1, Math.round(w / 1.6)), ny = Math.max(1, Math.round(h / 1.6)); const made = [];
    update((p) => { for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = round(b.minX + (w * (i + 0.5)) / nx), y = round(b.minY + (h * (j + 0.5)) / ny); if (!pointInPoly([x, y], room.points)) continue; const d = { id: uid('d'), floorId: room.floorId, kind: 'light', lamp: 'spot', entity: '', x, y }; p.devices.push(d); made.push(d.id); } });
    toast(made.length + ' Spots gesetzt – Licht-Entität bei jedem Spot wählen oder alle markieren.');
  };
  const rotateFloor = () => update((p) => {
    const pts = p.rooms.filter((r) => r.floorId === floor.id).flatMap((r) => r.points); if (!pts.length) return;
    const b = bounds(pts), cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
    const rot = ([x, y]) => [round(cx - (y - cy)), round(cy + (x - cx))];
    for (const k of ['rooms', 'walls', 'openings', 'devices', 'furniture', 'garden', 'voids']) for (const o of p[k]) {
      if (o.floorId !== floor.id) continue;
      if (o.points) o.points = o.points.map(rot);
      if (o.a) { o.a = rot(o.a); o.b = rot(o.b); }
      if (typeof o.x === 'number') { [o.x, o.y] = rot([o.x, o.y]); if ('angle' in o) o.angle = (o.angle || 0) + Math.PI / 2; if ('rot' in o) o.rot = (o.rot || 0) + Math.PI / 2; }
    }
  });
  const moveFloorOrder = (dir) => update((p) => {
    const fs = [...p.floors].sort((a, b) => a.level - b.level); const i = fs.findIndex((f) => f.id === floor.id); const j = i + dir;
    if (j < 0 || j >= fs.length) return;
    const a = p.floors.find((f) => f.id === fs[i].id), b2 = p.floors.find((f) => f.id === fs[j].id);
    [a.level, b2.level] = [b2.level, a.level]; [a.elevation, b2.elevation] = [b2.elevation, a.elevation];
  });
  // close small gaps between neighbouring rooms by snapping nearby corners onto each other
  const closeGaps = () => update((p) => {
    const rs = p.rooms.filter((r) => r.floorId === floor.id); let n = 0;
    for (const r of rs) r.points = r.points.map((pt) => {
      for (const o of rs) if (o !== r) for (const q of o.points) { const d = Math.hypot(q[0] - pt[0], q[1] - pt[1]); if (d > 0.001 && d < 0.15) { n++; return [q[0], q[1]]; } }
      return pt;
    });
    toast(n ? n + ' Ecken zusammengeführt.' : 'Keine Lücken gefunden.');
  });
  const straightenFloor = () => update((p) => { for (const r of p.rooms) if (r.floorId === floor.id) r.points = straightenPoints(r.points); });
  const nudge = (dx, dy) => update((p) => {
    for (const s of sel) {
      const o = (p[LISTS[s.type]] || []).find((x) => x.id === s.id); if (!o || o.fixed) continue;
      if (o.points) o.points = o.points.map(([x, y]) => [round(x + dx), round(y + dy)]);
      else if (o.a && o.b) { o.a = [round(o.a[0] + dx), round(o.a[1] + dy)]; o.b = [round(o.b[0] + dx), round(o.b[1] + dy)]; }
      else if (typeof o.x === 'number') { o.x = round(o.x + dx); o.y = round(o.y + dy); }
    }
  });
  const addFloor = (cellar) => {
    const top = floors[floors.length - 1], low = floors[0];
    const f = cellar ? { id: uid('floor'), name: 'Keller', level: (low ? low.level : 0) - 1, elevation: (low ? low.elevation : 0) - 2.7, height: 2.4 } : { id: uid('floor'), name: floors.length === 1 ? 'Obergeschoss' : 'Etage ' + floors.length, level: (top ? top.level : -1) + 1, elevation: top ? top.elevation + top.height + 0.3 : 0, height: 2.6 };
    update((p) => p.floors.push(f)); setFloorId(f.id);
  };
  const copyFloorOutline = () => { if (!below) return; update((p) => { for (const r of p.rooms.filter((r) => r.floorId === below.id && !r.outdoor)) p.rooms.push({ ...clone(r), id: uid('room'), floorId: floor.id, area: null, name: r.name + ' (oben)' }); }); };
  const delFloor = () => {
    if (plan.floors.length < 2) return toast('Die letzte Etage kann nicht gelöscht werden.');
    const fid = floor.id;
    update((p) => { p.floors = p.floors.filter((f) => f.id !== fid); for (const k of ['rooms', 'openings', 'devices', 'furniture', 'garden', 'walls', 'voids']) p[k] = p[k].filter((x) => x.floorId !== fid); });
    setFloorId(null);
  };
  const patchFloor = (k, v) => update((p) => { const f = p.floors.find((x) => x.id === floor.id); f[k] = v; });
  const newPlan = (copy) => {
    const np = copy ? { ...clone(plan), id: uid('plan'), name: plan.name + ' (Kopie)', locked: false } : emptyPlan('Neuer Plan');
    if (!copy) np.site = { x: Math.max(0, ...doc.plans.map((p) => (p.site && p.site.x) || 0)) + 18, y: 0, rot: 0 };
    setDoc((d) => ({ ...d, plans: [...d.plans, np], activePlan: np.id })); past.current = []; future.current = [];
  };
  const delPlan = () => {
    if (doc.plans.length < 2) return toast('Der letzte Plan kann nicht gelöscht werden.');
    if (!armDel) { setArmDel(true); setTimeout(() => setArmDel(false), 4000); toast('Zum Löschen von „' + plan.name + '“ noch einmal tippen – er kommt 30 Tage in den Papierkorb.'); return; }
    setArmDel(false);
    setDoc((d) => { const plans = d.plans.filter((p) => p.id !== plan.id); return { ...d, plans, activePlan: plans[0].id, trash: [...(d.trash || []), { plan, deletedAt: Date.now() }] }; });
  };
  const restorePlan = (t) => setDoc((d) => ({ ...d, plans: [...d.plans, t.plan], activePlan: t.plan.id, trash: d.trash.filter((x) => x !== t) }));
  const runImport = async (file) => {
    setImpNotes(['Lese ' + file.name + ' …']);
    try {
      const r = await importFile(file);
      if (r.neonplan) { const plans = r.neonplan.plans ? r.neonplan.plans : [r.neonplan]; setDoc((cur) => ({ ...cur, plans: [...cur.plans, ...plans.map((p) => ({ ...clone(p), id: uid('plan') }))] })); setImpNotes(['3D Captain-Datei importiert: ' + plans.map((p) => p.name).join(', ')]); return; }
      const np = r.plan;
      if (impAsFloor) {
        update((p) => {
          const top = sortedFloors(p).slice(-1)[0]; let elev = top ? top.elevation + top.height + 0.3 : 0, lvl = top ? top.level + 1 : 0;
          for (const f of sortedFloors(np)) {
            const old = f.id, nid = uid('floor');
            p.floors.push({ ...f, id: nid, level: lvl++, elevation: elev }); elev += f.height + 0.3;
            for (const k of ['rooms', 'openings', 'devices', 'furniture', 'garden', 'walls', 'voids']) for (const x of np[k] || []) if (x.floorId === old) p[k].push({ ...x, floorId: nid });
          }
        });
      } else {
        np.site = { x: Math.max(0, ...doc.plans.map((p) => (p.site && p.site.x) || 0)) + 18, y: 0, rot: 0 };
        setDoc((cur) => ({ ...cur, plans: [...cur.plans, np], activePlan: np.id })); past.current = []; future.current = [];
      }
      setImpNotes(['✅ ' + file.name + ' importiert', ...r.notes]); toast(file.name + ' importiert');
    } catch (e) { setImpNotes(['❌ ' + (e.message || String(e))]); }
  };

  // ---------------------------------------------------------------- preview (debounced)
  const [pv, setPv] = useState(doc);
  useEffect(() => { const t = setTimeout(() => setPv(doc), 250); return () => clearTimeout(t); }, [doc]);
  const pvPlans = useMemo(() => pv.plans.filter((p) => p.id === doc.activePlan), [pv, doc.activePlan]);
  const pvScene = useRef(null);
  const pvView = useMemo(() => ({ mode: 'house', floorId: floor && floor.id }), []);
  // the 3D beside the plan shows the house in its own design (chosen and edited right here, 1.15)
  const pvStyle = useMemo(() => styleByKey(doc.settings || {}, (doc.settings || {}).style || 'neon') || { ...STYLES.neon, key: 'neon' }, [(doc.settings || {}).style, (doc.settings || {}).customStyles, (doc.settings || {}).accent]);
  const [styleEdit, setStyleEdit] = useState(null);
  const setAllSettings = (st) => setDoc((d) => ({ ...d, settings: typeof st === 'function' ? st(d.settings || {}) : st }));
  const setStyle = (k) => setDoc((d) => ({ ...d, settings: { ...(d.settings || {}), style: k, autoStyle: false } }));
  // beside the 2D plan the preview stays a movable 3D picture, also in the plan view
  const pvSettings = useMemo(() => ({ ...(look ? { ...look.settings, tablet: look.settings.tablet === 'plan' ? 'day' : look.settings.tablet } : doc.settings), showLabels: true, sunPath: false, quality: 'medium', roofInHouseView: !look || doc.settings?.editorRoof === true, explode: false, floorCards: false, badges: false, compass: false, zoomStyle: '' }), [look ? look.settings : doc.settings, doc.settings?.editorRoof]);

  if (!floor) return null;
  const S = view.s;
  const tx = (x) => x * S + view.ox, ty = (y) => y * S + view.oy;
  const ptsStr = (pts) => pts.map((p) => tx(p[0]) + ',' + ty(p[1])).join(' ');
  const showGarden = showAll || floor.level === floors[0].level;
  const gridStep = S > 60 ? 0.5 : S > 25 ? 1 : 5;
  const ghostFloors = showAll ? floors.filter((f) => f.id !== floor.id) : below ? [below] : [];
  const pickTool = (t) => {
    setMenu(null); setDraft(null); if (sub.gardenFree) sub.gardenFree = false;
    if (t === 'lengths') { setLengthsDlg(true); return; }
    if (t.startsWith('opening:')) { setSub({ ...sub, opening: t.slice(8) }); setTool('opening'); return; }
    if (t.startsWith('lib:')) { setLib({ group: t.slice(4) }); return; }
    if (t.startsWith('furn:')) { setSub({ ...sub, furniture: t.slice(5) }); setTool('furniture'); return; }
    if (t === 'garden:pool_free') { setSub({ ...sub, garden: 'pool', gardenFree: true }); setTool('poly'); return; }
    if (t.startsWith('garden:')) { setSub({ ...sub, garden: t.slice(7) }); setTool('garden'); return; }
    if (t.startsWith('device:')) { setSub({ ...sub, device: t.slice(7) }); setTool('device'); return; }
    setTool(t);
  };
  const Menu = ({ id, label, items, active }) => (
    <div className="fx-rel">
      <button className={active ? 'sel' : ''} onClick={() => setMenu(menu === id ? null : id)}>{label} ▾</button>
      {menu === id && <div className="fx-menu-pop">{items.map(([k, l], i) => (k === '-' ? <hr key={i} /> : <button key={k} onClick={() => pickTool(k)} disabled={locked}>{l}</button>))}</div>}
    </div>
  );
  const buildActive = ['rect', 'poly', 'wall', 'opening', 'stairs', 'void', 'roof', 'cross', 'dormer', 'rwin'].includes(tool);

  return (
    <div className={'np-editor fx-editor' + (toolsOpen ? '' : ' tools-closed')} onPointerDownCapture={(e) => { if (menu && !e.target.closest('.fx-rel')) setMenu(null); }}>
      <div className="np-etools">
        <button className="fx-toolfold" title={toolsOpen ? 'Werkzeuge einklappen' : 'Werkzeuge zeigen'} onClick={() => setToolsOpen(!toolsOpen)}>{toolsOpen ? '🛠 ▴' : '🛠 ▾'}</button>
        <div className="fx-rel">
          <button onClick={() => setMenu(menu === 'floor' ? null : 'floor')}>Etage: {floor.name} ▾</button>
          {menu === 'floor' && <div className="fx-menu-pop">{[...floors].reverse().map((f) => <button key={f.id} className={f.id === floor.id ? 'sel' : ''} onClick={() => { setFloorId(f.id); setMenu(null); setSel([]); }}>{f.name}</button>)}<hr /><button onClick={() => { addFloor(false); setMenu(null); }}>＋ Etage darüber</button><button onClick={() => { addFloor(true); setMenu(null); }}>＋ Keller darunter</button></div>}
        </div>
        <div className="np-tgroup">
          <button className={tool === 'select' ? 'sel' : ''} onClick={() => { setTool('select'); setDraft(null); }} title="Auswählen / verschieben (V)">Auswählen</button>
          <Menu id="build" label="Bauen" items={BUILD} active={buildActive} />
          <Menu id="out" label="Draußen" items={OUTSIDE.map(([k, l]) => [k === '-' || k.startsWith('lib:') || k.startsWith('furn:') ? k : 'garden:' + k, l])} active={tool === 'garden'} />
          <button className={tool === 'furniture' && !lib ? 'sel' : ''} onClick={() => setLib({ group: null })} title="Möbel setzen">Möbel</button>
          <button onClick={() => setLib({ group: 'Energie' })} title="Solar, Speicher, Wallbox …">Energie</button>
          <Menu id="dev" label="Geräte" items={Object.entries(DEVICE_KINDS).map(([k, v]) => ['device:' + k, v.icon + ' ' + v.name])} active={tool === 'device'} />
        </div>
        <div className="np-tgroup">
          <button onClick={undo} disabled={!past.current.length} title="Rückgängig (Strg+Z)">↶</button>
          <button onClick={redo} disabled={!future.current.length} title="Wiederholen (Strg+Y)">↷</button>
        </div>
        <div className="np-tgroup">
          <button className={preview ? 'sel' : ''} onClick={() => setPreview(!preview)}>3D daneben</button>
          <button className={wallView ? 'sel' : ''} onClick={() => { if (wallView) { setWallView(null); return; } const w = primary && (primary.type === 'dwall' ? walls.find((x) => x.id === primary.id) : null); if (w) setWallView(w); else { setTool('select'); toast('Eine Wand im Grundriss anklicken, dann „Wandansicht“.'); } }}>Wandansicht</button>
          <button className={showAll ? 'sel' : ''} onClick={() => { setShowAll(!showAll); setTimeout(() => fit(!showAll), 20); }}>Grundriss komplett</button>
          <button className={settings.editorRoof ? 'sel' : ''} onClick={() => setSetting('editorRoof', !settings.editorRoof)} title="Dach im Grundriss zeigen">Dach</button>
        </div>
        <span className="np-coords">{cursor ? fmtLen(cursor[0]) + ' / ' + fmtLen(cursor[1]) : ''}</span>
        <div className="fx-rel">
          <button onClick={() => setMenu(menu === 'cfg' ? null : 'cfg')} title="Plan-Einstellungen, Bedienelemente anordnen">⚙ ▾</button>
          {menu === 'cfg' && (
            <div className="fx-menu-pop right">
              {onArrange && <button className="fx-arrangebtn" title="Chips, Rundgang, Uhr, Designs, Zuhause, Anzeige … in der 3D-Ansicht mit der Maus verschieben" onClick={() => { setMenu(null); onArrange(); }}>⊹ Bedienelemente anordnen …</button>}
              {onArrange && <hr />}
              <button onClick={() => { update((p) => { p.locked = !p.locked; }, false, true); setMenu(null); }}>{locked ? '🔓 Grundriss entsperren' : '🔒 Grundriss sperren'}</button>
              <button onClick={() => setSetting('editorSnap', !snap)}>{snap ? '☑' : '☐'} Einrasten</button>
              <button onClick={() => setSetting('units', units === 'm' ? 'ft' : 'm')}>Maße: {units === 'm' ? 'Meter → Fuß/Zoll' : 'Fuß/Zoll → Meter'}</button>
              <hr />
              <button onClick={() => { setBottomTab('plans'); setSel([]); setMenu(null); }}>📁 Pläne & Import</button>
              <button onClick={() => { setBottomTab('trash'); setSel([]); setMenu(null); }}>🗑 Papierkorb ({(doc.trash || []).length})</button>
              <button onClick={() => { setBottomTab('plan'); setSel([]); setMenu(null); }}>🏠 Plan, Dach & Wände</button>
            </div>
          )}
        </div>
      </div>
      {locked && <div className="fx-locked">🔒 Grundriss gesperrt – nur Auswählen und Ansehen. Entsperren unter ⚙.</div>}
      <div className="np-ebody">
        <div className="np-canvas-wrap">
          {wallView ? (
            <WallView plan={plan} floor={floor} wall={walls.find((w) => w.id === wallView.id) || wallView} update={update} snapshot={snapshot} units={units} onClose={() => setWallView(null)} />
          ) : (
            <svg ref={svgRef} className={'np-svg tool-' + tool + (spacePan ? ' space-pan' : '')} onPointerDownCapture={onSpacePanDown} onPointerDown={onBgDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onDoubleClick={() => draft && draft.type === 'poly' && finishPoly()} onContextMenu={(e) => e.preventDefault()}>
              <defs><pattern id="np-grid" width={gridStep * S} height={gridStep * S} patternUnits="userSpaceOnUse" x={view.ox} y={view.oy}><path d={`M ${gridStep * S} 0 L 0 0 0 ${gridStep * S}`} fill="none" stroke="rgba(0,229,255,0.09)" strokeWidth="1" /></pattern></defs>
              <rect width="100%" height="100%" fill="url(#np-grid)" />
              {showGarden && plan.garden.map((g) => (['hedge', 'fence'].includes(g.kind)
                ? <polyline key={g.id} points={ptsStr(g.points)} className={'np-g ' + g.kind + (isSel(g.id) ? ' sel' : '')} onPointerDown={(e) => startItemDrag(e, 'garden', g.id)} onContextMenu={(e) => onCtx(e, 'garden', g.id)} />
                : <polygon key={g.id} points={ptsStr(g.points)} className={'np-g ' + g.kind + (isSel(g.id) ? ' sel' : '')} onPointerDown={(e) => startItemDrag(e, 'garden', g.id)} onContextMenu={(e) => onCtx(e, 'garden', g.id)} />))}
              {ghostFloors.map((gf) => plan.rooms.filter((r) => r.floorId === gf.id).map((r) => <polygon key={'b' + r.id} points={ptsStr(r.points)} className="np-ghostroom" />))}
              {onFloor(plan.rooms).map((r) => {
                const lp = polyLabelPoint(r.points);
                return (
                  <g key={r.id} className={'np-r' + (isSel(r.id) ? ' sel' : '') + (r.area ? '' : ' noarea') + (r.fixed ? ' fixed' : '')}>
                    <polygon points={ptsStr(r.points)} onPointerDown={(e) => startItemDrag(e, 'room', r.id)} onContextMenu={(e) => onCtx(e, 'room', r.id)} />
                    <text x={tx(lp[0])} y={ty(lp[1])} textAnchor="middle">{r.name}</text>
                    <text x={tx(lp[0])} y={ty(lp[1]) + 15} textAnchor="middle" className="np-small">{fmtArea(Math.abs(polyArea(r.points)))}{r.slope ? ' · Schräge' : ''}</text>
                  </g>
                );
              })}
              {onFloor(plan.voids).map((v) => <polygon key={v.id} points={ptsStr(v.points)} className={'np-void' + (isSel(v.id) ? ' sel' : '')} onPointerDown={(e) => startItemDrag(e, 'void', v.id)} onContextMenu={(e) => onCtx(e, 'void', v.id)} />)}
              {walls.map((w) => <line key={w.id} x1={tx(w.a[0])} y1={ty(w.a[1])} x2={tx(w.b[0])} y2={ty(w.b[1])} className={'np-w' + (w.exterior ? ' ext' : '') + (w.open ? ' open' : '') + (w.free ? ' free' : ' derived') + (isSel(w.id) ? ' sel' : '')} strokeWidth={Math.max(2, w.thickness * S)} onPointerDown={(e) => startItemDrag(e, w.free ? 'wall' : 'dwall', w.id)} onContextMenu={(e) => onCtx(e, w.free ? 'wall' : 'dwall', w.id)} />)}
              {onFloor(plan.openings).map((o) => <Opening key={o.id} o={o} S={S} tx={tx} ty={ty} sel={isSel(o.id)} onDown={(e) => startItemDrag(e, 'opening', o.id)} />)}
              {order(onFloor(plan.furniture)).map((f) => (
                <g key={f.id} data-kind={f.kind} transform={`translate(${tx(f.x)},${ty(f.y)}) rotate(${(f.rot || 0) * DEG})`} className={'np-f' + (isSel(f.id) ? ' sel' : '') + (f.entity ? ' live' : '') + (f.fixed ? ' fixed' : '') + (f.showWhen ? ' seasonal' : '')} onPointerDown={(e) => startItemDrag(e, 'furniture', f.id)} onContextMenu={(e) => onCtx(e, 'furniture', f.id)}>
                  <rect x={-f.w * S / 2} y={-f.d * S / 2} width={f.w * S} height={f.d * S} rx="2" />
                  <line x1={-f.w * S / 2 + 3} y1={f.d * S / 2 - 2} x2={f.w * S / 2 - 3} y2={f.d * S / 2 - 2} className="front" />
                  {S > 30 && <text y="4" textAnchor="middle" transform={`rotate(${-(f.rot || 0) * DEG})`}>{(FURNITURE[f.kind] || {}).name || f.label}</text>}
                  {sel.length === 1 && isSel(f.id) && !f.fixed && <circle cx="0" cy={-f.d * S / 2 - 16} r="6" className="np-rot" onPointerDown={(e) => startItemDrag(e, 'furniture', f.id, { rotate: true })} />}
                </g>
              ))}
              {onFloor(plan.devices).map((d) => (
                <g key={d.id} transform={`translate(${tx(d.x)},${ty(d.y)})`} className={'np-d' + (isSel(d.id) ? ' sel' : '') + (d.entity ? '' : ' unbound')} onPointerDown={(e) => startItemDrag(e, 'device', d.id)} onContextMenu={(e) => onCtx(e, 'device', d.id)}>
                  {d.kind === 'strip' && <line x1={-Math.cos(d.angle || 0) * (d.len || 1) * S / 2} y1={-Math.sin(d.angle || 0) * (d.len || 1) * S / 2} x2={Math.cos(d.angle || 0) * (d.len || 1) * S / 2} y2={Math.sin(d.angle || 0) * (d.len || 1) * S / 2} className="strip" />}
                  {d.kind === 'camera' && <path d={conePath(d, S)} className="cone" />}
                  <circle r="11" /><text y="4" textAnchor="middle">{(DEVICE_KINDS[d.kind] || {}).icon}</text>
                </g>
              ))}
              {showRoof && (plan.roofParts || []).filter((rp) => roofFloorId(rp) === floor.id || showAll || floor.id === topFloor.id).map((rp) => {
                const fr = partFrame(rp); const ov = rp.overhang ?? 0.5;
                const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => fr.toWorld(a * (rp.w / 2 + ov), b * (rp.d / 2 + ov)));
                const r0 = fr.toWorld(-rp.w / 2, 0), r1 = fr.toWorld(rp.w / 2, 0);
                return (
                  <g key={rp.id} className={'np-roof' + (isSel(rp.id) ? ' sel' : '')}>
                    <polygon points={ptsStr(c)} onPointerDown={(e) => startItemDrag(e, 'roof', rp.id)} onContextMenu={(e) => onCtx(e, 'roof', rp.id)} />
                    {!['flat', 'parapet', 'pyramid'].includes(rp.type) && <line x1={tx(r0[0])} y1={ty(r0[1])} x2={tx(r1[0])} y2={ty(r1[1])} className="ridge" />}
                    <text x={tx(rp.x)} y={ty(rp.y) - 6} textAnchor="middle">{ROOF_SHAPES[rp.type]}</text>
                  </g>
                );
              })}
              {showRoof && (plan.dormers || []).map((dm) => <rect key={dm.id} x={tx(dm.x) - (dm.w || 1.6) * S / 2} y={ty(dm.y) - 0.5 * S} width={(dm.w || 1.6) * S} height={S} className={'np-dormer' + (isSel(dm.id) ? ' sel' : '')} onPointerDown={(e) => startItemDrag(e, 'dormer', dm.id)} onContextMenu={(e) => onCtx(e, 'dormer', dm.id)} />)}
              {showRoof && (plan.roofWindows || []).map((rw) => <rect key={rw.id} x={tx(rw.x) - (rw.w || 0.8) * S / 2} y={ty(rw.y) - (rw.h || 1.2) * S / 2} width={(rw.w || 0.8) * S} height={(rw.h || 1.2) * S} className={'np-rwin' + (isSel(rw.id) ? ' sel' : '')} onPointerDown={(e) => startItemDrag(e, 'rwin', rw.id)} onContextMenu={(e) => onCtx(e, 'rwin', rw.id)} />)}
              {tool === 'select' && sel.length === 1 && ['room', 'void'].includes(primary.type) && selObj && selObj.points.map((p, i) => {
                const q = selObj.points[(i + 1) % selObj.points.length];
                return (
                  <g key={i}>
                    <circle cx={tx(p[0])} cy={ty(p[1])} r="7" className="np-vh" onPointerDown={(e) => startItemDrag(e, primary.type, selObj.id, { vertex: i })} onDoubleClick={(e) => { e.stopPropagation(); if (selObj.points.length > 3) patchSel({ points: selObj.points.filter((_, j) => j !== i) }); }} />
                    <circle cx={tx((p[0] + q[0]) / 2)} cy={ty((p[1] + q[1]) / 2)} r="5" className="np-mh" onPointerDown={(e) => { e.stopPropagation(); const pts = [...selObj.points]; pts.splice(i + 1, 0, [round((p[0] + q[0]) / 2), round((p[1] + q[1]) / 2)]); patchSel({ points: pts }); }} />
                    {S > 25 && <text x={tx((p[0] + q[0]) / 2)} y={ty((p[1] + q[1]) / 2) - 9} textAnchor="middle" className="np-measure">{fmtLen(Math.hypot(q[0] - p[0], q[1] - p[1]))}</text>}
                  </g>
                );
              })}
              {draft && ['rect', 'garden', 'void', 'roof'].includes(draft.type) && <polygon points={ptsStr(rectPts(draft.a[0], draft.a[1], draft.b[0], draft.b[1]))} className="np-draft" />}
              {draft && ['rect', 'void', 'roof'].includes(draft.type) && <text x={tx((draft.a[0] + draft.b[0]) / 2)} y={ty((draft.a[1] + draft.b[1]) / 2)} textAnchor="middle" className="np-measure big">{fmtLen(Math.abs(draft.b[0] - draft.a[0]))} × {fmtLen(Math.abs(draft.b[1] - draft.a[1]))}</text>}
              {draft && draft.type === 'wall' && <line x1={tx(draft.a[0])} y1={ty(draft.a[1])} x2={tx(draft.b[0])} y2={ty(draft.b[1])} className="np-draft line" />}
              {draft && draft.type === 'poly' && <polyline points={ptsStr([...draft.pts, ...(draft.hover ? [draft.hover] : [])])} className="np-draft" />}
              {draft && draft.type === 'poly' && draft.pts.map((p, i) => <circle key={i} cx={tx(p[0])} cy={ty(p[1])} r={i === 0 ? 8 : 4} className="np-vh" />)}
            </svg>
          )}
          {!wallView && <div className="np-ehint">{hintFor(tool, draft) + (tool === 'select' ? ' · Shift+Klick wählt mehrere · Rechtsklick für mehr' : '')}</div>}
          {ctx && (
            <div className="fx-ctx" style={{ left: ctx.x, top: ctx.y }} onPointerDown={(e) => e.stopPropagation()}>
              {ctx.type === 'dwall' ? <button onClick={() => { setWallView(walls.find((w) => w.id === primary.id)); setCtx(null); }}>🧱 Wandansicht</button> : <>
                <button onClick={() => { duplicateSel(); setCtx(null); }}>⧉ Duplizieren</button>
                {['furniture', 'roof'].includes(ctx.type) && <button onClick={() => { rotateSel(); setCtx(null); }}>⟳ 90° drehen</button>}
                <button onClick={() => { fixSel(); setCtx(null); }}>{selObj && selObj.fixed ? '📌 Lösen' : '📌 Fixieren'}</button>
                {sel.some((s) => s.type === 'furniture') && <button onClick={() => { saveBlock(); setCtx(null); }}>🧩 Als Block speichern</button>}
                {ctx.type === 'room' && <button onClick={() => { setLib({ group: null }); setCtx(null); }}>🏠 Raumset …</button>}
                <button className="danger" onClick={() => { removeSel(); setCtx(null); }}>🗑 Löschen</button>
              </>}
            </div>
          )}
        </div>
        {preview && !wallView && (
          <div className="np-epreview">
            <View3D client={client} plans={pvPlans} activePlanId={doc.activePlan} settings={pvSettings} style={look ? look.style : pvStyle} view={pvView} setView={() => {}} onRoom={() => {}} onCamera={() => {}} sceneRef={pvScene} compact />
            {!look && <DesignPick compact settings={doc.settings} setStyle={setStyle} onEdit={setStyleEdit} />}
          </div>
        )}
        {styleEdit && <div className="fx-estyle"><StyleEditor key={styleEdit} settings={doc.settings || {}} setSettings={setAllSettings} from={styleEdit} onClose={() => setStyleEdit(null)} /></div>}
      </div>
      <div className="fx-props">
        {sel.length > 1 ? (
          <div className="np-form">
            <h4>{sel.length} Elemente ausgewählt</h4>
            <div className="np-actions"><button onClick={duplicateSel}>⧉ Duplizieren</button><button onClick={rotateSel}>⟳ 90° drehen</button><button onClick={fixSel}>📌 Fixieren / Lösen</button><button onClick={saveBlock}>🧩 Als Block speichern</button><button className="danger" onClick={removeSel}>🗑 Löschen</button></div>
          </div>
        ) : selObj ? (
          <Props type={primary.type} o={selObj} client={client} patch={patchSel} remove={primary.type === 'dwall' ? null : removeSel} duplicate={primary.type === 'dwall' ? null : duplicateSel} placeFromArea={placeFromArea} onCard={cardForRoom} onWallView={() => setWallView(selObj)} onRoomSet={insertRoomSet} onToggleOpen={toggleOpenWall} onSpots={placeSpots} />
        ) : (
          <div className="fx-bottomtabs">
            <div className="np-tabs">{[['floor', 'Etage ' + floor.name], ['plan', 'Plan, Dach & Wände'], ['plans', 'Pläne & Import'], ['trash', 'Papierkorb']].map(([k, l]) => <button key={k} className={bottomTab === k ? 'sel' : ''} onClick={() => setBottomTab(k)}>{l}</button>)}</div>
            {bottomTab === 'floor' && (
              <div className="np-form fx-cols">
                <div>
                  <div className="np-actions"><button className={locked ? 'sel' : ''} onClick={() => update((p) => { p.locked = !p.locked; }, false, true)}>{locked ? '🔓 Grundriss entsperren' : '🔒 Grundriss sperren'}</button></div>
                  <label>Name<input value={floor.name} onChange={(e) => patchFloor('name', e.target.value)} /></label>
                  <div className="np-grid3">
                    <label>Ebene<input type="number" value={floor.level} onChange={(e) => patchFloor('level', +e.target.value)} /></label>
                    <label>Höhe über Boden (m)<input type="number" step="0.1" value={floor.elevation} onChange={(e) => patchFloor('elevation', +e.target.value)} /></label>
                    <label>Raumhöhe (m)<input type="number" step="0.05" value={floor.height} onChange={(e) => patchFloor('height', +e.target.value)} /></label>
                  </div>
                  <label>HA-Etage<select value={floor.haFloor || ''} onChange={(e) => patchFloor('haFloor', e.target.value || null)}><option value="">–</option>{client.floors.map((f) => <option key={f.floor_id} value={f.floor_id}>{f.name}</option>)}</select></label>
                  <div className="np-actions"><button onClick={() => addFloor(false)}>＋ Etage</button><button onClick={() => addFloor(true)}>＋ Keller</button>{below && <button onClick={copyFloorOutline}>Grundriss von unten</button>}<button onClick={createFromHA}>🏠 Aus HA anlegen</button><button onClick={duplicateFloor}>⧉ Etage kopieren</button><button onClick={rotateFloor}>⟳ 90° drehen</button><button onClick={() => moveFloorOrder(1)}>Nach oben</button><button onClick={() => moveFloorOrder(-1)}>Nach unten</button><button onClick={closeGaps}>Lücken schließen</button><button onClick={straightenFloor}>Schiefe Kanten begradigen</button><button className="danger" onClick={delFloor}>Etage löschen</button></div>
                  <ShiftFloor onShift={shiftFloor} />
                </div>
                <div>
                  <h4>Räume auf {floor.name}</h4>
                  <div className="np-roomlist">{onFloor(plan.rooms).map((r) => <button key={r.id} onClick={() => setSel({ type: 'room', id: r.id })}>{r.name}<small>{fmtArea(Math.abs(polyArea(r.points)))} {r.area ? '· ' + areaName(r.area) : '· keine Area'}</small></button>)}</div>
                  {!onFloor(plan.rooms).length && <ol className="np-steps"><li><b>Zeichnen:</b> Bauen → Raum. Wände entstehen von selbst.</li><li><b>Öffnen:</b> Bauen → Tür/Fenster auf eine Wand klicken.</li><li><b>Einrichten:</b> Möbel, Raumsets und eigene Blöcke.</li><li><b>Verknüpfen:</b> Raum wählen → HA-Area → „Geräte aus Area platzieren“.</li></ol>}
                </div>
              </div>
            )}
            {bottomTab === 'plan' && (
              <div className="np-form fx-cols">
                <div>
                  <label>Name des Plans<input value={plan.name} onChange={(e) => update((p) => { p.name = e.target.value; })} /></label>
                  <h4>Automatisches Dach (wenn keine Dachteile gezeichnet sind)</h4>
                  <label>Form<select value={plan.roof.type} onChange={(e) => update((p) => { p.roof = { ...p.roof, type: e.target.value }; })}>{Object.entries({ none: 'Kein Dach', ...ROOF_SHAPES }).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                  <div className="np-grid3">
                    <label>Neigung (°)<input type="number" value={plan.roof.pitch} onChange={(e) => update((p) => { p.roof = { ...p.roof, pitch: +e.target.value }; })} /></label>
                    <label>Überstand (m)<input type="number" step="0.1" value={plan.roof.overhang} onChange={(e) => update((p) => { p.roof = { ...p.roof, overhang: +e.target.value }; })} /></label>
                    <label>First<select value={plan.roof.ridge} onChange={(e) => update((p) => { p.roof = { ...p.roof, ridge: e.target.value }; })}><option value="auto">auto</option><option value="x">quer (x)</option><option value="z">längs (y)</option></select></label>
                  </div>
                  <label className="np-check"><input type="checkbox" checked={!!plan.roof.solar} onChange={(e) => update((p) => { p.roof = { ...p.roof, solar: e.target.checked }; })} /> Solarfeld auf dem Dach</label>
                  {plan.roof.solar && <EntityPick client={client} label="Leistung (W)" domain="sensor" value={plan.roof.entity} onChange={(v) => update((p) => { p.roof = { ...p.roof, entity: v }; })} />}
                  <p className="np-hint">{(plan.roofParts || []).length} Dachteile · {(plan.dormers || []).length} Gauben · {(plan.roofWindows || []).length} Dachfenster. Eigene Dachteile über Bauen → Dachteil.</p>
                </div>
                <div>
                  <h4>Wände</h4>
                  <div className="np-grid3">
                    <label>Außen (m)<input type="number" step="0.01" value={plan.settings.extWall} onChange={(e) => update((p) => { p.settings.extWall = +e.target.value; })} /></label>
                    <label>Innen (m)<input type="number" step="0.01" value={plan.settings.intWall} onChange={(e) => update((p) => { p.settings.intWall = +e.target.value; })} /></label>
                    <label>Nord (°)<input type="number" value={plan.north || 0} onChange={(e) => update((p) => { p.north = +e.target.value; })} /></label>
                  </div>
                  <label>Fassadenfarbe<span className="np-inline"><input type="color" value={plan.facade || '#f4f4f2'} onChange={(e) => update((p) => { p.facade = e.target.value; })} /><button onClick={() => update((p) => { delete p.facade; })}>Stil</button></span></label>
                  <GlassWalls settings={doc.settings || {}} set={(k, v) => setDoc((d) => ({ ...d, settings: { ...(d.settings || {}), [k]: v } }))} />
                  <p className="np-hint">Glaswände: Außenwände zwischen dir und den Räumen werden durchsichtig (wie NextFloor). 100 % = wie im Design. Auch unter Anzeige einstellbar.</p>
                  <h4>Lage auf dem Grundstück</h4>
                  <div className="np-grid3">
                    <label>x (m)<input type="number" step="0.5" value={plan.site.x} onChange={(e) => update((p) => { p.site.x = +e.target.value; })} /></label>
                    <label>y (m)<input type="number" step="0.5" value={plan.site.y} onChange={(e) => update((p) => { p.site.y = +e.target.value; })} /></label>
                    <label>Drehung (°)<input type="number" step="5" value={plan.site.rot} onChange={(e) => update((p) => { p.site.rot = +e.target.value; })} /></label>
                  </div>
                </div>
                <div>
                  {look && <p className="np-hint">Gilt für Dashboard-Karten. Hier richtet sich das Aussehen nach der Tablet-Ansicht.</p>}
                  <DesignPick settings={doc.settings} setStyle={setStyle} onEdit={setStyleEdit} />
                  <LookSettings perf={perf} onPerf={onPerf} settings={doc.settings || {}} set={(k, v) => setDoc((d) => { const st = { ...(d.settings || {}) }; if (v === undefined) delete st[k]; else st[k] = v; return { ...d, settings: st }; })} />
                </div>
              </div>
            )}
            {bottomTab === 'plans' && (
              <div className="np-form fx-cols">
                <div>
                  <div className="np-floorlist">{doc.plans.map((p) => <button key={p.id} className={p.id === plan.id ? 'sel' : ''} onClick={() => { setDoc((d) => ({ ...d, activePlan: p.id })); past.current = []; future.current = []; setSel([]); }}>{p.name}{p.locked ? ' 🔒' : ''}<small>{p.floors.length} Etagen · {p.rooms.length} Räume</small></button>)}</div>
                  <div className="np-actions"><button onClick={() => newPlan(false)}>＋ Leerer Plan</button><button onClick={() => newPlan(true)}>⧉ Kopie</button><button className="danger" onClick={delPlan}>{armDel ? 'Wirklich löschen?' : 'Löschen'}</button></div>
                  <p className="np-hint">Jedes Gebäude (Haus, Garage, Gartenhaus, Ferienwohnung …) ist ein eigener Plan. „Grundstück“ zeigt alle zusammen.</p>
                </div>
                <div>
                  <h4>⬆ Importieren</h4>
                  <label className="np-check"><input type="checkbox" checked={impAsFloor} onChange={(e) => setImpAsFloor(e.target.checked)} /> Als neue Etage in „{plan.name}“ statt als neuer Plan</label>
                  <label className="np-filebtn np-wide">Datei wählen …<input type="file" accept=".sh3d,.zip,.json,.fml,.dxf,.glb,.gltf,.obj,.stl,.txt" onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) runImport(f); }} /></label>
                  <ul className="np-formats">{IMPORT_FORMATS.map(([x, l]) => <li key={x}><code>{x}</code> {l}</li>)}</ul>
                  {impNotes && <div className="np-impnotes">{impNotes.map((n, i) => <p key={i}>{n}</p>)}</div>}
                </div>
              </div>
            )}
            {bottomTab === 'trash' && (
              <div className="np-form">
                <p className="np-hint">Gelöschte Pläne bleiben 30 Tage hier.</p>
                {(doc.trash || []).map((t, i) => <div key={i} className="np-row"><span className="np-ico">🗑</span><span className="np-name">{t.plan.name}<small className="np-sub2"> · gelöscht am {new Date(t.deletedAt).toLocaleDateString('de-DE')}</small></span><button onClick={() => restorePlan(t)}>Wiederherstellen</button><button className="danger" onClick={() => setDoc((d) => ({ ...d, trash: d.trash.filter((x) => x !== t) }))}>Endgültig löschen</button></div>)}
                {!(doc.trash || []).length && <p className="np-empty">Der Papierkorb ist leer.</p>}
              </div>
            )}
          </div>
        )}
      </div>
      {lib && <Library group={lib.group} blocks={doc.blocks || []} roomSelected={primary && primary.type === 'room'}
        onPick={(k) => { setSub({ ...sub, furniture: k, block: null }); setTool('furniture'); setLib(null); }}
        onPickBlock={(b) => { setSub({ ...sub, block: b.id }); setTool('furniture'); setLib(null); }}
        onPickSet={(k) => { insertRoomSet(k); setLib(null); }}
        onClose={() => setLib(null)} />}
      {lengthsDlg && (
        <div className="np-modal" {...backdrop(() => setLengthsDlg(false))}>
          <form className="np-modal-box" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); roomFromLengths(e.target.elements.len.value); }}>
            <header><h2>📐 Raum nach Wandlängen</h2><button type="button" className="np-x" onClick={() => setLengthsDlg(false)}>✕</button></header>
            <p className="np-hint">Wandlängen in Metern im Uhrzeigersinn, getrennt durch Leerzeichen. Ecken sind 90°, sonst mit @ den Innenwinkel angeben: <code>4,5 3,2 2@135 1,4 …</code></p>
            <input name="len" autoFocus placeholder="4,5 3,2 4,5 3,2" style={{ width: '100%' }} />
            <div className="np-actions"><button type="submit" className="np-primary">Raum anlegen</button></div>
          </form>
        </div>
      )}
      {cardYaml && (
        <div className="np-modal" {...backdrop(() => setCardYaml(null))}>
          <div className="np-modal-box" onClick={(e) => e.stopPropagation()}>
            <header><h2>🖥 Karte für {cardYaml.name}</h2><button className="np-x" onClick={() => setCardYaml(null)}>✕</button></header>
            <p className="np-hint">Die Vorlage „{cardYaml.id}“ ist gespeichert. Im Dashboard eine Karte „Manuell“ hinzufügen und diesen Text einsetzen – oder beim Hinzufügen die Karte „3D Captain“ wählen und dort die Vorlage. Änderst du die Vorlage später, folgt jedes Tablet sofort.</p>
            <pre className="fx-yaml">{cardYaml.yaml}</pre>
            <div className="np-actions"><button onClick={() => { try { navigator.clipboard.writeText(cardYaml.yaml).then(() => toast('In die Zwischenablage kopiert.')); } catch (e) {} }}>📋 Kopieren</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
