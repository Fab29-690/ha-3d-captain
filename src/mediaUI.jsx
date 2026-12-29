// Medien-Karte (1.17): a tap on a TV, monitor or speaker opens this instead of switching it off and on.
// Everything comes from Home Assistant: the media_player's attributes (what runs, volume, sources = apps on many TVs,
// sound modes) plus every other entity of the same device (buttons, selects, switches, numbers …), so whatever the
// TV offers can be used here. A screen with several players (TV + soundbar) shows them as tabs.
import { backdrop } from './backdrop.js';
import React, { useEffect, useState } from 'react';
import { domainOf, formatState } from './logic.js';
import { EntityControl } from './ui.jsx';

// media_player supported_features (HA MediaPlayerEntityFeature)
const F = { PAUSE: 1, SEEK: 2, VOLUME_SET: 4, VOLUME_MUTE: 8, PREVIOUS: 16, NEXT: 32, TURN_ON: 128, TURN_OFF: 256, VOLUME_STEP: 1024, SELECT_SOURCE: 2048, STOP: 4096, PLAY: 16384, SELECT_SOUND_MODE: 65536 };
const STATE_DE = { playing: 'läuft', paused: 'pausiert', idle: 'bereit', on: 'an', off: 'aus', standby: 'Standby', buffering: 'lädt …', unavailable: 'nicht erreichbar', unknown: 'unbekannt' };
const time = (s) => { s = Math.max(0, Math.round(+s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };

export function MediaCard({ client, eid, players, onClose }) {
  const list = players && players.length ? players : [eid];
  const [cur, setCur] = useState(eid || list[0]);
  const [q, setQ] = useState('');
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(i); }, []);
  const so = client.states[cur];
  const a = (so && so.attributes) || {};
  const state = so ? so.state : 'unavailable';
  const sf = a.supported_features;
  const can = (f) => sf == null || (sf & f) !== 0;
  const call = (service, data = {}) => client.callService('media_player', service, data, { entity_id: cur }).catch(() => {});
  const off = ['off', 'standby', 'unavailable', 'unknown'].includes(state);
  const playing = state === 'playing';
  // where the video stands, moving on while it plays
  let pos = a.media_position;
  if (pos != null && playing && a.media_position_updated_at) pos += (Date.now() - Date.parse(a.media_position_updated_at)) / 1000;
  const dur = a.media_duration;
  const pic = a.entity_picture_local || a.entity_picture;
  const vol = a.volume_level != null ? Math.round(a.volume_level * 100) : null;
  const sources = a.source_list || [];
  const shown = q ? sources.filter((s) => s.toLowerCase().includes(q.toLowerCase())) : sources;
  // the other entities of the TV's device: buttons, selects, switches, numbers … all usable
  const dev = (client.entitiesOfDevice ? client.entitiesOfDevice(cur) : []).filter((e) => e !== cur && client.states[e] && !['sensor', 'binary_sensor', 'update', 'event'].includes(domainOf(e)));
  const info = (client.entitiesOfDevice ? client.entitiesOfDevice(cur) : []).filter((e) => e !== cur && client.states[e] && ['sensor', 'binary_sensor'].includes(domainOf(e)));
  return (
    <div className="np-modal" {...backdrop(onClose)}>
      <div className="np-modal-box fx-media" role="dialog" aria-label={'Medien: ' + client.name(cur)} data-entity={cur}>
        <header className="fx-media-h">
          <div><h2>📺 {client.name(cur)}</h2><div className="np-sub"><span className={'fx-media-state ' + state}>{STATE_DE[state] || state}</span>{a.app_name && <span>{a.app_name}</span>}{a.source && a.source !== a.app_name && <span>{a.source}</span>}</div></div>
          <button className="np-x" aria-label="Schließen" onClick={onClose}>✕</button>
        </header>
        {list.length > 1 && <div className="fx-seg fx-media-players">{list.map((e) => <button key={e} className={e === cur ? 'sel' : ''} onClick={() => setCur(e)}>{client.name(e)}</button>)}</div>}
        <div className="fx-media-now">
          {pic ? <img className="fx-media-pic" src={client.imageUrl(pic)} alt="" /> : <div className="fx-media-pic none">{off ? '⏻' : '♪'}</div>}
          <div className="fx-media-meta">
            <b>{a.media_title || (off ? 'Aus' : a.app_name || a.source || STATE_DE[state] || state)}</b>
            {(a.media_artist || a.media_series_title || a.media_album_name) && <small>{[a.media_artist, a.media_series_title, a.media_album_name].filter(Boolean).join(' · ')}</small>}
            {dur > 0 && pos != null && <div className="fx-media-prog"><i style={{ width: Math.min(100, (pos / dur) * 100) + '%' }} /><small>{time(pos)} / {time(dur)}</small></div>}
          </div>
        </div>
        <div className="fx-media-main">
          {can(F.PREVIOUS) && <button aria-label="Zurück" title="Zurück" disabled={off} onClick={() => call('media_previous_track')}>⏮</button>}
          {(can(F.PAUSE) || can(F.PLAY)) && <button className="fx-media-play" aria-label={playing ? 'Pause' : 'Abspielen'} disabled={off} onClick={() => call('media_play_pause')}>{playing ? '⏸' : '▶'}</button>}
          {can(F.STOP) && <button aria-label="Stopp" title="Stopp" disabled={off} onClick={() => call('media_stop')}>⏹</button>}
          {can(F.NEXT) && <button aria-label="Weiter" title="Weiter" disabled={off} onClick={() => call('media_next_track')}>⏭</button>}
          {(can(F.TURN_ON) || can(F.TURN_OFF)) && <button className={'fx-media-power' + (off ? '' : ' on')} aria-label={off ? 'Einschalten' : 'Ausschalten'} title={off ? 'Einschalten' : 'Ausschalten'} onClick={() => call(off ? 'turn_on' : 'turn_off')}>⏻</button>}
        </div>
        {!off && (can(F.VOLUME_SET) || can(F.VOLUME_STEP) || can(F.VOLUME_MUTE)) && (
          <div className="fx-media-vol">
            {can(F.VOLUME_MUTE) && <button aria-label={a.is_volume_muted ? 'Ton an' : 'Stumm'} className={a.is_volume_muted ? 'on' : ''} onClick={() => call('volume_mute', { is_volume_muted: !a.is_volume_muted })}>{a.is_volume_muted ? '🔇' : '🔈'}</button>}
            {can(F.VOLUME_STEP) && <button aria-label="Leiser" onClick={() => call('volume_down')}>−</button>}
            {can(F.VOLUME_SET) && vol != null && <input className="np-slider" type="range" min="0" max="100" aria-label="Lautstärke" defaultValue={vol} key={'v' + vol} onPointerUp={(e) => call('volume_set', { volume_level: +e.target.value / 100 })} onKeyUp={(e) => call('volume_set', { volume_level: +e.target.value / 100 })} />}
            {can(F.VOLUME_STEP) && <button aria-label="Lauter" onClick={() => call('volume_up')}>+</button>}
            {vol != null && <b>{vol} %</b>}
          </div>
        )}
        {!off && can(F.SELECT_SOURCE) && sources.length > 0 && (
          <section className="fx-media-sec">
            <h4>Apps und Quellen</h4>
            {sources.length > 8 && <input className="fx-media-q" placeholder="App suchen …" value={q} onChange={(e) => setQ(e.target.value)} />}
            <div className="fx-media-src">{shown.map((s) => <button key={s} className={a.source === s || a.app_name === s ? 'sel' : ''} onClick={() => call('select_source', { source: s })}>{s}</button>)}</div>
          </section>
        )}
        {!off && can(F.SELECT_SOUND_MODE) && (a.sound_mode_list || []).length > 0 && (
          <section className="fx-media-sec"><h4>Klang</h4><div className="fx-media-src">{a.sound_mode_list.map((m) => <button key={m} className={a.sound_mode === m ? 'sel' : ''} onClick={() => call('select_sound_mode', { sound_mode: m })}>{m}</button>)}</div></section>
        )}
        {dev.length > 0 && (
          <section className="fx-media-sec"><h4>Weitere Funktionen des Geräts</h4><div className="np-list">{dev.map((e) => <EntityControl key={e} client={client} eid={e} />)}</div></section>
        )}
        {info.length > 0 && <section className="fx-media-sec"><h4>Werte</h4><div className="fx-sgrid">{info.map((e) => <div key={e} className="fx-sensor"><small>{client.name(e)}</small><b>{formatState(client, e)}</b></div>)}</div></section>}
        <div className="np-actions"><button onClick={(e) => e.currentTarget.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId: cur } }))}>Mehr in Home Assistant</button><button onClick={onClose}>Fertig</button></div>
      </div>
    </div>
  );
}
