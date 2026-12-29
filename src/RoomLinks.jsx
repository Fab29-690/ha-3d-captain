import React, { useEffect, useState } from 'react';
import { refs as partnerRefs } from './Connect3.jsx';
import { formatState, roomEntities } from './logic.js';

import Cooperation from './Cooperation.jsx';

const sources = [
  ['light', 'Light Captain', 'light_captain/connect'],
  ['scene', 'Light Captain · Szenen', 'light_captain/connect'],
  ['cover', 'Shutter Captain', 'shutter_captain/public'],
  ['climate', 'Heating Captain', 'heating_captain/public'],
];

// Keep only exact entity references visible to this HA user, never the config.
function references(data, domain, states) {
  const ids = new Set();
  function visit(value) {
    if (typeof value === 'string' && value.startsWith(domain + '.') && states[value]) ids.add(value);
    if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) { visit(key); visit(child); }
    }
  }
  visit(data);
  return ids;
}

export default function RoomLinks({ client, plan, setDoc, states, refresh }) {
  const [zones, setZones] = useState([]);
  const [refs, setRefs] = useState({});
  const [selected, select] = useState('');
  const room = plan.rooms.find(r => r.id === selected) || plan.rooms[0];
  useEffect(() => {
    let active = true;
    setRefs({}); setZones([]);
    for (const [domain, , type] of sources) {
      if (states[type.split('/')[0]] !== 'loaded') continue;
      (async () => {
        let timer, ids = null;
        try {
          const timeout = new Promise((_, reject) => { timer = setTimeout(reject, 8000); });
          const payload = await Promise.race([type.endsWith('/public') ? partnerRefs(client, type.split('/')[0]) : client.call({type}), timeout]);
          if (active && domain === 'light') setZones(payload.zones || []);
          ids = references(payload, domain, client.states);
        } catch { /* Older versions or missing permission: area mapping still works. */ }
        finally { clearTimeout(timer); }
        if (active) setRefs(prev => ({ ...prev, [domain]: ids }));
      })();
    }
    return () => { active = false; };
  }, [client, refresh, states.shutter_captain, states.heating_captain, states.light_captain]);

  if (!room) return <p>Lege zuerst im Editor einen Raum an.</p>;
  const update = change => setDoc(doc => ({ ...doc, plans: doc.plans.map(p =>
    p.id !== plan.id || p.locked ? p : { ...p, rooms: p.rooms.map(r =>
      r.id === room.id && !r.fixed ? { ...r, ...change(r) } : r) }) }));
  const locked = !!(plan.locked || room.fixed);
  const extra = room.extraEntities || [];
  const linked = roomEntities(client, room);
  const areas = client.areas;
  const matches = areas.filter(a => a.name.trim().toLowerCase() === room.name.trim().toLowerCase());
  return <section className="cc-rooms">
    <strong>Raumzuordnung · {plan.name}</strong>
    <label>3D-Raum<select value={room.id} onChange={e => select(e.target.value)}>
      {plan.rooms.map(r => <option key={r.id} value={r.id}>{r.name} · {plan.floors.find(f => f.id === r.floorId)?.name}</option>)}
    </select></label>
    <label>Home-Assistant-Bereich<select disabled={locked} value={room.area || ''} onChange={e => {
      const area = e.target.value || null;
      update(() => ({area}));
    }}>
      <option value="">Kein Bereich</option>
      {room.area && !areas.some(a => a.area_id === room.area) && <option value={room.area}>Fehlt · {room.area}</option>}
      {areas.map(a => <option key={a.area_id} value={a.area_id}>{a.name}</option>)}
    </select></label>
    {!locked && !room.area && matches.length === 1 && <button onClick={() => update(() => ({area: matches[0].area_id}))}>Vorschlag übernehmen · {matches[0].name}</button>}
    <p>{locked ? 'Im Editor gesperrt.' : 'Änderungen werden im 3D-Plan automatisch gespeichert. Der Bereich gilt für alle Geräte des Raums.'}</p>
    {zones.map(z => {
      const ids = z.lights.filter(id => id.startsWith('light.') && client.states[id]);
      return <section key={z.name}><strong>☀ {z.name} · Light Captain</strong>
        <p>{z.status} · {ids.length} Leuchten · {z.presets?.length || 0} Szenen</p>
        {!locked && ids.length > 0 && <button onClick={() => update(r => ({
          extraEntities: [...new Set([...(r.extraEntities || []), ...ids])]
        }))}>Lichtzone zum Raum hinzufügen</button>}
      </section>;
    })}
    <Cooperation key={JSON.stringify([plan.id, room.id, room.area, room.extraEntities])} client={client} room={room}
      loaded={states.shutter_captain === 'loaded' && states.heating_captain === 'loaded'} />
    {sources.map(([domain, name, type]) => {
      const ids = refs[domain];
      const isDevice = id => id.startsWith(domain + '.');
      const devices = linked.filter(isDevice);
      const shared = type === 'light_captain/connect';
      const available = Object.keys(client.states).filter(id => isDevice(id) &&
        !linked.includes(id) && (!shared || ids?.has(id))).sort();
      return <section key={domain}>
        <strong>{name} · {devices.length} im Raum</strong>
        <small>{states[type.split('/')[0]] !== 'loaded' ? 'Kein Abgleich' : ids === undefined ? 'Abgleich läuft…' : !ids ? 'Abgleich nicht verfügbar' : ids.size ? 'In Captain-Daten gefunden: ' + ids.size + ' insgesamt' : 'Keine passenden Geräte-IDs in den Captain-Daten'}</small>
        {devices.map(id => {
          const state = client.states[id];
          const manual = extra.includes(id);
          return <article key={id}>
            <b title={id}>{client.name(id)}</b>
            <span>{!state || ['unavailable','unknown'].includes(state.state) ? 'Nicht verfügbar' : formatState(client,id) || state.state}</span>
            <small>{manual ? 'Manuell' : 'HA-Bereich'}{ids?.has(id) ? ' · In Captain-Daten gefunden' : ''}</small>
            {manual && !locked && <button onClick={() => update(r => ({extraEntities: (r.extraEntities || []).filter(x => x !== id)}))}>Manuelle Zuordnung lösen</button>}
          </article>;
        })}
        {!locked && available.length > 0 && <select aria-label={name + ' ergänzen'} value="" onChange={e => {
          const id = e.target.value;
          if (id) update(r => ({extraEntities: [...new Set([...(r.extraEntities || []), id])]}));
        }}>
          <option value="">Gerät ergänzen…</option>
          {available.map(id => <option key={id} value={id}>{ids?.has(id) ? '✓ ' : ''}{client.name(id)} · {id}</option>)}
        </select>}
      </section>;
    })}
  </section>;
}
