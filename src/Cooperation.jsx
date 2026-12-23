import React, { useEffect, useState } from 'react';
import { advise, groups } from './coordination.js';
import { roomEntities } from './logic.js';

export default function Cooperation({client, room, loaded}) {
  const [group, setGroup] = useState('');
  const [pending, confirm] = useState(null);
  const [message, report] = useState('');
  const [busy, setBusy] = useState(false);
  const [, redraw] = useState(0);
  useEffect(() => client.on(() => redraw(n => n + 1)), [client]);
  const evaluate = () => loaded ? advise(client.states, room, roomEntities(client, room), group)
    : {reason: 'Beide Captains müssen geladen sein.'};
  const choice = evaluate();
  const key = JSON.stringify(choice);
  useEffect(() => { confirm(null); }, [key]);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => confirm(null), 30000);
    return () => clearTimeout(timer);
  }, [pending]);

  async function send() {
    confirm(null);
    if (!pending || busy || Date.now() >= pending.until || key !== pending.key || !choice.action) return;
    setBusy(true);
    try {
      const current = await client.call({type:'fab3d/connect'});
      const latest = evaluate();
      if (current.heating_captain !== 'loaded' || current.shutter_captain !== 'loaded' ||
          JSON.stringify(latest) !== pending.key || Date.now() >= pending.until) {
        report('Daten geändert. Bitte erneut prüfen.');
        return;
      }
      await client.callService('shutter_captain','command',{
        area: latest.group, device_type:'shutter', action:latest.action,
      });
      report(latest.label + ' an Shutter Captain gesendet · ' + groups[latest.group]);
    } catch { report('Befehl nicht bestätigt. Bitte Gruppenstatus prüfen.'); }
    finally { setBusy(false); }
  }
  return <section className="cc-cooperate">
    <strong>Heizung &amp; Beschattung</strong>
    {choice.info && <small>{choice.info}</small>}
    <p>{choice.reason}</p>
    <label>Rollladengruppe
      <select value={group} disabled={busy} onChange={e => { setGroup(e.target.value); confirm(null); report(''); }}>
        <option value="">Gruppe wählen…</option>
        {Object.entries(groups).map(([id,name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    {choice.action && <p>Vorschlag für alle Rollläden der Gruppe „{groups[group]}“ anhand von „{room.name}“. Der Heizplan bleibt unverändert.</p>}
    {choice.action && (pending?.key === key ? <>
      <p>Auch andere Räume und manuell eingestellte Rollläden können sich bewegen. Fahrweg und freie Terrassentüren prüfen.</p>
      <button onClick={send}>Jetzt ausführen · {choice.label} · {groups[group]}</button>
      <button onClick={() => confirm(null)}>Abbrechen</button>
    </> : <button disabled={busy} onClick={() => { report(''); confirm({key, until:Date.now()+30000}); }}>{choice.label} prüfen</button>)}
    {message && <p role="status">{message}</p>}
  </section>;
}
