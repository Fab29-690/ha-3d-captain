// The 3D Captain app. Runs as standalone page, as HA sidebar panel and inside the dashboard card.
import { setLanguage, resolveLanguage, translateTree } from './i18n.js';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { emptyDoc, freshDoc, normalizeDoc, sortedFloors, filterPlanRooms, uid } from './model.js';
import { resolveStyle, allStyles } from './styles.js';
import { computeAlerts, roomLights, searchEntities, domainOf } from './logic.js';
import View3D from './View3D.jsx';
import Editor from './Editor.jsx';
import { CentralMenu, SearchBox, AlertBanner, CameraModal, SettingsPanel, Toast, useClientVersion } from './ui.jsx';
import { CameraWall, LookOverlay, useDirector, EnergyPanel, SoundPanel, CarPanel, HouseholdPanel, HeatPanel, TimeTravelBar, ModulesPanel, modOn } from './addonsUI.jsx';
import { ViewBar, TopBar, FloorBar, FloorThumbs, DisplayMenu, StylesDrawer, StyleEditor, RoomPanel2, Clock, PlansOverview } from './layout.jsx';
import { MODULES } from './addons3d.js';

const params = new URLSearchParams(location.search);

export default function App({ client, store, card = null, host = 'standalone', onDisconnect }) {
  const [doc, setDocRaw] = useState(null);
  const [loadErr, setLoadErr] = useState('');
  const fromRemote = useRef(false);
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
    if (card) return; // cards never write the plan
    const t = setTimeout(() => store.save(doc).catch((e) => setToast('Speichern fehlgeschlagen: ' + e.message)), 700);
    return () => clearTimeout(t);
  }, [doc]);
  const cmdRef = useRef(null);
  useEffect(() => store.subscribe((ev) => {
    if (ev.event === 'updated') store.load().then((d) => { if (d) { fromRemote.current = true; setDocRaw(normalizeDoc(d)); } }).catch(() => {});
    if (ev.event === 'command' && cmdRef.current) cmdRef.current(ev);
  }), [store]);

  if (!doc) return <div className="np-app fx-loading"><div className="fx-spinner" />{loadErr || '3D Captain lädt …'}</div>;
  return <Main client={client} store={store} card={card} host={host} doc={doc} setDoc={setDoc} cmdRef={cmdRef} onDisconnect={onDisconnect} />;
}

