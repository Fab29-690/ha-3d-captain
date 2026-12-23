// Standalone page: connect to Home Assistant (or open the demo), then run the app.
import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HAClient, DemoClient, sameOriginTokens } from './ha.js';
import { IntegrationStore, LocalStore } from './hosts.js';
import App from './app.jsx';

const CONN_KEY = 'fab3d:conn';
const OLD_CONN = 'neonplan-react:conn';
const KEYS = { local: ['fab3d:doc', 'neonplan-react:doc'], ha: ['fab3d', 'neonplan_react'] };
const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
const params = new URLSearchParams(location.search);

// ---------------------------------------------------------------- connect screen
function Connect({ onClient, error }) {
  const saved = ls.get(CONN_KEY) || ls.get(OLD_CONN) || {};
  const [url, setUrl] = useState(saved.url || (location.protocol.startsWith('http') && !location.hostname.endsWith('claude.ai') && !location.hostname.endsWith('claudeusercontent.com') ? location.origin : 'http://homeassistant.local:8123'));
  const [token, setToken] = useState(saved.token || '');
  const [remember, setRemember] = useState(saved.remember !== false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(error || '');
  const tokens = sameOriginTokens();
  let framed = false; try { framed = window.self !== window.top; } catch (e) { framed = true; }
  const connect = async (opts) => {
    setBusy(true); setErr('');
    try {
      const c = opts && opts.sameOrigin ? new HAClient(location.origin, null, { tokens, sameOrigin: true }) : new HAClient(url, token.trim());
      await c.connect();
      if (!(opts && opts.sameOrigin)) ls.set(CONN_KEY, remember ? { url, token: token.trim(), remember } : { url, remember: false });
      else ls.set(CONN_KEY, { sameOrigin: true, remember: true });
      onClient(c);
    } catch (e) { setErr(e.message || String(e)); }
    setBusy(false);
  };
  return (
    <div className="np-connect">
      <div className="np-connect-box">
        <div className="np-logo"><span>Fab</span>3D<small>3D-Grundriss für Home Assistant</small></div>
        {tokens && <button className="np-primary" disabled={busy} onClick={() => connect({ sameOrigin: true })}>Als angemeldeter HA-Benutzer fortfahren</button>}
        <label>Home-Assistant-Adresse<input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://homeassistant.local:8123" /></label>
        <label>Langlebiges Zugriffstoken<textarea value={token} onChange={(e) => setToken(e.target.value)} placeholder="Profil → Sicherheit → Langlebige Zugangstoken → Token erstellen" rows={3} /></label>
        <label className="np-check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Auf diesem Gerät merken</label>
        <button className="np-primary" disabled={busy || !token.trim()} onClick={() => connect()}>{busy ? 'Verbinde …' : 'Verbinden'}</button>
        <button className="np-ghost" onClick={() => onClient(new DemoClient())}>Demo ansehen (ohne Home Assistant)</button>
        {err && <p className="np-err">{err}</p>}
        {framed && <p className="np-hint warn">Du siehst eine Vorschau in einem geschützten Rahmen – hier geht nur die Demo. Für dein echtes Home Assistant die Datei herunterladen und wie unten beschrieben öffnen.</p>}
        <p className="np-hint">Tipp: Lege diese Datei in <code>/config/www/fab3d/</code> und öffne <code>http://&lt;dein-ha&gt;:8123/local/fab3d/index.html</code> – dann reicht deine HA-Anmeldung, ohne Token. Von einer anderen Adresse aus braucht HA die Adresse unter <code>http: cors_allowed_origins</code>.</p>
      </div>
    </div>
  );
}


function Root() {
  const [client, setClient] = useState(null);
  const [store, setStore] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    if (params.get('demo') === '1') { setClient(new DemoClient()); return; }
    const saved = ls.get(CONN_KEY) || ls.get(OLD_CONN);
    const tokens = sameOriginTokens();
    if (saved && saved.sameOrigin && tokens) new HAClient(location.origin, null, { tokens, sameOrigin: true }).connect().then(setClient).catch((e) => setErr(e.message));
    else if (saved && saved.token) new HAClient(saved.url, saved.token).connect().then(setClient).catch((e) => setErr(e.message));
  }, []);
  useEffect(() => {
    if (!client) { setStore(null); return; }
    if (client.demo) { setStore(new LocalStore(null, { local: ['fab3d:demo'], ha: [] })); return; }
    IntegrationStore.detect(client).then((yes) => setStore(yes ? new IntegrationStore(client, { kind: 'page' }) : new LocalStore(client, KEYS)));
  }, [client]);
  if (!client) return <Connect onClient={setClient} error={err} />;
  if (!store) return <div className="np-app fx-loading"><div className="fx-spinner" />3D Captain lädt …</div>;
  return <App client={client} store={store} host="standalone" onDisconnect={() => { client.close(); ls.del(CONN_KEY); ls.del(OLD_CONN); setClient(null); }} />;
}

createRoot(document.getElementById('root')).render(<Root />);
