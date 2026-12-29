import React,{useEffect,useState} from 'react';
import {roomEntities} from './logic.js';

// The lighting scenes Light Captain offers for this room
export function LightScenes({client, room}) {
  const [zones, setZones] = useState([]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    const load = () => client.call && Promise.resolve().then(() => client.call({type:'light_captain/connect'}))
      .then(data => {if (active) setZones(data.zones || []);}).catch(() => {if(active)setZones([]);});
    load();
    const timer=setInterval(load,15000);
    return () => {active = false; clearInterval(timer);};
  }, [client, room.id]);
  const ids = roomEntities(client,room);
  return <>{zones.filter(z => z.lights.length && z.lights.every(id => ids.includes(id) && client.states[id]))
    .map(z => <div key={z.name} className="np-chips"><strong>☀ {z.name} {z.mode && '· '+z.mode}</strong>
      {z.control && z.presets?.map(p => <button key={p} onClick={async () => {
        try {
          const confirmed = z.effects?.[p] || [];
          if (confirmed.length && !confirm('Zusätzlich ausführen? '+confirmed.join(' · '))) return;
          await client.call({type:'light_captain/run',zone:z.name,preset:p,remote:true,confirmed});
          setMessage(p+' gestartet');
        } catch(e) {setMessage(e.message || 'Szene nicht verfügbar');}
      }}>{p}</button>)}</div>)}{message && <small role="status">{message}</small>}</>;
}

