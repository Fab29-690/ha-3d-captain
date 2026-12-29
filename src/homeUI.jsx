// Zuhause (1.13): everything that concerns the whole home in one menu – lights, heating, blinds and scenes of all rooms,
// grouped by room. Replaces „🌡 Heizung“ in the Anzeige menu (Anzeige is only about how the 3D view looks).
import React, { useState } from 'react';
import { isOn, roomEntities, heatingGroups } from './logic.js';
import { pointInPoly } from './model.js';
import { EntityControl, ClimateControl } from './ui.jsx';

// entities of the given domains per room: the room's HA area, its extra entities and what is placed inside it in the plan
export function homeGroups(client, plans, domains) {
  const seen = new Set(), groups = [];
  const want = (e) => !!e && domains.includes(e.split('.')[0]) && !seen.has(e) && !!client.states[e];
  const placed = [];
  for (const p of plans || []) for (const d of [...(p.devices || []), ...(p.furniture || [])]) if (d.entity) placed.push([p, d]);
  for (const p of plans || []) for (const r of p.rooms || []) {
    const list = roomEntities(client, r).filter(want);
    for (const [pp, d] of placed) if (pp === p && d.floorId === r.floorId && pointInPoly([d.x, d.y], r.points) && want(d.entity) && !list.includes(d.entity)) list.push(d.entity);
    if (!list.length) continue;
    list.forEach((e) => seen.add(e));
    groups.push({ title: r.name, plan: p, room: r, entities: list });
  }
  // blinds on windows and lights placed outside every room, and for scenes/scripts everything else in HA
  const inPlan = new Set(placed.map(([, d]) => d.entity));
  for (const p of plans || []) for (const o of p.openings || []) if (o.cover) inPlan.add(o.cover);
  const anyHA = domains.includes('scene');
  const rest = Object.keys(client.states).filter((e) => want(e) && (anyHA || inPlan.has(e)) && client.states[e].state !== 'unavailable').sort();
  if (rest.length) groups.push({ title: groups.length ? 'Weitere' : 'Alle', plan: null, room: null, entities: rest });
  return groups;
}

export function heatCount(client, plans) {
  const all = heatingGroups(client, plans).flatMap((g) => g.entities).filter((e) => e.startsWith('climate.'));
  return { all: all.length, heating: all.filter((e) => (client.states[e].attributes || {}).hvac_action === 'heating').length };
}

function HeatingList({ client, plans, onRoom }) {
  const groups = heatingGroups(client, plans);
  return (
    <div className="fx-heating">
      {!groups.length && <p className="np-empty">Keine Thermostate in Home Assistant gefunden (climate.*).</p>}
      {groups.map((g) => (
        <section key={g.title + (g.room ? g.room.id : '')} className="fx-sec">
          <h4 className="fx-homeh">{g.room && onRoom ? <button className="fx-linkbtn" onClick={() => onRoom(g.plan, g.room)}>{g.title} ›</button> : <span>{g.title}</span>}</h4>
          {g.entities.map((e) => <ClimateControl key={e} client={client} eid={e} />)}
        </section>
      ))}
    </div>
  );
}

const TABS = [['light', '💡', 'Licht'], ['heat', '🌡', 'Heizung'], ['cover', '▤', 'Rollläden'], ['scene', '✦', 'Szenen']];

export function HomePanel({ client, plans, tab: tab0, onClose, onRoom }) {
  const [tab, setTab] = useState(tab0 || 'light');
  const lights = homeGroups(client, plans, ['light']);
  const covers = homeGroups(client, plans, ['cover']);
  const scenes = tab === 'scene' ? homeGroups(client, plans, ['scene', 'script']) : [];
  const L = lights.flatMap((g) => g.entities), C = covers.flatMap((g) => g.entities);
  const on = L.filter((e) => isOn(client.states[e])).length, hc = heatCount(client, plans);
  const svc = (dom, s, ids) => { if (ids.length) client.callService(dom, s, {}, { entity_id: ids }).catch(() => {}); };
  const sub = [L.length ? on + ' von ' + L.length + ' Lichtern an' : null, hc.all ? hc.all + ' Thermostate' + (hc.heating ? ', ' + hc.heating + ' heizen' : '') : null].filter(Boolean).join(' · ');
  const head = (g, dom) => {
    const ids = g.entities, anyOn = ids.some((e) => isOn(client.states[e]));
    return (
      <h4 className="fx-homeh">
        {g.room && onRoom ? <button className="fx-linkbtn" onClick={() => onRoom(g.plan, g.room)}>{g.title} ›</button> : <span>{g.title}</span>}
        {dom === 'light' && ids.length > 1 && <button className={'np-tog' + (anyOn ? ' on' : '')} aria-label={'Alle Lichter: ' + g.title} title={anyOn ? 'Alle Lichter im Raum aus' : 'Alle Lichter im Raum an'} onClick={() => svc('light', anyOn ? 'turn_off' : 'turn_on', ids)}><i /></button>}
        {dom === 'cover' && ids.length > 1 && <span className="np-btns"><button title="Alle im Raum auf" onClick={() => svc('cover', 'open_cover', ids)}>▲</button><button title="Alle im Raum zu" onClick={() => svc('cover', 'close_cover', ids)}>▼</button></span>}
      </h4>
    );
  };
  const list = (groups, dom) => groups.map((g) => (
    <section key={g.title + (g.room ? g.room.id : '')} className="fx-sec fx-homesec" data-room={g.room ? g.room.id : ''}>
      {head(g, dom)}
      <div className="np-list">{g.entities.map((e) => <EntityControl key={e} client={client} eid={e} compact={dom !== 'light'} />)}</div>
    </section>
  ));
  return (
    <aside className="np-panel fx-home">
      <header><div><h2>🏠 Zuhause</h2><div className="np-sub"><span>{sub || 'Licht, Heizung und Rollläden im ganzen Haus'}</span></div></div><button className="np-x" aria-label="Schließen" onClick={onClose}>✕</button></header>
      <div className="fx-seg fx-hometabs" role="tablist">
        {TABS.map(([k, ico, n]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'sel' : ''} onClick={() => setTab(k)}><span aria-hidden="true">{ico}</span> {n}</button>)}
      </div>
      {tab === 'light' && <>
        <div className="np-actions fx-homeall"><button onClick={() => svc('light', 'turn_on', L)} disabled={!L.length}>💡 Alle an</button><button onClick={() => svc('light', 'turn_off', L)} disabled={!L.length}>🌑 Alle aus</button></div>
        {!L.length && <p className="np-empty">Keine Lichter in den Räumen gefunden.</p>}
        {list(lights, 'light')}
      </>}
      {tab === 'heat' && <HeatingList client={client} plans={plans} onRoom={onRoom} />}
      {tab === 'cover' && <>
        <div className="np-actions fx-homeall"><button onClick={() => svc('cover', 'open_cover', C)} disabled={!C.length}>▲ Alle auf</button><button onClick={() => svc('cover', 'stop_cover', C)} disabled={!C.length}>■ Stopp</button><button onClick={() => svc('cover', 'close_cover', C)} disabled={!C.length}>▼ Alle zu</button></div>
        {!C.length && <p className="np-empty">Keine Rollläden gefunden.</p>}
        {list(covers, 'cover')}
      </>}
      {tab === 'scene' && <>
        {!scenes.length && <p className="np-empty">Keine Szenen oder Skripte gefunden.</p>}
        {list(scenes, 'scene')}
      </>}
    </aside>
  );
}
