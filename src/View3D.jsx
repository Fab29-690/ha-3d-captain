import React, { useEffect, useRef, useState } from 'react';
import { HouseScene } from './scene3d.js';
import { domainOf, isOn, roomLights, roomAt } from './logic.js';
import { QuickMenu, Joystick } from './ui.jsx';

const TOGGLE = ['light', 'switch', 'cover', 'lock', 'media_player', 'scene', 'script', 'button', 'input_button', 'input_boolean', 'fan', 'vacuum', 'siren', 'automation'];

export default function View3D({ client, plans, activePlanId, settings, style, view, setView, onRoom, onCamera, walk, setWalk, sceneRef, idle, compact, onFloorCard, moveMode, onMoveObject }) {
  const host = useRef(null);
  const [quick, setQuick] = useState(null);
  const [hud, setHud] = useState(null);
  const stateRef = useRef({});
  stateRef.current = { client, plans, view, setView, onRoom, onCamera, onFloorCard, onMoveObject, settings };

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
        if (TOGGLE.includes(d)) { client.toggle(eid).catch(() => {}); return; }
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
      onUserMove: () => setQuick(null),
      onMoveObject: (hit, mv) => stateRef.current.onMoveObject && stateRef.current.onMoveObject(hit, mv),
      onFloorCard: (fid) => stateRef.current.onFloorCard && stateRef.current.onFloorCard(fid),
    });
    sceneRef.current = sc;
    return () => { sc.dispose(); sceneRef.current = null; };
  }, []);

  useEffect(() => { const sc = sceneRef.current; if (sc) sc.setQuality(settings.quality || 'auto'); }, [settings.quality]);

  useEffect(() => {
    const sc = sceneRef.current; if (!sc) return;
    const first = !sc._hasData;
    sc.setData({ plans, activePlanId, settings, style, client });
    if (first) { sc._hasData = true; sc.setView(view, { instant: true }); }
  }, [plans, activePlanId, settings, style, client]);

  useEffect(() => client.on(() => sceneRef.current && sceneRef.current.updateStates()), [client]);

  useEffect(() => { const sc = sceneRef.current; if (sc && sc._hasData) sc.setView(view); }, [view.mode, view.floorId, view.roomId, view.site, view.planId, view.nonce]);

  useEffect(() => { const sc = sceneRef.current; if (sc) sc.setWalk(!!walk); }, [walk]);
  useEffect(() => { const sc = sceneRef.current; if (sc) sc.setMoveMode(!!moveMode); }, [moveMode]);
  useEffect(() => { const sc = sceneRef.current; if (sc && sc.controls) { const c = sc.controls; c.enableRotate = true; c.mouseButtons.LEFT = settings.lockView ? 2 : 0; c.touches.ONE = settings.lockView ? 1 : 0; c.screenSpacePanning = !settings.lockView; sc.dirty = true; } }, [settings.lockView]);

  useEffect(() => { const sc = sceneRef.current; if (sc) sc.setAutoRotate(idle && settings.orbitIdle && !walk); }, [idle, settings.orbitIdle, walk]);

  return (
    <div className="np-view3d" ref={host}>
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
