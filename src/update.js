// A newer 3D Captain on Home Assistant: the open page says so, and the person decides when it loads again.
// version.json lies next to the bundle. The page's link to fab3d.js only changes when the integration is
// reloaded, so browsers (and wall tablets open for days) keep the old file in their cache until then.
const FIRST = 4000, EVERY = 30 * 60 * 1000;
const pages = new Set(); // the panels and cards on this page
let timer = null, told = '';

const texts = {
  de: { message: (v) => `3D Captain ${v} ist da. Diese Seite zeigt noch die vorige Version.`, button: 'Neu laden' },
  en: { message: (v) => `3D Captain ${v} is here. This page still shows the previous version.`, button: 'Reload' },
};

/** The version on the server, or '' when it is the running one or cannot be read. */
export async function newer(running) {
  try {
    const r = await fetch('/fab3d_static/version.json', { cache: 'no-store' });
    if (!r.ok) return '';
    const { version } = await r.json();
    return typeof version === 'string' && version !== running ? version : '';
  } catch (e) { return ''; } // offline or no Home Assistant
}

/** Only the button calls this: fetch the bundle past the browser cache, then load the page again. */
export async function reload() {
  const urls = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /\/fab3d_static\/fab3d\.js/.test(n));
  await Promise.all([...new Set([...urls, '/fab3d_static/fab3d.js'])].map((u) => fetch(u, { cache: 'reload' }).catch(() => {})));
  location.reload();
}

async function check(running) {
  const version = await newer(running), page = [...pages][0];
  if (!version || !page || told === version) return;
  told = version; // once per version and page
  const t = String(page.hass?.language || 'de').startsWith('de') ? texts.de : texts.en;
  // Home Assistant's own message at the bottom of the screen; it stays until it is closed
  page.dispatchEvent(new CustomEvent('hass-notification', { bubbles: true, composed: true,
    detail: { message: t.message(version), action: { text: t.button, action: reload }, duration: -1, dismissable: true } }));
}

/** A panel or card came onto the page. Pages without 3D Captain ask nothing. */
export function shown(page, running) {
  pages.add(page);
  if (timer) return;
  timer = { first: setTimeout(() => check(running), FIRST), every: setInterval(() => check(running), EVERY) };
}
export function gone(page) {
  pages.delete(page);
  if (pages.size || !timer) return;
  clearTimeout(timer.first); clearInterval(timer.every); timer = null;
}
