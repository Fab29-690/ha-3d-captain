// The 3D Captain app. Runs as standalone page, as HA sidebar panel and inside the dashboard card.
import { setLanguage, resolveLanguage, translateTree } from './i18n.js';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { emptyDoc, freshDoc, normalizeDoc, sortedFloors, filterPlanRooms, uid } from './model.js';
import { resolveStyle, allStyles, menuLook } from './styles.js';
import { computeAlerts, formatState, roomLights, searchEntities, domainOf } from './logic.js';
import { mayEdit, showFavorites } from './Board.jsx';
import { language as chosenLanguage, Page as SettingsPage, start as startOf } from './Settings.jsx';
import { Note } from './ShutterNote.jsx';
import { design, Switch, Tablet, useTablet } from './Tablet.jsx';
import { useRuntime } from './Twin.jsx';
import { display as displayed, Manager, project } from './Visibility.jsx';
import View3D from './View3D.jsx';
import Editor from './Editor.jsx';
import { CentralMenu, SearchBox, AlertBanner, CameraModal, SettingsPanel, Toast, useClientVersion, StatusChips, visibleChips, runCustomButton } from './ui.jsx';
import { HomePanel } from './homeUI.jsx';
import { ArrangeLayer, Free } from './arrange.jsx';
import { CameraWall, LookOverlay, useDirector, useMusicFollow, EnergyPanel, SoundPanel, CarPanel, HouseholdPanel, HeatPanel, TimeTravelBar, ModulesPanel, modOn } from './addonsUI.jsx';
import { ViewBar, TopBar, FloorBar, FloorThumbs, DisplayMenu, StylesDrawer, StyleEditor, RoomPanel2, Clock, PlansOverview } from './layout.jsx';
import { VacuumCard } from './vacuumUI.jsx';
import { MediaCard } from './mediaUI.jsx';
import { planToRobot, spotCleanCall } from './pro3d.js';

const params = new URLSearchParams(location.search);

// display settings that may differ per device (Anzeige menu, view bar)
const DEVICE_KEYS = ['uiPos', 'showLabels', 'wallMode', 'glassWalls', 'planOnly', 'explode', 'roofInHouseView', 'heatmap', 'showValues', 'trail', 'showCams', 'labels', 'labelSize', 'quality', 'holograms', 'flowLines', 'barWrap', 'thumbsSmall', 'floorCards', 'showTemps', 'badges', 'compass', 'sunPath', 'clock', 'fps', 'dock', 'roomNameSize', 'realSky', 'flyIn', 'roomHeat'];

export default function App({ client, store, card = null, host = 'standalone', onDisconnect }) {
  const [doc, setDocRaw] = useState(null);
  const [loadErr, setLoadErr] = useState('');
  const fromRemote = useRef(false);
  // the toast lives in Main; saving happens here – this bridge lets save problems reach the user
  const toastRef = useRef(null);
  const say = (t) => (toastRef.current ? toastRef.current(t) : console.warn('3D Captain:', t));
  useClientVersion(client);

  // ---------------------------------------------------------------- load / save / live updates
  useEffect(() => {
    let alive = true;
    store.load().then((d) => { if (!alive) return; fromRemote.current = true; setDocRaw(normalizeDoc(d || (client.demo ? emptyDoc() : freshDoc()))); })
      .catch((e) => { if (!alive) return; setLoadErr(e.message || String(e)); fromRemote.current = true; setDocRaw(normalizeDoc(client.demo ? emptyDoc() : freshDoc())); });
    return () => { alive = false; };
  }, [store]);
  const setDoc = useCallback((fn) => setDocRaw((d) => { const nd = typeof fn === 'function' ? fn(d) : fn; nd.savedAt = Date.now(); return nd; }), []);
  useEffect(() => {
    if (!doc) return;
    if (fromRemote.current) { fromRemote.current = false; return; }
    if (card || !mayEdit(client)) return; // cards never write the plan, nor do people without the right to edit
    const t = setTimeout(() => store.save(doc).then((r) => { if (r && r.conflict) say('Ein anderes Gerät hatte inzwischen gespeichert – dessen Stand liegt unter ⚙ → Daten & Sicherung.'); }).catch((e) => say('Speichern fehlgeschlagen: ' + (e && e.message ? e.message : e))), 700);
    return () => clearTimeout(t);
  }, [doc]);
  const cmdRef = useRef(null);
  useEffect(() => store.subscribe((ev) => {
    if (ev.event === 'updated') store.load().then((d) => { if (d) { fromRemote.current = true; setDocRaw(normalizeDoc(d)); } }).catch(() => {});
    if (ev.event === 'command' && cmdRef.current) cmdRef.current(ev);
  }), [store]);

  if (!doc) return <div className="np-app fx-loading"><div className="fx-spinner" />{loadErr || '3D Captain lädt …'}</div>;
  return <Main client={client} store={store} card={card} host={host} doc={doc} setDoc={setDoc} cmdRef={cmdRef} toastRef={toastRef} onDisconnect={onDisconnect} />;
}

