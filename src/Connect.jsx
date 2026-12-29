import React, { useEffect, useRef, useState } from 'react';

import Automation from './Automation.jsx';
import RoomLinks from './RoomLinks.jsx';
import { mayEdit } from './Board.jsx';
import { Panel } from './Connect3.jsx';
import { Layers } from './Twin.jsx';

const captains = {
  fab3d: '3D Captain',
  shutter_captain: 'Shutter Captain',
  heating_captain: 'Heating Captain',
  light_captain: 'Light Captain',
};
const labels = {
  loaded: 'Geladen', missing: 'Nicht eingerichtet', disabled: 'Deaktiviert',
  setup_error: 'Startfehler', setup_retry: 'Neuer Versuch', not_loaded: 'Nicht geladen',
  setup_in_progress: 'Startet', unload_in_progress: 'Wird beendet',
};

export default function Connect({ client, plan, setDoc }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef(null);
  const [result, setResult] = useState(null);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    async function check() {
      let timer;
      try {
        const timeout = new Promise((_, reject) => { timer = setTimeout(reject, 8000); });
        const states = await Promise.race([client.call({ type: 'fab3d/connect' }), timeout]);
        if (!Object.keys(captains).every(key => typeof states[key] === 'string')) throw Error();
        if (active) setResult({ states, time: new Date().toLocaleTimeString() });
      } catch {
        if (active) setResult({ error: true });
      } finally { clearTimeout(timer); }
    }
    check();
    const interval = setInterval(check, 30000);
    return () => { active = false; clearInterval(interval); };
  }, [client, refresh]);
  const count = Object.keys(captains).filter(key => result?.states?.[key] === 'loaded').length;
  return <>
    <button className="cc-trigger" title="Captain Connect" onClick={() => { dialog.current.showModal(); setOpen(true); setRefresh(n => n + 1); }}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M9 15l6-6M10 7l3-3a5 5 0 017 7l-3 3M14 17l-3 3a5 5 0 01-7-7l3-3"/></svg>
      <span style={{color: !result?.states ? 'inherit' : count === Object.keys(captains).length ? 'var(--ok)' : 'var(--warn)'}}>{result?.states ? count + '/' + Object.keys(captains).length : result ? '?' : '…'}</span>
    </button>
    <dialog onClose={() => setOpen(false)} className="cc-dialog" ref={dialog} aria-label="Captain Connect">
      <div><strong>Captain Connect</strong><button aria-label="Schließen" onClick={() => dialog.current.close()}>×</button></div>
      <p>Integrationen in Home Assistant</p>
      {Object.entries(captains).map(([key, name]) => {
        const status = result?.states?.[key];
        return <div key={key}>{name}<span style={{color: status === 'loaded' ? 'var(--ok)' : 'var(--warn)'}}>{!result ? 'Prüfe…' : labels[status] || 'Unbekannt'}</span></div>;
      })}
      <p role="status">{result?.error ? 'Status nicht verfügbar. Verbindung und Version von 3D Captain prüfen.' : result?.time && 'Zuletzt geprüft um ' + result.time}</p>
      {open && <Panel client={client} />}
      {open && <details><summary>{client.language?.startsWith('en') ? 'Building twin' : 'Gebäudezwilling'}</summary><Layers client={client} plan={plan} setDoc={setDoc} /></details>}
      {open && client.hass?.user?.is_admin && <Automation client={client} />}
      {open && mayEdit(client) && result?.states && <RoomLinks client={client} plan={plan} setDoc={setDoc} states={result.states} refresh={refresh} />}
      <button onClick={() => setRefresh(n => n + 1)}>Erneut prüfen</button>
    </dialog>
  </>;
}
