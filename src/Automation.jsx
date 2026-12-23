import React, { useEffect, useState } from 'react';
import { groups } from './coordination.js';

const defaults = {mode:'off', season:'both', azimuth:180, hot:24, cold:0.5, plans:[], covers:[], contacts:[]};
const modes = {off:'Aus', test:'Testlauf', live:'Automatik'};
const request = {type:'fab3d/coordination'};

function Rule({client, snapshot, group, onSaved}) {
  const [rule, setRule] = useState(snapshot.rules[group] || defaults);
  const [revision, setRevision] = useState(snapshot.revision);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [notice, setNotice] = useState('');
  function change(key, value) {
    setRule(prev => ({...prev, [key]:value}));
    setConfirmed(false);
    setNotice('');
  }
  async function save(disable) {
    setBusy(true);
    try {
      const next = disable ? {...(snapshot.rules[group] || defaults),mode:'off'} : rule;
      const data = await client.call({...request,save:{group,rule:next,revision:disable ? snapshot.revision : revision,confirm:!disable && confirmed}});
      onSaved(data);
      setRevision(data.revision);
      setRule(data.rules[group]);
      setConfirmed(false);
      setNotice('Gespeichert · ' + modes[next.mode]);
    } catch (e) { setNotice(e.message || 'Speichern fehlgeschlagen'); }
    finally { setBusy(false); }
  }
  function choices(key, title, matches) {
    const ids = [...new Set([...rule[key], ...Object.keys(client.states).filter(matches)])];
    return <details>
      <summary>{title} · {rule[key].length}</summary>
      {ids.length === 0 && <small>Keine passenden Geräte gefunden</small>}
      {ids.map(id => <label key={id} title={id}><input type="checkbox" checked={rule[key].includes(id)}
        onChange={e => change(key,e.target.checked ? [...rule[key],id] : rule[key].filter(v => v !== id))}/>
        {client.name(id)}</label>)}
    </details>;
  }
  return <fieldset disabled={busy}>
    <small role="status">{snapshot.status[group] || 'Noch keine Entscheidung'}</small>
    {snapshot.rules[group]?.mode !== 'off' && snapshot.rules[group] &&
      <button onClick={() => save(true)}>Gruppe ausschalten</button>}
    <label>Betrieb<select value={rule.mode} onChange={e => change('mode',e.target.value)}>
      {Object.entries(modes).map(([v,n]) => <option key={v} value={v}>{n}</option>)}
    </select></label>
    <label>Strategie<select value={rule.season} onChange={e => change('season',e.target.value)}>
      <option value="both">Nach Heizbedarf und Wärme</option>
      <option value="shade">Sommer · nur beschatten</option>
      <option value="heat">Winter · nur öffnen</option>
    </select></label>
    {choices('plans','Heizpläne der Räume',id => id.startsWith('sensor.heating_captain_') && client.states[id].attributes?.climate_entity)}
    {choices('covers','Überwachte Rollläden',id => id.startsWith('cover.') && client.states[id].attributes?.device_class === 'shutter')}
    {choices('contacts','Sperrkontakte',id => id.startsWith('binary_sensor.') && ['door','window','opening'].includes(client.states[id].attributes?.device_class))}
    <small>Alle gewählten Heizpläne müssen übereinstimmen. Jeder gewählte Kontakt sperrt bei offenem oder unbekanntem Zustand.</small>
    {[[ 'azimuth','Fassade in ° · Ost 90 / Süd 180 / West 270',0,360,1],['hot','Sonnenschutz ab °C',20,32,0.5],['cold','Öffnen bei °C unter Soll',0.5,4,0.5]].map(([key,title,min,max,step]) =>
      <label key={key}>{title}<input type="number" min={min} max={max} step={step} value={rule[key]} onChange={e => change(key,e.target.value === '' ? '' : Number(e.target.value))}/></label>)}
    <small>Prüfung alle 30 Sekunden. Nach Bewegung oder Neustart einer aktiven Regel 30 Minuten Pause, danach mindestens 5 Minuten stabiler Bedarf.</small>
    <p>Shutter Captain fährt die gesamte Gruppe „{groups[group]}“. Die Auswahl überwacht Positionen und begrenzt den Fahrbefehl nicht. Bitte alle zugehörigen Rollläden und relevanten Türkontakte auswählen.</p>
    {rule.mode === 'live' && <label><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/>Gruppe geprüft. Automatische Fahrten auch bei geschlossenem Panel freigeben.</label>}
    {rule.mode === 'test' && <small>Simulation ohne Fahrbefehle. Die Ergebnisse stehen im Protokoll.</small>}
    <button disabled={rule.mode === 'live' && !confirmed} onClick={() => save(false)}>Regel speichern</button>
    <small role="status">{notice}</small>
  </fieldset>;
}

export default function Automation({client}) {
  const [group, setGroup] = useState('living');
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    let active = true;
    async function read() {
      try {
        const data = await client.call(request);
        if (active) {
          setSnapshot(data);
          setError(false);
        }
      } catch { if (active) setError(true); }
    }
    read();
    const id = setInterval(read,15000);
    return () => {active = false; clearInterval(id);};
  },[client,open]);
  return <details className="cc-auto" onToggle={e => { if (e.target === e.currentTarget) setOpen(e.target.open); }}>
    <summary>Automatik im Hintergrund</summary>
    {error && <p>Backend nicht erreichbar. Betriebszustand unbekannt.</p>}
    {open && snapshot && <>
      <label>Gruppe<select value={group} onChange={e => setGroup(e.target.value)}>
        {Object.entries(groups).map(([id,name]) => <option key={id} value={id}>{name} · {modes[snapshot.rules[id]?.mode || 'off']}</option>)}
      </select></label>
      <Rule key={group} group={group} client={client} snapshot={snapshot} onSaved={setSnapshot}/>
      <details><summary>Entscheidungsprotokoll</summary>
        {snapshot.history.filter(item => item.group === group).map((item,i) =>
          <p key={i}>{new Date(item.at*1000).toLocaleTimeString()} · {item.text}</p>)}
      </details>
    </>}
  </details>;
}