function Main({ client: rawClient, store, card, host, doc: storedDoc, setDoc: storeDoc, cmdRef, toastRef, onDisconnect }) {
  // A command from an automation may show another plan on this screen. The stored choice stays as it is.
  const [remote, setRemote] = useState(null);
  const shown = remote && remote.base === storedDoc.activePlan && storedDoc.plans.some((p) => p.id === remote.plan) ? remote.plan : null;
  const showPlan = (id) => setRemote({ plan: id, base: storedDoc.activePlan });
  const doc = useMemo(() => (shown ? { ...storedDoc, activePlan: shown } : storedDoc), [storedDoc, shown]);
  const setDoc = useCallback((next) => {
    if (!shown) return storeDoc(next);
    const run = (d) => (typeof next === 'function' ? next(d) : next);
    if (run(doc).activePlan !== shown) setRemote(null);
    return storeDoc((d) => { const n = run({ ...d, activePlan: shown }); return n.activePlan === shown ? { ...n, activePlan: d.activePlan } : n; });
  }, [doc, shown, storeDoc]);
  // card options (a card template from the editor wins)
  const cfg = useMemo(() => {
    if (!card) return null;
    const tpl = card.template && doc.templates && doc.templates[card.template];
    return { ...(tpl ? tpl.config : {}), ...card, ...(tpl ? { ...tpl.config, template: card.template } : {}) };
  }, [card, doc.templates]);
  const kiosk = params.get('kiosk') === '1' || (cfg && cfg.kiosk);
  const may = mayEdit(rawClient);
  const [tab, setTabRaw] = useState('3d');
  const setTab = (t) => setTabRaw(may ? t : '3d');
  // devices and entities hidden in 3D Captain; the editor sees all of them
  const prefs = tab === '3d' ? doc.captainDisplay : null;
  const client = useMemo(() => displayed(rawClient, prefs), [rawClient, prefs]);
  const [view, setViewRaw] = useState({ mode: 'house', floorId: null, roomId: null, site: false });
  const [panelRaw, setPanel] = useState(null);
  const panel = !may && ['settings', 'extensions', 'designs', 'styleedit'].includes(panelRaw) ? null : panelRaw;
  const [vacCard, setVacCard] = useState(null); // robot vacuum card (entity id)
  const [mediaCard, setMediaCard] = useState(null); // TV / speaker card: { eid, players } (1.17)
  const [spot, setSpot] = useState(null); // Haushalt Pro „Hier saugen“: { eid, planId, floorId, purpose: 'clean' | 'cal0' | 'cal1', pt }
  const [roomSel, setRoomSel] = useState(null);
  const [camera, setCamera] = useState(null);
  const [walk, setWalk] = useState(false);
  const [toast, setToast] = useState(null);
  useRuntime(client, tab === '3d');
  if (toastRef) toastRef.current = setToast;
  const [assist, setAssist] = useState(false);
  const [idle, setIdle] = useState(false);
  const [dim, setDim] = useState(false);
  const [haStatus, setHaStatus] = useState('');
  const [ttClient, setTtClient] = useState(null);
  const [look, setLook] = useState(null);
  const [display, setDisplay] = useState(false);
  const [timeTravel, setTimeTravel] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
  const [arrange, setArrange] = useState(false); // Bedienelemente anordnen (arrange.jsx)
  const [livePos, setLivePos] = useState({}); // positions while dragging, saved on release
  const [wxPreview, setWxPreview] = useState(null);
  const [moveMode, setMoveMode] = useState(false);
  const [viewBar, setViewBar] = useState(false);
  const [fps, setFps] = useState(0);
  const [announce, setAnnounce] = useState(null);
  const announceT = useRef(null);
  // cameras that pop up for 20 s on motion
  const popupT = useRef(null);
  useEffect(() => {
    if (cfg && cfg.compact) return;
    const cams = doc.plans.flatMap((p) => p.devices || []).filter((d) => d.kind === 'camera' && d.popup && d.motion && d.entity);
    if (!cams.length) return;
    const last = {}; for (const c of cams) last[c.motion] = (client.states[c.motion] || {}).state;
    return client.on(() => {
      for (const c of cams) {
        const s = (client.states[c.motion] || {}).state;
        if (s === 'on' && last[c.motion] !== 'on') { setCamera(c.entity); clearTimeout(popupT.current); popupT.current = setTimeout(() => setCamera((cur) => (cur === c.entity ? null : cur)), 20000); }
        last[c.motion] = s;
      }
    });
  }, [doc.plans, client]);
  const moveObject = (hit, mv) => {
    if (!hit) { setMoveMode(false); return; }
    const list = hit.type === 'device' ? 'devices' : 'furniture';
    const r2 = (v) => Math.round(v * 100) / 100;
    setDoc((d) => ({ ...d, plans: d.plans.map((p) => {
      if (p.id !== hit.planId) return p;
      if (p.locked) { setToast('Der Grundriss ist gesperrt – im Editor entsperren.'); return p; }
      return { ...p, [list]: p[list].map((o) => (o.id === hit.id && !o.fixed ? { ...o, x: r2(o.x + mv.dx), y: r2(o.y + mv.dy), ...(list === 'furniture' && mv.drot ? { rot: r2((o.rot || 0) + mv.drot) } : {}) } : o)) };
    }) }));
  };
  const toggleFullscreen = (e) => {
    const el = e.currentTarget.closest('.np-app');
    try { if (document.fullscreenElement) document.exitFullscreen(); else if (el && el.requestFullscreen) el.requestFullscreen(); } catch {}
  };
  const [styleOverride, setStyleOverride] = useState(null);
  const [styleFrom, setStyleFrom] = useState('neon');
  const sceneRef = useRef(null);
  const startView = useRef(null);

  // settings as this screen sees them
  const rootRef = useRef(null);
  chosenLanguage(rawClient, doc.settings?.language);
  const lang = resolveLanguage(doc.settings && doc.settings.language, client);
  setLanguage(lang);
  useEffect(() => translateTree(rootRef.current), [lang, rootRef.current]);
  // "Automatisch" stepped down because the picture stuttered: say so once
  useEffect(() => { const el = rootRef.current; if (!el) return; const h = (e) => setToast('Leistung automatisch auf „' + ({ medium: 'Ausgewogen', low: 'Sparsam' }[e.detail.quality] || e.detail.quality) + '“ gestellt (' + e.detail.fps + ' Bilder/s). Ändern: Menü → Leistung.'); el.addEventListener('fab3d-perf', h); return () => el.removeEventListener('fab3d-perf', h); }, [rootRef.current]);
  // the ⋯ next to a robot vacuum (room panel, central) opens the vacuum card
  useEffect(() => { const el = rootRef.current; if (!el) return; const h = (e) => e.detail && e.detail.entityId && setVacCard(e.detail.entityId); el.addEventListener('fab3d-vacuum', h); return () => el.removeEventListener('fab3d-vacuum', h); }, [rootRef.current]);
  // display settings can live on this device only (wall tablet vs. PC); the rest stays shared in Home Assistant
  const [dev, setDev] = useState(() => { try { return JSON.parse(localStorage.getItem('fab3d:device-view') || 'null') || { on: false, s: {} }; } catch (e) { return { on: false, s: {} }; } });
  const saveDev = (d) => { setDev(d); try { localStorage.setItem('fab3d:device-view', JSON.stringify(d)); } catch (e) {} };
  // Leistung (1.21) always belongs to this device: a slow wall tablet runs "Sparsam" while the PC stays on "Hoch".
  // Order: the card's own option → this device → the old shared setting → automatic.
  const [perf, setPerfState] = useState(() => { try { return localStorage.getItem('fab3d:perf') || ''; } catch (e) { return ''; } });
  const setPerf = (q) => { setPerfState(q); try { localStorage.setItem('fab3d:perf', q); localStorage.removeItem('fab3d:perf-auto'); } catch (e) {} };
  const perfMode = (cfg && cfg.quality && cfg.quality !== 'auto' && cfg.quality) || perf || doc.settings.quality || 'auto';
  const baseSettings = useMemo(() => ({ ...(dev.on ? { ...doc.settings, ...dev.s } : doc.settings), quality: perfMode }), [doc.settings, dev, perfMode]);
  // the Captain view: temperatures and room tints over the house
  const [heat, setHeat] = useState(false);
  const [appearance, setAppearanceState] = useState(() => { try { return localStorage.getItem('fab3d:appearance') || 'default'; } catch (e) { return 'default'; } });
  const setAppearance = (v) => { setAppearanceState(v); try { localStorage.setItem('fab3d:appearance', v); } catch (e) {} };
  const sheetRef = useRef(null); // opens the sheets of the tablet view
  const tablet = useTablet(client, host === 'panel' && !kiosk && !cfg, doc.settings);
  const light = appearance === 'light' || (appearance === 'auto' && !(client.hass?.themes?.darkMode ?? matchMedia('(prefers-color-scheme: dark)').matches));
  const settings = useMemo(() => {
    let s = baseSettings;
    if (cfg) s = { ...s, ...(cfg.theme ? { style: cfg.theme, autoStyle: false } : {}), ...(cfg.accent ? { accent: cfg.accent } : {}), ...(cfg.quality ? { quality: cfg.quality } : {}), ...(cfg.idle_return != null ? { idleReturn: cfg.idle_return } : {}), ...(cfg.night ? { nightDim: cfg.night } : {}), ...(cfg.style_entity ? { styleEntity: cfg.style_entity } : {}) };
    if (styleOverride) s = { ...s, style: styleOverride, autoStyle: false };
    return { ...s, quality: perfMode, ...design(tablet.view, s), ...(heat ? { captain: true, heatmap: 'temperature', showLabels: true, showTemps: true, roomHeat: true, labels: 'important' } : {}) };
  }, [baseSettings, cfg, styleOverride, heat, tablet.view]);
  useEffect(() => { if (!settings.fps) return; const t = setInterval(() => setFps(sceneRef.current ? sceneRef.current.fps || 0 : 0), 1000); return () => clearInterval(t); }, [settings.fps]);
  const setSettings = (s) => {
    // the quality never goes into the shared plan: it is this device's (see perf above)
    if (s && 'quality' in s) { if (s.quality !== perfMode) setPerf(s.quality); s = { ...s }; if ('quality' in doc.settings) s.quality = doc.settings.quality; else delete s.quality; }
    if (!dev.on) return setDoc((d) => ({ ...d, settings: s }));
    // device keys go to this device, everything else to the shared plan
    const loc = { ...dev.s }, shared = { ...s };
    for (const k of DEVICE_KEYS) { if (k in s) loc[k] = s[k]; if (k in doc.settings) shared[k] = doc.settings[k]; else delete shared[k]; }
    if (JSON.stringify(loc) !== JSON.stringify(dev.s)) saveDev({ on: true, s: loc });
    if (JSON.stringify(shared) !== JSON.stringify(doc.settings)) setDoc((d) => ({ ...d, settings: shared }));
  };
  const setSetting = (k, v) => setSettings({ ...baseSettings, [k]: v });
  const setDeviceView = (on) => saveDev(on ? { on: true, s: Object.fromEntries(DEVICE_KEYS.filter((k) => k in baseSettings).map((k) => [k, baseSettings[k]])) } : { on: false, s: {} });

  const activePlanId = (cfg && cfg.plan && cfg.plan !== 'site' && doc.plans.find((p) => p.id === cfg.plan || p.name === cfg.plan) || {}).id || doc.activePlan;
  const basePlan = doc.plans.find((p) => p.id === activePlanId) || doc.plans[0];
  const roomFilter = cfg && cfg.rooms && cfg.rooms.length ? cfg.rooms : null;
  const plans = useMemo(() => project(roomFilter ? doc.plans.map((p) => (p.id === basePlan.id ? filterPlanRooms(p, roomFilter) : p)) : doc.plans, client, prefs), [doc.plans, roomFilter && roomFilter.join(','), basePlan.id, client, prefs]);
  const plan = plans.find((p) => p.id === basePlan.id);
  const floors = sortedFloors(plan);
  const sunState = client.states['sun.sun'];
  const sunKey = sunState ? sunState.state + Math.round((sunState.attributes.elevation || 0) / 3) : '';
  const helperSt = settings.styleEntity ? client.states[settings.styleEntity] : null;
  const style = useMemo(() => resolveStyle(settings, sunState, helperSt), [settings, sunKey, helperSt && helperSt.state, settings.styleSwitch === 'time' ? Math.floor(Date.now() / 60000) : 0]);
  const setView = useCallback((v) => setViewRaw((cur) => ({ ...cur, ...v, nonce: Math.random() })), []);
  const vc = ttClient || client;

  // start view: URL (standalone kiosk) or card options
  useEffect(() => {
    const p = cfg ? null : params.get('plan');
    if (p && doc.plans.find((x) => x.id === p)) setDoc((d) => ({ ...d, activePlan: p }));
    const f = cfg ? cfg.floor : params.get('floor'), r = cfg ? cfg.room || (roomFilter && roomFilter.length === 1 ? roomFilter[0] : null) : params.get('room');
    let v = { mode: 'house', floorId: null, roomId: null, site: !!(cfg && cfg.plan === 'site') };
    const room = r && plan.rooms.find((x) => x.id === r || x.name.toLowerCase() === String(r).toLowerCase());
    const floor = f && plan.floors.find((x) => x.id === f || x.name.toLowerCase() === String(f).toLowerCase());
    if (room) v = { mode: 'room', floorId: room.floorId, roomId: room.id };
    else if (floor) v = { mode: 'floor', floorId: floor.id, roomId: null };
    else if (roomFilter && plan.floors.length === 1) v = { mode: 'floor', floorId: plan.floors[0].id, roomId: null };
    else if (settings.startFloor && plan.floors.find((x) => x.id === settings.startFloor)) v = { mode: 'floor', floorId: settings.startFloor, roomId: null };
    startView.current = v;
    setView(v);
    if (!cfg && params.get('style')) setStyleOverride(params.get('style'));
  }, []);

  // idle: back to the start view, orbit, dim at night
  useEffect(() => {
    let last = Date.now();
    const poke = () => { last = Date.now(); if (idle) setIdle(false); if (dim) setDim(false); };
    const tick = () => {
      const quiet = (Date.now() - last) / 1000;
      if (settings.idleReturn > 0 && quiet > settings.idleReturn && !idle) {
        setIdle(true); setPanel(null); setRoomSel(null); setWalk(false); sheetRef.current?.(0);
        setView(tablet.view ? startOf(settings, plan, startView.current) : startView.current || { mode: 'house', floorId: null, roomId: null });
      } else if (!settings.idleReturn && settings.orbitIdle && quiet > 60 && !idle) setIdle(true);
      setDim(nightNow(settings.nightDim, client.states['sun.sun']) && quiet > 45);
    };
    window.addEventListener('pointerdown', poke); window.addEventListener('keydown', poke);
    const t = setInterval(tick, 3000);
    return () => { clearInterval(t); window.removeEventListener('pointerdown', poke); window.removeEventListener('keydown', poke); };
  }, [settings, idle, dim]);

  const doLook = (cam, auto) => { const sc = sceneRef.current; if (!sc) return; if (cam.planId !== doc.activePlan && !cfg) { if (auto) showPlan(cam.planId); else setDoc((d) => ({ ...d, activePlan: cam.planId })); } setWalk(false); setPanel(null); if (sc.lookThrough(cam.planId, cam.id)) setLook({ cam, auto }); };
  const exitLook = () => { if (sceneRef.current) sceneRef.current.exitLook(); setLook(null); };
  useEffect(() => { if (!look || !look.auto) return; const t = setTimeout(exitLook, 25000); return () => clearTimeout(t); }, [look]);
  useDirector({ client, settings, plans, sceneRef, onLook: doLook, onFocus: (pid, eid) => sceneRef.current && sceneRef.current.focusEntity(pid, eid), toast: setToast });
  useMusicFollow({ client, settings, plans, sceneRef, toast: setToast });
  // ---- robot vacuum: clean right here (tap a spot in 3D) and its two-point calibration
  const vacCal = (eid) => (((settings.addon || {}).household || {}).vacuumCal || {})[eid] || null;
  const setVacCal = (eid, cal) => { const ad = baseSettings.addon || {}, hh = ad.household || {}; setSettings({ ...baseSettings, addon: { ...ad, household: { ...hh, vacuumCal: { ...(hh.vacuumCal || {}), [eid]: cal } } } }); };
  const vacWhere = (eid) => {
    for (const p of plans) { const o = [...(p.devices || []), ...(p.furniture || [])].find((x) => x.entity === eid); if (o) return { planId: p.id, floorId: o.floorId }; }
    const f = floors.find((x) => x.id === view.floorId) || floors[0];
    return { planId: plan.id, floorId: f && f.id };
  };
  const startSpot = (eid, purpose) => { setVacCard(null); setPanel(null); setSpot({ eid, purpose, ...vacWhere(eid) }); };
  const endSpot = (reopen) => { const sc = sceneRef.current; if (sc) sc.clearSpot(); const e = spot && spot.eid; setSpot(null); if (reopen && e) setVacCard(e); };
  const onSpotPick = (pt) => {
    if (!spot) return;
    if (spot.purpose === 'clean') { setSpot({ ...spot, pt }); const sc = sceneRef.current; if (sc) sc.markSpot(spot.planId, spot.floorId, pt); return; }
    const i = spot.purpose === 'cal1' ? 1 : 0, cal = vacCal(spot.eid) || { pairs: [{}, {}] };
    const pairs = [0, 1].map((j) => ({ ...((cal.pairs || [])[j] || {}) })); pairs[i].p = pt;
    setVacCal(spot.eid, { ...cal, pairs }); setToast('Punkt ' + (i + 1) + ' gesetzt: ' + pt.map((v) => v.toFixed(2)).join(' / ') + ' m'); endSpot(true);
  };
  const cleanSpot = () => {
    const r = spot && spot.pt && planToRobot(vacCal(spot.eid), spot.pt);
    if (!r) { setToast('Erst einmessen: zwei Punkte in der Saugroboter-Karte.'); return; }
    const reg = client._entityReg && client._entityReg[spot.eid];
    const [d, sv, data, target] = spotCleanCall(reg && reg.platform, spot.eid, r);
    client.callService(d, sv, data, target).then(() => setToast('🧹 Saugt jetzt an dieser Stelle')).catch(() => setToast('Saugen an der Stelle ging nicht.'));
    endSpot(false);
  };
  const alerts = useMemo(() => computeAlerts(plans, client, { ...settings.warn, weatherEntity: settings.addon?.weather?.entity }), [client.version, plans, settings.warn, settings.addon]);

  const openRoom = (room) => { setRoomSel(room.id); setPanel('room'); };
  const room = roomSel && plan.rooms.find((r) => r.id === roomSel);
  const vacuums = Object.keys(client.states).filter((e) => e.startsWith('vacuum.'));
  const goHouse = () => { setView({ mode: 'house', floorId: null, roomId: null, site: false }); setPanel(null); };
  const goFloor = (f) => { setView({ mode: 'floor', floorId: f.id, roomId: null, site: false }); if (panel === 'room') setPanel(null); };
  const goRoom = (r) => { setView({ mode: 'room', floorId: r.floorId, roomId: r.id, site: false }); openRoom(r); };
  const goBack = () => { if (view.mode === 'room') { const f = plan.floors.find((x) => x.id === view.floorId); if (f) goFloor(f); else goHouse(); } else goHouse(); };

  // far: asked for by an automation, not by the person at this screen – nothing is stored then
  const onSearchPick = (r, far) => {
    setPanel(null);
    if (r.planId !== doc.activePlan && !cfg) { if (far) showPlan(r.planId); else setDoc((d) => ({ ...d, activePlan: r.planId })); }
    if (r.room) setView({ mode: 'room', floorId: r.room.floorId, roomId: r.room.id });
    if (r.type === 'room') openRoom(r.room);
    if (r.entity) setTimeout(() => sceneRef.current && sceneRef.current.focusEntity(r.planId, r.entity), 950);
  };

  const runAssist = async (text, far) => {
    const t = (text || '').trim(); if (!t) return;
    const low = t.toLowerCase();
    const m = doc.plans.flatMap((p) => p.rooms.map((r) => ({ p, r }))).find(({ r }) => low.includes(r.name.toLowerCase()));
    const here = view.roomId && plan.rooms.find((r) => r.id === view.roomId) || (cfg && cfg.voice_area && plan.rooms.find((r) => r.area === cfg.voice_area));
    if (/^(zeig|zeige|öffne|geh zu|show)/.test(low) && m) { onSearchPick({ type: 'room', planId: m.p.id, room: m.r }, far); setToast('Zeige ' + m.r.name); return; }
    if (/^(wo ist|where is)/.test(low)) {
      const q = low.replace(/^(wo ist|where is) (der |die |das |mein |meine |the |my )?/, '').replace(/\?$/, '').trim();
      const res = searchEntities(client, doc.plans, q);
      if (res[0]) { onSearchPick(res[0], far); setToast(res[0].label + ' ist in ' + (res[0].sub || '?')); return; }
    }
    if (/licht(er)? (an|aus)$/.test(low) && (m || here)) {
      const target = m ? m.r : here; const pl = m ? m.p : plan;
      const on = /an$/.test(low); const ids = roomLights(client, pl, target);
      if (ids.length) { client.callService('light', on ? 'turn_on' : 'turn_off', {}, { entity_id: ids }); setToast('Licht ' + (on ? 'an' : 'aus') + ': ' + target.name); return; }
    }
    if (/(alles aus|everything off)/.test(low) && (m || here)) {
      const target = m ? m.r : here; const ids = Object.keys(client.states).filter((e) => client.areaOf(e) === target.area && /^(light|switch|media_player|fan)\./.test(e));
      if (ids.length) { client.callService('homeassistant', 'turn_off', {}, { entity_id: ids }); setToast('Alles aus: ' + target.name); return; }
    }
    if (/(saug|staubsaug|vacuum)/.test(low) && (m || here) && vacuums[0]) {
      const target = m ? m.r : here;
      if (target.vacuumSegment) client.callService('vacuum', 'send_command', { command: 'app_segment_clean', params: String(target.vacuumSegment).split(',').map((x) => +x) }, { entity_id: vacuums[0] });
      else client.callService('vacuum', 'start', {}, { entity_id: vacuums[0] });
      setToast('Sauge ' + target.name); return;
    }
    if (/^(style|design|3d captain style)/.test(low)) {
      const entry = Object.entries(allStyles(baseSettings)).find(([k, s]) => low.includes(s.name.toLowerCase()) || low.includes(k));
      if (entry) { if (far) setStyleOverride(entry[0]); else setSettings({ ...baseSettings, style: entry[0], autoStyle: false }); setToast('Style: ' + entry[1].name); return; }
    }
    try { setToast((await client.assist(t, 'de')) || 'Erledigt.'); } catch (e) { setToast('Assist: ' + e.message); }
  };

  // commands from HA services (fab3d.show / ask / set_style / reload_screens)
  cmdRef.current = (ev) => {
    if (ev.cmd === 'reload') { location.reload(); return; }
    if (ev.cmd === 'style') { setStyleOverride(ev.style); return; }
    if (ev.cmd === 'ask') { runAssist(ev.text, true); return; }
    if (ev.cmd === 'announce') {
      setAnnounce(ev.message); clearTimeout(announceT.current); announceT.current = setTimeout(() => setAnnounce(null), Math.max(6000, String(ev.message).length * 120));
      try { if (ev.speak !== false && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(ev.message); u.lang = (client.language || 'de-DE'); window.speechSynthesis.speak(u); } } catch (e) {}
      return;
    }
    if (ev.cmd === 'show') {
      const pl = (ev.plan && doc.plans.find((p) => p.id === ev.plan || p.name.toLowerCase() === String(ev.plan).toLowerCase())) || plan;
      if (pl.id !== doc.activePlan && !cfg) showPlan(pl.id);
      const r = ev.room && pl.rooms.find((x) => x.id === ev.room || x.name.toLowerCase() === String(ev.room).toLowerCase());
      const f = ev.floor && pl.floors.find((x) => x.id === ev.floor || x.name.toLowerCase() === String(ev.floor).toLowerCase());
      if (r) goRoom(r); else if (f) goFloor(f);
      if (ev.entity_id) setTimeout(() => sceneRef.current && sceneRef.current.focusEntity(pl.id, ev.entity_id), 900);
      if (ev.camera && sceneRef.current) { const cam = sceneRef.current.cameraDevices().find((c) => c.entity === ev.camera); if (cam) doLook(cam, 'Automation'); else setCamera(ev.camera); }
    }
  };

  const exportDoc = () => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = '3d-captain-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    try { navigator.clipboard.writeText(JSON.stringify(doc)).then(() => setToast('Export gestartet und in die Zwischenablage kopiert.')); } catch (e) {}
  };
  const importDoc = async (file) => {
    try { const d = normalizeDoc(JSON.parse(await file.text())); setDoc(d); setToast('Importiert: ' + d.plans.map((p) => p.name).join(', ')); }
    catch (e) { setToast('Import fehlgeschlagen: ' + e.message); }
  };

  // ---------------------------------------------------------------- editor tab
  // the parts of the top bar only the panel has: the tablet view, the Captain view, light or dark
  const top = host === 'panel' && !kiosk ? { theme: appearance, setTheme: setAppearance, tools: tab === '3d' && <>
    <Switch ui={tablet} home={goHouse} />
    <button className="captain-toggle" title="Captain-Ansicht" aria-pressed={heat} onClick={() => setHeat((v) => !v)}>Captain</button>
  </> } : {};
  const editorTab = may && tab === 'editor' && !cfg && (
    <div className="fx-overlay">
      <TopBar {...top} plans={doc.plans} activePlan={doc.activePlan} onPlan={(id) => setDoc((d) => ({ ...d, activePlan: id }))} tab={tab} setTab={setTab} onSettings={() => { setTab('3d'); setPanel('settings'); }} />
      <div className="fx-below"><Editor doc={doc} setDoc={setDoc} client={client} look={tablet.view ? { settings, style } : null} onClose={() => setTab('3d')} toast={setToast} store={store} onArrange={tablet.view ? null : () => { setTab('3d'); setPanel(null); setUiHidden(false); setArrange('editor'); }} perf={perfMode} onPerf={setPerf} /></div>
    </div>
  );

  // ---------------------------------------------------------------- 3D
  const menu = menuLook(appearance === 'default' ? settings : { ...settings, menuTheme: light ? 'light' : 'dark', menuColor: '' }, style); // Liquid Glass / Milchglas, hell/dunkel/eigene Farbe, Durchsichtigkeit (Editor → Plan → Aussehen)
  const showChrome = !tablet.view && tab === '3d' && !uiHidden && !(kiosk && (params.get('hideui') === '1' || (cfg && cfg.hide_ui)));
  const showTop = showChrome && !cfg;
  const showFloorBar = showChrome && (!cfg || cfg.header !== false) && !(cfg && roomFilter && roomFilter.length === 1);
  const noRooms = !plan.rooms.length;
  // where the controls sit: their own place unless moved (settings.uiPos, arrange.jsx) – in the panel and in dashboard cards
  const P = cfg && (cfg.fixed_layout || cfg.layout === 'fixed') ? {} : { ...(settings.uiPos || {}), ...livePos }; // cards too (1.17); card option fixed_layout: true keeps the fixed order
  const place = (id, el, cls) => (P[id] ? <Free id={id} pos={P[id]} className={cls}>{el}</Free> : el);
  const savePos = (id, p) => { const next = { ...(baseSettings.uiPos || {}) }; if (p) next[id] = p; else delete next[id]; setSetting('uiPos', Object.keys(next).length ? next : undefined); setLivePos({}); };
  const homeBtn = <button className={'fx-pill fx-homebtn' + (panel === 'home' || panel === 'heating' ? ' sel' : '')} title="Licht, Heizung und Rollläden im ganzen Haus" onClick={() => { setDisplay(false); setPanel(panel === 'home' || panel === 'heating' ? null : 'home'); }}>🏠 Zuhause</button>;
  const displayEl = (
    <div className="fx-rel fx-dispwrap">
      <button className={'fx-pill' + (display ? ' sel' : '')} onClick={() => setDisplay(!display)}>Anzeige ▾</button>
      {display && <DisplayMenu settings={baseSettings} set={setSetting} setMany={(o) => setSettings({ ...baseSettings, ...o })} onClose={() => setDisplay(false)} onToggleRoof={() => sceneRef.current && sceneRef.current.toggleRoof()} client={vc} wxPreview={wxPreview} setWxPreview={setWxPreview} onCameras={() => setPanel('cams')} deviceView={dev.on} setDeviceView={setDeviceView} />}
    </div>
  );
  const timeBtn = modOn(settings, 'timetravel') && <button className={'fx-pill fx-timebtn' + (timeTravel ? ' sel' : '')} onClick={() => { setPanel(null); setTimeTravel(!timeTravel); }}>⏪ Zeitreise</button>;
  const Settings = tablet.view ? SettingsPage : SettingsPanel;
  const showClock = settings.clock || (arrange && !cfg);
  return (
    <div ref={rootRef} key={'lang-' + lang} className={(tablet.view && tab === '3d' ? 'tc tc-' + tablet.view + ' ' : tablet.view && tab === 'editor' ? 'te te-' + tablet.view + ' ' : '') + 'np-app fx-lbl-' + (settings.labels || 'important') + ' fx-ls-' + (settings.labelSize || 'm') + ' fx-dock-' + (settings.dock || 'right') + (view.mode === 'room' ? ' fx-inroom' : '') + (settings.showValues ? ' fx-values' : '') + ' fx-host-' + host + (style.solid ? ' light-ui' : '') + (cfg ? ' fx-card' : '') + (panel && !['search', 'camwall', 'cams'].includes(panel) ? ' fx-panel-open' : '') + (settings.holograms === false ? ' fx-noholo' : '') + (showChrome && !(cfg && (cfg.no_chips || cfg.chips === false)) && visibleChips(vc, settings).length ? ' fx-haschips' : '') + (settings.barWrap ? ' fx-barwrap' : '') + menu.cls + (heat ? ' captain-view' : '') + (appearance === 'default' ? '' : light ? ' cc-light' : ' cc-dark')} style={{ '--accent': style.solid ? '#00b8d4' : style.edge, '--fx-rname': (settings.roomNameSize || 100) / 100, ...menu.vars }}>
      <View3D client={vc} plans={plans} activePlanId={plan.id} settings={wxPreview ? { ...settings, weatherPreview: wxPreview } : settings} style={style} view={view} setView={setView}
        onRoom={openRoom} onCamera={setCamera} onVacuum={setVacCard} onMedia={(eid, players) => setMediaCard({ eid, players })} walk={walk} setWalk={setWalk} sceneRef={sceneRef} idle={idle} onFloorCard={(fid) => { const f = plan.floors.find((x) => x.id === fid); if (f) goFloor(f); }} moveMode={moveMode} onMoveObject={moveObject} spot={spot} onSpot={onSpotPick} />
      {spot && <div className="np-spotbar"><span>📍 {spot.pt ? 'Hier saugen? 1,5 × 1,5 m um die Stelle' : spot.purpose === 'clean' ? 'Tippe die Stelle an, an der gesaugt werden soll' : 'Tippe Punkt ' + (spot.purpose === 'cal1' ? 2 : 1) + ' der Einmessung im 3D an'}</span>{spot.pt && <button className="np-primary" onClick={cleanSpot}>🧹 Saugen</button>}{spot.pt && <button onClick={() => { const sc = sceneRef.current; if (sc) sc.clearSpot(); setSpot({ ...spot, pt: null }); }}>Andere Stelle</button>}<button onClick={() => endSpot(spot.purpose !== 'clean')}>Abbrechen</button></div>}
      {tablet.view && tab === '3d' && !walk && !spot && !uiHidden && <Tablet ui={tablet} client={client} plan={plan} plans={doc.plans} setDoc={setDoc} home={goHouse} room={goRoom} tab={setTab} settings={() => setPanel('settings')} heat={heat} toggle={setHeat} view={view} show={setView} panel={panel}
        board={{ sheet: sheetRef, perf: { value: perf || doc.settings.quality || 'auto', set: setPerf }, client, settings, display: doc.captainDisplay, Chips: StatusChips, press: runCustomButton, value: formatState, save: may ? (patch) => setDoc((d) => ({ ...d, settings: { ...d.settings, ...patch } })) : null }} />}
      {showTop && <TopBar {...top} plans={doc.plans} activePlan={doc.activePlan} onPlan={(id) => { setDoc((d) => ({ ...d, activePlan: id })); setView({ mode: 'house', floorId: null, roomId: null, site: false }); }} tab={tab} setTab={setTab} showTabs={!kiosk && may} onSettings={may && (() => setPanel(panel === 'settings' ? null : 'settings'))} onAssist={() => setAssist(!assist)} assist={assist} onViewBar={tab === '3d' && !cfg && may ? () => setViewBar(!viewBar) : null} viewBarOpen={viewBar} />}
      {showTop && viewBar && tab === '3d' && !cfg && <ViewBar settings={baseSettings} setSettings={setSettings} onMore={() => setPanel('designs')} onSaveStart={() => { const sc = sceneRef.current; if (!sc) return; const cam = sc.currentCam(); if (view.mode === 'room' && view.roomId) setDoc((d) => ({ ...d, plans: d.plans.map((p) => (p.id === plan.id ? { ...p, rooms: p.rooms.map((r) => (r.id === view.roomId ? { ...r, startCam: cam } : r)) } : p)) })); else if (view.mode === 'floor' && view.floorId) setDoc((d) => ({ ...d, plans: d.plans.map((p) => (p.id === plan.id ? { ...p, floors: p.floors.map((f) => (f.id === view.floorId ? { ...f, startCam: cam } : f)) } : p)) })); else setSettings({ ...baseSettings, startCam: cam }); setToast('Startansicht gemerkt.'); }} onResetStart={() => { if (view.mode === 'room' && view.roomId) setDoc((d) => ({ ...d, plans: d.plans.map((p) => (p.id === plan.id ? { ...p, rooms: p.rooms.map((r) => (r.id === view.roomId ? { ...r, startCam: undefined } : r)) } : p)) })); else if (view.mode === 'floor' && view.floorId) setDoc((d) => ({ ...d, plans: d.plans.map((p) => (p.id === plan.id ? { ...p, floors: p.floors.map((f) => (f.id === view.floorId ? { ...f, startCam: undefined } : f)) } : p)) })); else { const { startCam, ...rest } = baseSettings; setSettings(rest); } setToast('Standard-Startansicht.'); }} />}
      {showFloorBar && <FloorBar plan={plan} view={view} onAll={goHouse} onFloor={goFloor} onRoom={goRoom} showSite={doc.plans.length > 1 && !cfg} onSite={() => setView({ site: true, mode: 'house' })} onMenu={() => setPanel(panel === 'central' ? null : 'central')} wrap={!!settings.barWrap} onWrap={() => setSetting('barWrap', !settings.barWrap)} />}
      {showChrome && !(cfg && (cfg.no_chips || cfg.chips === false)) && place('chips', <StatusChips client={vc} settings={settings} />)}
      {showChrome && !cfg && modOn(settings, 'energy') && place('quick',
        <div className="fx-quick">
          <button className={settings.flowLines !== false ? 'on' : ''} title={'Leuchtende Leitungen vom Zähler zu den Verbrauchern ein- oder ausblenden (' + (settings.flowLines !== false ? 'an' : 'aus') + ')'} onClick={() => setSetting('flowLines', settings.flowLines === false)}>⚡</button>
          <button className={settings.holograms !== false ? 'on' : ''} title="Hologramme der Anlage und der Geräte ein- oder ausblenden" onClick={() => setSetting('holograms', settings.holograms === false)}>◫</button>
        </div>
      )}
      {showChrome && !(cfg && (cfg.compact || roomFilter)) && floors.length > 0 && <FloorThumbs client={vc} plan={plan} view={view} onFloor={goFloor} onAll={goHouse} small={!!settings.thumbsSmall} onSmall={() => setSetting('thumbsSmall', !settings.thumbsSmall)} below={!cfg && modOn(settings, 'energy')} />}
      {showChrome && (
        <>
          {place('tools', <div className="fx-left-bottom">
            <button className={'fx-round' + (panel === 'central' ? ' sel' : '')} title="Zentrale" onClick={() => setPanel(panel === 'central' ? null : 'central')}>☆</button>
            <button className={'fx-round' + (panel === 'search' ? ' sel' : '')} title="Wo ist …?" onClick={() => setPanel(panel === 'search' ? null : 'search')}>⌕</button>
            <button className="fx-round" title="Knöpfe ausblenden" onClick={() => setUiHidden(true)}>👁</button>
            {doc.plans.length > 1 && <button className={'fx-round' + (panel === 'overview' ? ' sel' : '')} title="Alle Grundrisse" onClick={() => setPanel(panel === 'overview' ? null : 'overview')}>▦</button>}
            <button className="fx-round" title="Vollbild" onClick={toggleFullscreen}>⛶</button>
            {!cfg && may && <button className={'fx-round' + (moveMode ? ' sel' : '')} title="Möbel verschieben" onClick={() => setMoveMode(!moveMode)}>✥</button>}
            {!cfg && may && <button className={'fx-round' + (arrange ? ' sel' : '')} title="Bedienelemente anordnen" onClick={() => { setPanel(null); setDisplay(false); setArrange(arrange ? false : true); }}>⊹</button>}
          </div>)}
          {place('walk', <div className="fx-right-top">
            <button className={'fx-pill' + (walk ? ' sel' : '')} onClick={() => { setPanel(null); setWalk(!walk); }}>🚶 Rundgang</button>
          </div>)}
          {may && place('designs', <button className={'fx-designs' + (panel === 'designs' ? ' sel' : '')} onClick={() => setPanel(panel === 'designs' ? null : 'designs')}>🎨 Designs ▸</button>)}
          <div className="fx-bottom">
            {!P.home && homeBtn}
            {!P.display && displayEl}
            {!P.time && timeBtn}
            {view.mode !== 'house' && <button className="fx-pill" onClick={goBack}>Zurück</button>}
            {(cfg ? cfg.voice : false) && <button className={'fx-pill' + (assist ? ' sel' : '')} onClick={() => setAssist(!assist)}>🎙</button>}
          </div>
          {P.home && place('home', homeBtn)}
          {P.display && place('display', displayEl, P.display.y < 50 ? 'fx-open-down' : '')}
          {P.time && timeBtn && place('time', timeBtn)}
          {showClock && place('clock', <Clock corner={settings.clock === true || !settings.clock ? 'br' : settings.clock} />)}
          {arrange && <ArrangeLayer rootRef={rootRef} pos={P} onLive={(id, p) => setLivePos((l) => ({ ...l, [id]: p }))} onCommit={savePos} onReset={(id) => savePos(id, null)} onResetAll={() => { setLivePos({}); setSetting('uiPos', undefined); }} onDone={() => setArrange(false)} onEditor={arrange === 'editor' ? () => { setArrange(false); setTab('editor'); } : null} />}
          {settings.fps && <div className="fx-fps">{fps} FPS</div>}
        </>
      )}
      {uiHidden && <button className="fx-round fx-unhide" title="Knöpfe zeigen" onClick={() => setUiHidden(false)}>👁</button>}
      {noRooms && !cfg && <div className="fx-empty"><h2>Noch kein Grundriss</h2><p>{may ? 'Zeichne dein Zuhause im Editor – oder lege Etagen und Räume direkt aus Home Assistant an.' : 'Ein Administrator kann den Grundriss im Editor anlegen.'}</p>{may && <button className="np-primary" onClick={() => setTab('editor')}>✏️ Zum Editor</button>}</div>}
      <AlertBanner alerts={alerts} onJump={(a) => { if (!a.roomId) return; if (a.planId && a.planId !== doc.activePlan && !cfg) setDoc((d) => ({ ...d, activePlan: a.planId })); setView({ mode: 'room', floorId: a.floorId, roomId: a.roomId, site: false }); const pl = doc.plans.find((p) => p.id === a.planId); const r = pl && pl.rooms.find((x) => x.id === a.roomId); if (r) openRoom(r); }} />
      {client.demo && !cfg && <div className="np-demo-badge">Demo · Beispieldaten</div>}
      {panel === 'search' && <SearchBox client={vc} plans={doc.plans} onPick={onSearchPick} onClose={() => setPanel(null)} />}
      {panel === 'room' && room && <RoomPanel2 client={vc} plan={plan} room={room} vacuums={vacuums} onCamera={setCamera} onWalk={() => { setPanel(null); setWalk(true); }} onClose={() => { setPanel(null); setRoomSel(null); }} />}
      {panel === 'central' && <CentralMenu client={vc} plans={doc.plans} settings={settings} onCamera={setCamera} onClose={() => setPanel(null)} />}
      {announce && <div className="fx-announce" onClick={() => setAnnounce(null)}>📢 {announce}</div>}
      {panel === 'overview' && <PlansOverview client={vc} plans={doc.plans} activePlan={plan.id} alerts={alerts} onPick={(id) => { setDoc((d) => ({ ...d, activePlan: id })); setView({ mode: 'house', floorId: null, roomId: null, site: false }); setPanel(null); }} onClose={() => setPanel(null)} />}
      {panel === 'designs' && <StylesDrawer settings={baseSettings} setSettings={setSettings} onClose={() => setPanel(null)} onEdit={(k) => { setStyleFrom(k); setPanel('styleedit'); }} />}
      {panel === 'styleedit' && <StyleEditor settings={baseSettings} setSettings={setSettings} from={styleFrom} onClose={() => setPanel('designs')} />}
      {panel === 'extensions' && <ModulesPanel settings={baseSettings} setSettings={setSettings} client={client} onClose={() => setPanel(null)} back={() => setPanel('settings')} open={(k) => {
        if (k === 'timetravel') { setPanel(null); setTimeTravel(true); }
        else if (k === 'cockpit' && tablet.view) { setPanel(null); sheetRef.current?.(13); }
        else setPanel(k === 'cockpit' ? 'camwall' : k);
      }} />}
      {panel === 'settings' && <Settings Manager={Manager} favorites={showFavorites(doc.settings)} openSheet={(n) => { setPanel(null); sheetRef.current?.(n); }} onModules={() => setPanel('extensions')} doc={dev.on ? { ...doc, settings: baseSettings } : doc} setSettings={setSettings} client={rawClient} store={store} haStatus={haStatus} setHaStatus={setHaStatus} onClose={() => setPanel(null)} onExport={exportDoc} onImport={importDoc} setDoc={setDoc} toast={setToast}
        onDisconnect={onDisconnect} />}
      {(panel === 'home' || panel === 'heating') && <HomePanel client={vc} plans={plans} tab={panel === 'heating' ? 'heat' : undefined} onClose={() => setPanel(null)} onRoom={(p, r) => { setView({ mode: 'room', floorId: r.floorId, roomId: r.id, site: false }); openRoom(r); }} />}
      {panel === 'cams' && <CameraWall client={vc} placedOnly title="📷 Kameras" getCameras={() => (sceneRef.current ? sceneRef.current.cameraDevices() : [])} onLook={(c) => doLook(c)} onClose={() => setPanel(null)} />}
      {panel === 'camwall' && <CameraWall client={vc} getCameras={() => (sceneRef.current ? sceneRef.current.cameraDevices() : [])} onLook={(c) => doLook(c)} onClose={() => setPanel(null)} />}
      {panel === 'energy' && <EnergyPanel client={vc} sceneRef={sceneRef} onClose={() => setPanel(null)} />}
      {panel === 'sound' && <SoundPanel client={vc} settings={settings} onClose={() => setPanel(null)} />}
      {panel === 'car' && <CarPanel client={vc} settings={settings} plans={doc.plans} onClose={() => setPanel(null)} />}
      {panel === 'household' && <HouseholdPanel client={vc} plans={doc.plans} onClose={() => setPanel(null)} />}
      {panel === 'heat' && <HeatPanel client={vc} settings={settings} plans={doc.plans} onClose={() => setPanel(null)} />}
      {timeTravel && <TimeTravelBar client={client} plans={doc.plans} onClient={setTtClient} onJump={(eid) => sceneRef.current && sceneRef.current.focusEntity(plan.id, eid)} onClose={() => { setTimeTravel(false); setTtClient(null); }} />}
      {look && <LookOverlay client={vc} cam={look.cam} auto={look.auto} onExit={exitLook} />}
      {ttClient && <div className="np-tt-badge">⏪ Vergangenheit – nur ansehen</div>}
      {assist && <AssistBar onSend={runAssist} onClose={() => setAssist(false)} />}
      {camera && <CameraModal client={vc} eid={camera} onClose={() => setCamera(null)} />}
      {mediaCard && <MediaCard client={vc} eid={mediaCard.eid} players={mediaCard.players} onClose={() => setMediaCard(null)} />}
      {vacCard && <VacuumCard client={vc} eid={vacCard} planRooms={plan.rooms} onClose={() => setVacCard(null)} spotOn={modOn(settings, 'household')} cal={vacCal(vacCard)} onCal={may ? (c) => setVacCal(vacCard, c) : null} onSpot={(purpose) => startSpot(vacCard, purpose)} />}
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
      <Note key="note" client={client} />
      {!client.connected && !client.demo && <div className="np-offline">Verbindung zu Home Assistant getrennt – verbinde neu …</div>}
      {dim && <div className="np-dim" />}
      {editorTab}
    </div>
  );
}

