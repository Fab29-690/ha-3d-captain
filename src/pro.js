// Pure helpers of the 3.5.0 Pro add-ons (no three.js – tested in node): camera objects, their place, vacuum spot zones.
export const CAM_LABELS = { person: 'Person', car: 'Auto', dog: 'Hund', cat: 'Katze', bird: 'Vogel', horse: 'Pferd', bicycle: 'Fahrrad', motorcycle: 'Motorrad' };
const LABEL_RE = new RegExp('_(' + Object.keys(CAM_LABELS).join('|') + ')_count$');
export const CAM_COLORS = { person: '#ff3fd8', car: '#00e5ff', bicycle: '#00e5ff', motorcycle: '#00e5ff', dog: '#ffd60a', cat: '#ffd60a', bird: '#ffd60a', horse: '#ffd60a' };

// what a camera sees right now: [{ label, n }] from Frigate's count sensors (sensor.<camera>_<label>_count)
// or, without them, its occupancy sensors (binary_sensor.<camera>_<label>_occupancy)
export function cameraObjects(client, camEntity) {
  if (!camEntity || !client) return [];
  const name = camEntity.split('.')[1], st = client.states, out = [];
  const ids = new Set([...Object.keys(CAM_LABELS).map((l) => 'sensor.' + name + '_' + l + '_count'), ...(client.entitiesOfDevice ? client.entitiesOfDevice(camEntity) : []).filter((e) => LABEL_RE.test(e))]);
  for (const id of ids) {
    const s = st[id]; if (!s) continue;
    const m = id.match(LABEL_RE); const n = parseInt(s.state, 10);
    if (m && n > 0) out.push({ label: m[1], n: Math.min(n, 6) });
  }
  if (!out.length) for (const l of Object.keys(CAM_LABELS)) { const s = st['binary_sensor.' + name + '_' + l + '_occupancy']; if (s && s.state === 'on') out.push({ label: l, n: 1 }); }
  return out;
}

// place of an object in front of the camera (plan coordinates): from a Frigate box [x, y, w, h] (0…1) or spread over the view
export function placeInView(cam, range, fovDeg, slot) {
  const a = cam.angle || 0, fov = (fovDeg || 90) * Math.PI / 180;
  let off, dist;
  if (slot.box) {
    const [x, y, w, h] = slot.box, u = x + w / 2, bottom = Math.min(1, y + h);
    off = (u - 0.5) * fov * 0.9;
    dist = range * Math.max(0.12, Math.min(0.95, 0.15 + (1 - bottom) * 1.3));
  } else {
    off = (slot.i + 1) / (slot.n + 1) * fov * 0.6 - fov * 0.3;
    // cars further out, people in the middle, animals close – they do not stand inside each other
    const base = ['car', 'motorcycle', 'bicycle'].includes(slot.label) ? 0.72 : slot.label === 'person' || !slot.label ? 0.42 : 0.28;
    dist = range * (base + 0.08 * ((slot.i % 2) ? 1 : -1) * (slot.n > 1 ? 1 : 0));
  }
  const b = a + off;
  return [cam.x + Math.cos(b) * dist, cam.y + Math.sin(b) * dist];
}

// ---------------------------------------------------------------- vacuum: clean right here
// two pairs { p: [x, y] plan metres, r: [x, y] robot map units } → plan point to robot point (rotation, scale, shift; mirror optional)
export function planToRobot(cal, pt) {
  if (!cal || !cal.pairs || cal.pairs.length < 2) return null;
  const [A, B] = cal.pairs;
  if (!A.p || !A.r || !B.p || !B.r) return null;
  const m = cal.mirror ? -1 : 1;
  const P1 = [A.p[0], m * A.p[1]], P2 = [B.p[0], m * B.p[1]], Q = [pt[0], m * pt[1]];
  const dp = [P2[0] - P1[0], P2[1] - P1[1]], dr = [B.r[0] - A.r[0], B.r[1] - A.r[1]];
  const den = dp[0] * dp[0] + dp[1] * dp[1]; if (den < 1e-6) return null;
  // complex division dr / dp
  const k = [(dr[0] * dp[0] + dr[1] * dp[1]) / den, (dr[1] * dp[0] - dr[0] * dp[1]) / den];
  const q = [Q[0] - P1[0], Q[1] - P1[1]];
  return [A.r[0] + k[0] * q[0] - k[1] * q[1], A.r[1] + k[0] * q[1] + k[1] * q[0], Math.hypot(k[0], k[1])];
}

// the service call for a zone around the robot point, by integration (Roborock, Dreame, Xiaomi)
export function spotCleanCall(platform, eid, r, size = 1.5) {
  const half = (size / 2) * r[2];
  const z = [Math.round(r[0] - half), Math.round(r[1] - half), Math.round(r[0] + half), Math.round(r[1] + half)];
  if (platform === 'dreame_vacuum') return ['dreame_vacuum', 'vacuum_clean_zone', { zone: z, repeats: 1 }, { entity_id: eid }];
  if (platform === 'xiaomi_miio') return ['xiaomi_miio', 'vacuum_clean_zone', { zone: [z], repeats: 1 }, { entity_id: eid }];
  return ['vacuum', 'send_command', { command: 'app_zoned_clean', params: [[...z, 1]] }, { entity_id: eid }];
}
