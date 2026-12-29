import React, { useEffect, useRef, useState } from 'react';
import { HouseScene } from './scene3d.js';
import { domainOf, isOn, roomLights, roomAt } from './logic.js';
import { careful } from './Furniture.js';
import { QuickMenu, Joystick, HeatPopup } from './ui.jsx';

const TOGGLE = ['light', 'switch', 'cover', 'lock', 'media_player', 'scene', 'script', 'button', 'input_button', 'input_boolean', 'fan', 'vacuum', 'siren', 'automation'];

export default function View3D({ client, plans, activePlanId, settings, style, view, setView, onRoom, onCamera, onVacuum, onMedia, walk, setWalk, sceneRef, idle, compact, onFloorCard, moveMode, onMoveObject, spot, onSpot }) {
  const host = useRef(null);
  const [quick, setQuick] = useState(null);
  const [hud, setHud] = useState(null);
  const [heat, setHeat] = useState(null); // heating popup: { ids, pos, title }
  const stateRef = useRef({});
  stateRef.current = { client, plans, view, setView, onRoom, onCamera, onFloorCard, onMoveObject, settings, onVacuum, onMedia };

  useEffect(() => {
    const sc = new HouseScene(host.current, {
      onPick: (hit, pos) => {
        const { client, view, setView, onRoom, onCamera, plans } = stateRef.current;
        setQuick(null);
        if (!hit) return;
        if (hit.type === 'room') {
          const plan = plans.find((p) => p.id === hit.planId);
          const room = plan && plan.rooms.find((r) => r.id === hit.roomId);
          if (!room) return;
          setView({ mode: 'room', floorId: room.floorId, roomId: room.id, planId: plan.id });
          onRoom(room);
          return;
        }
        // 1.17: a TV / monitor / speaker opens the media card (what runs, volume, apps, power, all its device's entities)
        // instead of switching it off – also when the screen has no own entity and shows the player next to it
        if (hit.type === 'furniture' && stateRef.current.onMedia) {
          const pl = sc.screenPlayers(hit.planId, hit.id);
          if (pl) return stateRef.current.onMedia(pl[0], pl);
        }
        // 1.17: a tap on a door opens or closes it; a door opener (button) or a motor (cover) is used when there is one,
        // the lock stays its own spot (and never unlocks with one tap)
        if (hit.type === 'opening' && hit.part !== 'lock') {
          const plan = plans.find((p) => p.id === hit.planId);
          const o = plan && (plan.openings || []).find((x) => x.id === hit.id);
          if (o && !o.pulse && !(o.cover && ['door', 'front', 'double', 'front_side', 'slide', 'liftslide'].includes(o.kind))) {
            const r = sc.toggleDoor(hit.planId, hit.id);
            if (r) return;
          }
        }
        const eid = hit.entity;
        if (!eid) return;
        // optional: the first tap only opens the room the device is in
        const { settings } = stateRef.current;
        if (settings && settings.switchOnlyInRoom && (hit.type === 'device' || hit.type === 'furniture')) {
          const plan = plans.find((p) => p.id === hit.planId);
          const item = plan && (plan[hit.type === 'device' ? 'devices' : 'furniture'] || []).find((x) => x.id === hit.id);
          const room = item && roomAt(plan, item.floorId, item.x, item.y);
          if (room && view.roomId !== room.id) { setView({ mode: 'room', floorId: room.floorId, roomId: room.id, planId: plan.id }); onRoom(room); return; }
        }
        const d = domainOf(eid);
        if (d === 'camera') return onCamera(eid);
        // like NextFloor: a robot vacuum opens its card (start, rooms, suction, map …) instead of just starting
        if (d === 'vacuum' && stateRef.current.onVacuum) return stateRef.current.onVacuum(eid);
        if (d === 'media_player' && stateRef.current.onMedia) return stateRef.current.onMedia(eid, [eid]);
        // a lock is never opened with one tap: its quick menu asks first (like the status chips and the car)
        if (d === 'lock') { setQuick({ eid, pos }); return; }
        // a garage door never moves with one tap either
        const item = hit.type === 'furniture' && plans.flatMap((p) => p.furniture || []).find((f) => f.id === hit.id);
        if (TOGGLE.includes(d) && !(item && careful(item.kind))) { client.toggle(eid).catch(() => {}); return; }
        setQuick({ eid, pos });
      },
      onLongPress: (hit, pos) => {
        const { plans, onRoom } = stateRef.current;
        if (!hit) return;
        if (hit.entity) { setQuick({ eid: hit.entity, pos }); return; }
        if (hit.type === 'room') {
          const plan = plans.find((p) => p.id === hit.planId);
          const room = plan && plan.rooms.find((r) => r.id === hit.roomId);
          if (room) onRoom(room);
        }
      },
      onDouble: (hit) => {
        const { client, plans } = stateRef.current;
        const plan = plans.find((p) => p.id === hit.planId);
        const room = plan && plan.rooms.find((r) => r.id === hit.roomId);
        if (!room) return;
        const ls = roomLights(client, plan, room);
        if (!ls.length) return;
        const anyOn = ls.some((e) => isOn(client.states[e]));
        client.callService('light', anyOn ? 'turn_off' : 'turn_on', {}, { entity_id: ls }).catch(() => {});
      },
      canAdjust: (hit) => {
        const { settings, plans, view } = stateRef.current;
        if (!settings || !settings.switchOnlyInRoom || hit.type === 'opening') return true;
        const plan = plans.find((p) => p.id === hit.planId);
        const item = plan && (plan[hit.type === 'device' ? 'devices' : 'furniture'] || []).find((x) => x.id === hit.id);
        const room = item && roomAt(plan, item.floorId, item.x, item.y);
        return !room || view.roomId === room.id;
      },
      getAdjustStart: (hit) => {
        const s = stateRef.current.client.states[hit.entity];
        if (!s) return 0;
        if (domainOf(hit.entity) === 'light') return s.state === 'on' ? (s.attributes.brightness || 255) / 255 : 0;
        return (s.attributes.current_position ?? (s.state === 'open' ? 100 : 0)) / 100;
      },
      onAdjustPreview: (hit, v, pos) => setHud({ v, pos, name: stateRef.current.client.name(hit.entity), cover: domainOf(hit.entity) === 'cover' }),
      onAdjust: (hit, v) => {
        setHud(null);
        const { client } = stateRef.current;
        const pct = Math.round(v * 100);
        if (domainOf(hit.entity) === 'light') client.callService('light', pct < 2 ? 'turn_off' : 'turn_on', pct < 2 ? {} : { brightness_pct: pct }, { entity_id: hit.entity }).catch(() => {});
        else client.callService('cover', 'set_cover_position', { position: pct }, { entity_id: hit.entity }).catch(() => {});
      },
      onUserMove: () => { setQuick(null); setHeat(null); },
      onMoveObject: (hit, mv) => stateRef.current.onMoveObject && stateRef.current.onMoveObject(hit, mv),
      onHeat: (ids, pos, title) => { setQuick(null); if (ids && ids.length) setHeat({ ids, pos, title }); },
      onFloorCard: (fid) => stateRef.current.onFloorCard && stateRef.current.onFloorCard(fid),
    });
    sceneRef.current = sc;
    host.current.__scene = sc; // for checks (cards.test finds the TV and a door in the picture)
    return () => { sc.dispose(); sceneRef.current = null; };
  }, []);

  useEffect(() => { const sc = sceneRef.current; if (sc) sc.setQuality(settings.quality || 'auto'); }, [settings.quality]);

  useEffect(() => {
    const sc = sceneRef.current; if (!sc) return;
    const first = !sc._hasData, changed = !first && sc.settings?.tablet !== settings.tablet;
    sc.setData({ plans, activePlanId, settings, style, client });
    if (first) { sc._hasData = true; sc.setView(view, { instant: true }); }
    if (changed) sc.frame(false);
  }, [plans, activePlanId, settings, style, client]);

  useEffect(() => client.on(() => sceneRef.current && sceneRef.current.updateStates()), [client]);

  useEffect(() => { const sc = sceneRef.current; if (sc && sc._hasData) sc.setView(view); }, [view.mode, view.floorId, view.roomId, view.site, view.planId, view.nonce]);

  useEffect(() => { const sc = sceneRef.current; if (sc) sc.setWalk(!!walk); }, [walk]);
  useEffect(() => { const sc = sceneRef.current; if (sc) sc.setMoveMode(!!moveMode); }, [moveMode]);
  useEffect(() => { const sc = sceneRef.current; if (sc && sc.controls) { const c = sc.controls; c.enableRotate = settings.tablet !== 'plan'; c.mouseButtons.LEFT = settings.lockView ? 2 : 0; c.touches.ONE = settings.lockView ? 1 : 0; c.screenSpacePanning = !settings.lockView; sc.dirty = true; } }, [settings.lockView, settings.tablet]);

  // robot vacuum "clean right here": while a spot is asked for, a tap on the floor gives its plan point (no switching)
  useEffect(() => {
    const el = host.current; if (!el || !spot) return;
    let down = null;
    const pd = (e) => { if (e.target.closest && e.target.closest('.np-spotbar')) return; down = [e.clientX, e.clientY]; };
    const pu = (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) { down = null; return; }
      down = null;
      const sc = sceneRef.current; const pt = sc && sc.planPointAt(e.clientX, e.clientY, spot.planId, spot.floorId);
      if (pt) onSpot && onSpot(pt);
    };
    const sc0 = sceneRef.current; if (sc0) sc0.spotMode = true;
    el.addEventListener('pointerdown', pd, true); el.addEventListener('pointerup', pu, true);
    el.classList.add('fx-spotmode');
    return () => { el.removeEventListener('pointerdown', pd, true); el.removeEventListener('pointerup', pu, true); el.classList.remove('fx-spotmode'); const sc = sceneRef.current; if (sc) sc.spotMode = false; };
  }, [spot && spot.eid, spot && spot.purpose, spot && spot.floorId]);

  useEffect(() => { const sc = sceneRef.current; if (sc) sc.setAutoRotate(idle && settings.orbitIdle && !walk); }, [idle, settings.orbitIdle, walk]);

  return (
    <div className="np-view3d" ref={host}>
      {heat && <HeatPopup client={client} ids={heat.ids} pos={heat.pos} title={heat.title} onClose={() => setHeat(null)} />}
      {quick && <QuickMenu client={client} eid={quick.eid} pos={quick.pos} onClose={() => setQuick(null)} onCamera={onCamera} />}
      {hud && <div className="np-hud" style={{ left: hud.pos.x + 20, top: hud.pos.y - 30 }}><b>{Math.round(hud.v * 100)} %</b><small>{hud.name}{hud.cover ? ' · offen' : ''}</small></div>}
      {moveMode && !walk && <div className="np-walk-hint fx-movehint">✥ Möbel und Geräte mit der Maus ziehen · Mausrad dreht beim Ziehen<button onClick={() => onMoveObject && onMoveObject(null, null)}>Fertig</button></div>}
      {walk && (
        <>
          <Joystick onMove={(v) => { if (sceneRef.current) sceneRef.current.walk.input = v; }} />
          <div className="np-walk-hint">WASD / Pfeiltasten · ziehen zum Umsehen<button onClick={() => setWalk(false)}>Beenden</button></div>
        </>
      )}
    </div>
  );
}