import {useRuntime} from './Twin.jsx';
function Main({ client, store, card, host, doc, setDoc, cmdRef, onDisconnect }) {
  // card options (a card template from the editor wins)
  const cfg = useMemo(() => {
    if (!card) return null;
    const tpl = card.template && doc.templates && doc.templates[card.template];
    return { ...(tpl ? tpl.config : {}), ...card, ...(tpl ? { ...tpl.config, template: card.template } : {}) };
  }, [card, doc.templates]);
  const kiosk = params.get('kiosk') === '1' || (cfg && cfg.kiosk);
  const [tab, setTab] = useState('3d');
  useRuntime(client,tab==='3d');
  const [view, setViewRaw] = useState({ mode: 'house', floorId: null, roomId: null, site: false });
  const [panel, setPanel] = useState(null);
  const [roomSel, setRoomSel] = useState(null);
  const [camera, setCamera] = useState(null);
  const [walk, setWalk] = useState(false);
  const [toast, setToast] = useState(null);
  const [assist, setAssist] = useState(false);
  const [idle, setIdle] = useState(false);
  const [dim, setDim] = useState(false);
  const [haStatus, setHaStatus] = useState('');
  const [ttClient, setTtClient] = useState(null);
  const [look, setLook] = useState(null);
  const [display, setDisplay] = useState(false);
  const [timeTravel, setTimeTravel] = useState(false);
  const [uiHidden, setUiHidden] = useState(false);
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
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('fab3d:appearance') || 'auto'; } catch { return 'auto'; }
  });
  const [systemDark, setSystemDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const change = () => setSystemDark(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  const light = theme === 'light' || (theme === 'auto' && !(client.hass?.themes?.darkMode ?? systemDark));
  const appearance = {theme, change(value) {
    setTheme(value);
    try { localStorage.setItem('fab3d:appearance', value); } catch {}
  }};
  const [captain, setCaptain] = useState(false);
  const lang = resolveLanguage(doc.settings && doc.settings.language, client);
  setLanguage(lang);
  useEffect(() => translateTree(rootRef.current), [lang, rootRef.current]);
  const settings = useMemo(() => {
    let s = doc.settings;
    if (cfg) s = { ...s, ...(cfg.theme ? { style: cfg.theme, autoStyle: false } : {}), ...(cfg.accent ? { accent: cfg.accent } : {}), ...(cfg.quality ? { quality: cfg.quality } : {}), ...(cfg.idle_return != null ? { idleReturn: cfg.idle_return } : {}), ...(cfg.night ? { nightDim: cfg.night } : {}) };
    if (styleOverride) s = { ...s, style: styleOverride, autoStyle: false };
    if (captain) s = {...s, captain: true, heatmap: 'temperature', showLabels: true, showTemps: true, labels: 'important'};
    return s;
  }, [captain, doc.settings, cfg, styleOverride]);
  useEffect(() => { if (!settings.fps) return; const t = setInterval(() => setFps(sceneRef.current ? sceneRef.current.fps || 0 : 0), 1000); return () => clearInterval(t); }, [settings.fps]);
  const setSettings = (s) => setDoc((d) => ({ ...d, settings: s }));
  const setSetting = (k, v) => setSettings({ ...doc.settings, [k]: v });

  const activePlanId = (cfg && cfg.plan && cfg.plan !== 'site' && doc.plans.find((p) => p.id === cfg.plan || p.name === cfg.plan) || {}).id || doc.activePlan;
  const basePlan = doc.plans.find((p) => p.id === activePlanId) || doc.plans[0];
  const roomFilter = cfg && cfg.rooms && cfg.rooms.length ? cfg.rooms : null;
  const plans = useMemo(() => (roomFilter ? doc.plans.map((p) => (p.id === basePlan.id ? filterPlanRooms(p, roomFilter) : p)) : doc.plans), [doc.plans, roomFilter && roomFilter.join(','), basePlan.id]);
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
        setIdle(true); setPanel(null); setRoomSel(null); setWalk(false); setView(startView.current || { mode: 'house', floorId: null, roomId: null });
      } else if (!settings.idleReturn && settings.orbitIdle && quiet > 60 && !idle) setIdle(true);
      setDim(nightNow(settings.nightDim, client.states['sun.sun']) && quiet > 45);
    };
    window.addEventListener('pointerdown', poke); window.addEventListener('keydown', poke);
    const t = setInterval(tick, 3000);
    return () => { clearInterval(t); window.removeEventListener('pointerdown', poke); window.removeEventListener('keydown', poke); };
  }, [settings, idle, dim]);

  const doLook = (cam, auto) => { const sc = sceneRef.current; if (!sc) return; if (cam.planId !== doc.activePlan && !cfg) setDoc((d) => ({ ...d, activePlan: cam.planId })); setWalk(false); setPanel(null); if (sc.lookThrough(cam.planId, cam.id)) setLook({ cam, auto }); };
  const exitLook = () => { if (sceneRef.current) sceneRef.current.exitLook(); setLook(null); };
  useEffect(() => { if (!look || !look.auto) return; const t = setTimeout(exitLook, 25000); return () => clearTimeout(t); }, [look]);
  useDirector({ client, settings, plans, sceneRef, onLook: doLook, onFocus: (pid, eid) => sceneRef.current && sceneRef.current.focusEntity(pid, eid), toast: setToast });
  const alerts = useMemo(() => computeAlerts(plans, client, settings.warn || {}), [client.version, plans, settings.warn]);

  const openRoom = (room) => { setRoomSel(room.id); setPanel('room'); };
  const room = roomSel && plan.rooms.find((r) => r.id === roomSel);
  const vacuums = Object.keys(client.states).filter((e) => e.startsWith('vacuum.'));
  const goHouse = () => { setView({ mode: 'house', floorId: null, roomId: null, site: false }); setPanel(null); };
  const goFloor = (f) => { setView({ mode: 'floor', floorId: f.id, roomId: null, site: false }); if (panel === 'room') setPanel(null); };
  const goRoom = (r) => { setView({ mode: 'room', floorId: r.floorId, roomId: r.id, site: false }); openRoom(r); };
  const goBack = () => { if (view.mode === 'room') { const f = plan.floors.find((x) => x.id === view.floorId); if (f) goFloor(f); else goHouse(); } else goHouse(); };

  const onSearchPick = (r) => {
    setPanel(null);
    if (r.planId !== doc.activePlan && !cfg) setDoc((d) => ({ ...d, activePlan: r.planId }));
    if (r.room) setView({ mode: 'room', floorId: r.room.floorId, roomId: r.room.id });
    if (r.type === 'room') openRoom(r.room);
    if (r.entity) setTimeout(() => sceneRef.current && sceneRef.current.focusEntity(r.planId, r.entity), 950);
  };

  const runAssist = async (text) => {
    const t = (text || '').trim(); if (!t) return;
    const low = t.toLowerCase();
    const m = doc.plans.flatMap((p) => p.rooms.map((r) => ({ p, r }))).find(({ r }) => low.includes(r.name.toLowerCase()));
    const here = view.roomId && plan.rooms.find((r) => r.id === view.roomId) || (cfg && cfg.voice_area && plan.rooms.find((r) => r.area === cfg.voice_area));
    if (/^(zeig|zeige|öffne|geh zu|show)/.test(low) && m) { onSearchPick({ type: 'room', planId: m.p.id, room: m.r }); setToast('Zeige ' + m.r.name); return; }
    if (/^(wo ist|where is)/.test(low)) {
      const q = low.replace(/^(wo ist|where is) (der |die |das |mein |meine |the |my )?/, '').replace(/\?$/, '').trim();
      const res = searchEntities(client, doc.plans, q);
      if (res[0]) { onSearchPick(res[0]); setToast(res[0].label + ' ist in ' + (res[0].sub || '?')); return; }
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
    if (/^(style|design|fab3d style)/.test(low)) {
      const entry = Object.entries(allStyles(doc.settings)).find(([k, s]) => low.includes(s.name.toLowerCase()) || low.includes(k));
      if (entry) { setSettings({ ...doc.settings, style: entry[0], autoStyle: false }); setToast('Style: ' + entry[1].name); return; }
    }
    try { setToast((await client.assist(t, 'de')) || 'Erledigt.'); } catch (e) { setToast('Assist: ' + e.message); }
  };

  // commands from HA services (fab3d.show / ask / set_style / reload_screens)
  cmdRef.current = (ev) => {
    if (ev.cmd === 'reload') { location.reload(); return; }
    if (ev.cmd === 'style') { setStyleOverride(ev.style); return; }
    if (ev.cmd === 'ask') { runAssist(ev.text); return; }
    if (ev.cmd === 'announce') {
      setAnnounce(ev.message); clearTimeout(announceT.current); announceT.current = setTimeout(() => setAnnounce(null), Math.max(6000, String(ev.message).length * 120));
      try { if (ev.speak !== false && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(ev.message); u.lang = (client.language || 'de-DE'); window.speechSynthesis.speak(u); } } catch (e) {}
      return;
    }
    if (ev.cmd === 'show') {
      const pl = (ev.plan && doc.plans.find((p) => p.id === ev.plan || p.name.toLowerCase() === String(ev.plan).toLowerCase())) || plan;
      if (pl.id !== doc.activePlan && !cfg) setDoc((d) => ({ ...d, activePlan: pl.id }));
      const r = ev.room && pl.rooms.find((x) => x.id === ev.room || x.name.toLowerCase() === String(ev.room).toLowerCase());
      const f = ev.floor && pl.floors.find((x) => x.id === ev.floor || x.name.toLowerCase() === String(ev.floor).toLowerCase());
      if (r) goRoom(r); else if (f) goFloor(f);
      if (ev.entity_id) setTimeout(() => sceneRef.current && sceneRef.current.focusEntity(pl.id, ev.entity_id), 900);
      if (ev.camera && sceneRef.current) { const cam = sceneRef.current.cameraDevices().find((c) => c.entity === ev.camera); if (cam) doLook(cam, 'Automation'); else setCamera(ev.camera); }
    }
  };

  const exportDoc = () => {
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'fab3d-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    try { navigator.clipboard.writeText(JSON.stringify(doc)).then(() => setToast('Export gestartet und in die Zwischenablage kopiert.')); } catch (e) {}
  };
  const importDoc = async (file) => {
    try { const d = normalizeDoc(JSON.parse(await file.text())); setDoc(d); setToast('Importiert: ' + d.plans.map((p) => p.name).join(', ')); }
    catch (e) { setToast('Import fehlgeschlagen: ' + e.message); }
  };

  // ---------------------------------------------------------------- editor & extensions tabs
  const editorTab = tab === 'editor' && !cfg && (
    <div className="fx-overlay">
      <TopBar appearance={appearance} connectClient={(host === 'panel' || (host === 'standalone' && client.config?.components?.includes('fab3d'))) && !kiosk ? {client, plan, setDoc} : null} plans={doc.plans} activePlan={doc.activePlan} onPlan={(id) => setDoc((d) => ({ ...d, activePlan: id }))} tab={tab} setTab={setTab} onSettings={() => { setTab('3d'); setPanel('settings'); }} />
      <div className="fx-below"><Editor doc={doc} setDoc={setDoc} client={client} onClose={() => setTab('3d')} toast={setToast} store={store} /></div>
    </div>
  );
  const extTab = tab === 'ext' && !cfg && (
    <div className="fx-overlay">
      <TopBar appearance={appearance} connectClient={(host === 'panel' || (host === 'standalone' && client.config?.components?.includes('fab3d'))) && !kiosk ? {client, plan, setDoc} : null} plans={doc.plans} activePlan={doc.activePlan} onPlan={(id) => setDoc((d) => ({ ...d, activePlan: id }))} tab={tab} setTab={setTab} onSettings={() => { setTab('3d'); setPanel('settings'); }} />
      <div className="fx-below fx-ext">
        <h1>✦ Erweiterungen</h1>
        <p className="np-hint">Alle Module sind eingebaut, kostenlos und laufen lokal in deinem Home Assistant. Schalte ein, was du brauchst.</p>
        <div className="fx-extgrid">
          {Object.entries(MODULES).map(([k, m]) => (
            <div key={k} className={'fx-extcard' + (modOn(settings, k) ? ' on' : '')}>
              <div className="fx-exticon">{m.icon}</div>
              <b>{m.name}</b><p>{m.desc}</p>
              <div className="np-actions">
                <button className={'np-tog' + (modOn(settings, k) ? ' on' : '')} onClick={() => setSettings({ ...doc.settings, modules: { ...(doc.settings.modules || {}), [k]: !modOn(settings, k) } })}><i /></button>
                {modOn(settings, k) && { cockpit: 'camwall', energy: 'energy', sound: 'sound', car: 'car', household: 'household', heat: 'heat', timetravel: 'timetravel' }[k] && <button onClick={() => { setTab('3d'); if (k === 'timetravel') setTimeTravel(true); else setPanel({ cockpit: 'camwall', energy: 'energy', sound: 'sound', car: 'car', household: 'household', heat: 'heat' }[k]); }}>Öffnen</button>}
              </div>
            </div>
          ))}
        </div>
        <h2>Einstellungen der Module</h2>
        <div className="fx-extsettings"><ModulesPanel settings={doc.settings} setSettings={setSettings} client={client} onClose={() => setTab('3d')} /></div>
      </div>
    </div>
  );

  // ---------------------------------------------------------------- 3D
  const showChrome = tab === '3d' && !uiHidden && !(kiosk && (params.get('hideui') === '1' || (cfg && cfg.hide_ui)));
  const showTop = showChrome && !cfg;
  const showFloorBar = showChrome && (!cfg || cfg.header !== false) && !(cfg && roomFilter && roomFilter.length === 1);
  const noRooms = !plan.rooms.length;
  return (
    <div ref={rootRef} key={'lang-' + lang} className={'np-app fx-lbl-' + (settings.labels || 'important') + ' fx-ls-' + (settings.labelSize || 'm') + ' fx-dock-' + (settings.dock || 'right') + (view.mode === 'room' ? ' fx-inroom' : '') + (settings.showValues ? ' fx-values' : '') + ' fx-host-' + host + (light ? ' cc-light light-ui' : ' cc-dark') + (captain ? ' captain-view' : '') + (cfg ? ' fx-card' : '') + (panel && !['search', 'camwall'].includes(panel) ? ' fx-panel-open' : '')} style={{ '--accent': light ? '#3b4048' : '#d4d8de', '--fx-rname': (settings.roomNameSize || 100) / 100 }}>
      <View3D client={vc} plans={plans} activePlanId={plan.id} settings={settings} style={style} view={view} setView={setView}
        onRoom={openRoom} onCamera={setCamera} walk={walk} setWalk={setWalk} sceneRef={sceneRef} idle={idle} onFloorCard={(fid) => { const f = plan.floors.find((x) => x.id === fid); if (f) goFloor(f); }} moveMode={moveMode} onMoveObject={moveObject} />
      {showTop && <TopBar captain={captain} toggleCaptain={() => setCaptain(v => !v)} appearance={appearance} connectClient={(host === 'panel' || (host === 'standalone' && client.config?.components?.includes('fab3d'))) && !kiosk ? {client, plan, setDoc} : null} plans={doc.plans} activePlan={doc.activePlan} onPlan={(id) => { setDoc((d) => ({ ...d, activePlan: id })); setView({ mode: 'house', floorId: null, roomId: null, site: false }); }} tab={tab} setTab={setTab} showTabs={!kiosk} onSettings={() => setPanel(panel === 'settings' ? null : 'settings')} onAssist={() => setAssist(!assist)} assist={assist} onViewBar={tab === '3d' && !cfg ? () => setViewBar(!viewBar) : null} viewBarOpen={viewBar} />}
      {showTop && viewBar && tab === '3d' && !cfg && <ViewBar settings={doc.settings} setSettings={setSettings} onMore={() => setPanel('designs')} onSaveStart={() => { const sc = sceneRef.current; if (!sc) return; const cam = sc.currentCam(); if (view.mode === 'room' && view.roomId) setDoc((d) => ({ ...d, plans: d.plans.map((p) => (p.id === plan.id ? { ...p, rooms: p.rooms.map((r) => (r.id === view.roomId ? { ...r, startCam: cam } : r)) } : p)) })); else if (view.mode === 'floor' && view.floorId) setDoc((d) => ({ ...d, plans: d.plans.map((p) => (p.id === plan.id ? { ...p, floors: p.floors.map((f) => (f.id === view.floorId ? { ...f, startCam: cam } : f)) } : p)) })); else setSettings({ ...doc.settings, startCam: cam }); setToast('Startansicht gemerkt.'); }} onResetStart={() => { if (view.mode === 'room' && view.roomId) setDoc((d) => ({ ...d, plans: d.plans.map((p) => (p.id === plan.id ? { ...p, rooms: p.rooms.map((r) => (r.id === view.roomId ? { ...r, startCam: undefined } : r)) } : p)) })); else if (view.mode === 'floor' && view.floorId) setDoc((d) => ({ ...d, plans: d.plans.map((p) => (p.id === plan.id ? { ...p, floors: p.floors.map((f) => (f.id === view.floorId ? { ...f, startCam: undefined } : f)) } : p)) })); else { const { startCam, ...rest } = doc.settings; setSettings(rest); } setToast('Standard-Startansicht.'); }} />}
      {showFloorBar && <FloorBar plan={plan} view={view} onAll={goHouse} onFloor={goFloor} onRoom={goRoom} showSite={doc.plans.length > 1 && !cfg} onSite={() => setView({ site: true, mode: 'house' })} onMenu={() => setPanel(panel === 'central' ? null : 'central')} />}
      {showChrome && !(cfg && (cfg.compact || roomFilter)) && floors.length > 0 && <FloorThumbs client={vc} plan={plan} view={view} onFloor={goFloor} onAll={goHouse} />}
      {showChrome && (
        <>
          <div className="fx-left-bottom">
            <button className={'fx-round' + (panel === 'central' ? ' sel' : '')} title="Zentrale" onClick={() => setPanel(panel === 'central' ? null : 'central')}>☆</button>
            <button className={'fx-round' + (panel === 'search' ? ' sel' : '')} title="Wo ist …?" onClick={() => setPanel(panel === 'search' ? null : 'search')}>⌕</button>
            <button className="fx-round" title="Knöpfe ausblenden" onClick={() => setUiHidden(true)}>👁</button>
            {doc.plans.length > 1 && <button className={'fx-round' + (panel === 'overview' ? ' sel' : '')} title="Alle Grundrisse" onClick={() => setPanel(panel === 'overview' ? null : 'overview')}>▦</button>}
            <button className="fx-round" title="Vollbild" onClick={toggleFullscreen}>⛶</button>
            {!cfg && <button className={'fx-round' + (moveMode ? ' sel' : '')} title="Möbel verschieben" onClick={() => setMoveMode(!moveMode)}>✥</button>}
          </div>
          <div className="fx-right-top">
            <button className={'fx-pill' + (walk ? ' sel' : '')} onClick={() => { setPanel(null); setWalk(!walk); }}>🚶 Rundgang</button>
          </div>
          <button className={'fx-designs' + (panel === 'designs' ? ' sel' : '')} onClick={() => setPanel(panel === 'designs' ? null : 'designs')}>🎨 Designs ▸</button>
          <div className="fx-bottom">
            <div className="fx-rel">
              <button className={'fx-pill' + (display ? ' sel' : '')} onClick={() => setDisplay(!display)}>Anzeige ▾</button>
              {display && <DisplayMenu settings={doc.settings} set={setSetting} setMany={(o) => setSettings({ ...doc.settings, ...o })} onClose={() => setDisplay(false)} onToggleRoof={() => sceneRef.current && sceneRef.current.toggleRoof()} />}
            </div>
            {modOn(settings, 'timetravel') && <button className={'fx-pill' + (timeTravel ? ' sel' : '')} onClick={() => { setPanel(null); setTimeTravel(!timeTravel); }}>⏪ Zeitreise</button>}
            {view.mode !== 'house' && <button className="fx-pill" onClick={goBack}>Zurück</button>}
            {(cfg ? cfg.voice : false) && <button className={'fx-pill' + (assist ? ' sel' : '')} onClick={() => setAssist(!assist)}>🎙</button>}
          </div>
          {settings.clock && <Clock corner={settings.clock === true ? 'br' : settings.clock} />}
          {settings.fps && <div className="fx-fps">{fps} FPS</div>}
        </>
      )}
      {uiHidden && <button className="fx-round fx-unhide" title="Knöpfe zeigen" onClick={() => setUiHidden(false)}>👁</button>}
      {noRooms && !cfg && <div className="fx-empty"><h2>Noch kein Grundriss</h2><p>Zeichne dein Zuhause im Editor – oder lege Etagen und Räume direkt aus Home Assistant an.</p><button className="np-primary" onClick={() => setTab('editor')}>✏️ Zum Editor</button></div>}
      <AlertBanner alerts={alerts} onJump={(a) => { if (!a.roomId) return; if (a.planId && a.planId !== doc.activePlan && !cfg) setDoc((d) => ({ ...d, activePlan: a.planId })); setView({ mode: 'room', floorId: a.floorId, roomId: a.roomId, site: false }); const pl = doc.plans.find((p) => p.id === a.planId); const r = pl && pl.rooms.find((x) => x.id === a.roomId); if (r) openRoom(r); }} />
      {client.demo && !cfg && <div className="np-demo-badge">Demo · Beispieldaten</div>}
      {panel === 'search' && <SearchBox client={vc} plans={doc.plans} onPick={onSearchPick} onClose={() => setPanel(null)} />}
      {panel === 'room' && room && <RoomPanel2 client={vc} plan={plan} room={room} vacuums={vacuums} onCamera={setCamera} onWalk={() => { setPanel(null); setWalk(true); }} onClose={() => { setPanel(null); setRoomSel(null); }} />}
      {panel === 'central' && <CentralMenu client={vc} plans={doc.plans} settings={settings} onCamera={setCamera} onClose={() => setPanel(null)} />}
      {announce && <div className="fx-announce" onClick={() => setAnnounce(null)}>📢 {announce}</div>}
      {panel === 'overview' && <PlansOverview client={vc} plans={doc.plans} activePlan={plan.id} alerts={alerts} onPick={(id) => { setDoc((d) => ({ ...d, activePlan: id })); setView({ mode: 'house', floorId: null, roomId: null, site: false }); setPanel(null); }} onClose={() => setPanel(null)} />}
      {panel === 'designs' && <StylesDrawer settings={doc.settings} setSettings={setSettings} onClose={() => setPanel(null)} onEdit={(k) => { setStyleFrom(k); setPanel('styleedit'); }} />}
      {panel === 'styleedit' && <StyleEditor settings={doc.settings} setSettings={setSettings} from={styleFrom} onClose={() => setPanel('designs')} />}
      {panel === 'settings' && <SettingsPanel doc={doc} setSettings={setSettings} client={client} store={store} haStatus={haStatus} setHaStatus={setHaStatus} onClose={() => setPanel(null)} onExport={exportDoc} onImport={importDoc} setDoc={setDoc} toast={setToast}
        onDisconnect={onDisconnect} />}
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
      {toast && <Toast text={toast} onDone={() => setToast(null)} />}
      {!client.connected && !client.demo && <div className="np-offline">Verbindung zu Home Assistant getrennt – verbinde neu …</div>}
      {dim && <div className="np-dim" />}
      {editorTab}
      {extTab}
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