function AssistBar({ onSend, onClose }) {
  const [t, setT] = useState('');
  const [listening, setListening] = useState(false);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const listen = () => {
    if (!SR) return;
    try {
      const r = new SR(); r.lang = 'de-DE'; r.interimResults = false;
      r.onresult = (e) => { const txt = e.results[0][0].transcript; setT(txt); onSend(txt); };
      r.onend = () => setListening(false); r.onerror = () => setListening(false);
      setListening(true); r.start();
    } catch (e) { setListening(false); }
  };
  return (
    <form className="np-assist" onSubmit={(e) => { e.preventDefault(); onSend(t); setT(''); }}>
      {SR && <button type="button" className={listening ? 'rec' : ''} onClick={listen} title="Sprechen">🎙</button>}
      <input autoFocus value={t} onChange={(e) => setT(e.target.value)} placeholder="„Zeige Küche“, „Wo ist der Fernseher?“, „Licht aus“, „Style wohnlich“ …" />
      <button type="submit">↵</button>
      <button type="button" onClick={onClose}>✕</button>
    </form>
  );
}

function nightNow(mode, sun) {
  if (!mode || mode === 'off') return false;
  if (mode === 'sun') return sun ? sun.state === 'below_horizon' : false;
  const m = /^(\d\d):(\d\d)-(\d\d):(\d\d)$/.exec(mode); if (!m) return false;
  const now = new Date(); const cur = now.getHours() * 60 + now.getMinutes();
  const a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
  return a > b ? cur >= a || cur < b : cur >= a && cur < b;
}
