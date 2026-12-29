// Roof parts: a rectangle (centre x/y, width along the ridge, depth across, rotation) with one of
// eight shapes. Geometry is built in local coordinates (u along the ridge, v across) and rotated.
export const ROOF_SHAPES = {
  gable: 'Satteldach', hip: 'Walmdach', half_hip: 'Krüppelwalmdach', pyramid: 'Zeltdach',
  mansard: 'Mansarddach', pent: 'Pultdach', flat: 'Flachdach', parapet: 'Flachdach mit Attika',
};

export function partFrame(part) {
  const c = Math.cos(part.rot || 0), s = Math.sin(part.rot || 0);
  return {
    toWorld: (u, v) => [part.x + u * c - v * s, part.y + u * s + v * c],
    toLocal: (x, y) => { const dx = x - part.x, dy = y - part.y; return [dx * c + dy * s, -dx * s + dy * c]; },
  };
}

// returns { tris: [[x,y,z]...] (world, y up), heightAt(x,y) -> y | null, faces: { south: 4 points } }
// opts.skip: ends continued by another section in the same plane ('u-', 'u+', 'v-', 'v+') – no wall is drawn there
export function roofPart(part, y0, opts = {}) {
  const skip = opts.skip || new Set();
  const ov = part.overhang ?? 0.5;
  const hw = part.w / 2, hd = part.d / 2;
  const A = hw + ov, B = hd + ov;
  const p = (Math.max(3, Math.min(75, part.pitch ?? 35)) * Math.PI) / 180;
  const fr = partFrame(part);
  const tris = [];
  const P = (u, h, v) => { const [x, z] = fr.toWorld(u, v); return [x, y0 + h, z]; };
  const tri = (a, b, c) => tris.push(a, b, c);
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  const poly = (pts) => { for (let i = 1; i + 1 < pts.length; i++) tri(pts[0], pts[i], pts[i + 1]); };
  let H; // local height function
  const endOk = (u) => !skip.has(u < 0 ? 'u-' : 'u+');
  const type = part.type || 'gable';
  let south = null;
  if (type === 'flat' || type === 'parapet') {
    const t = 0.25;
    const top = [P(-A, t, -B), P(A, t, -B), P(A, t, B), P(-A, t, B)], bot = [P(-A, 0, -B), P(A, 0, -B), P(A, 0, B), P(-A, 0, B)];
    poly(top); poly([...bot].reverse());
    for (let i = 0; i < 4; i++) quad(bot[i], bot[(i + 1) % 4], top[(i + 1) % 4], top[i]);
    if (type === 'parapet') {
      const ph = 0.6, w = 0.15;
      for (const [u0, v0, u1, v1] of [[-A, -B, A, -B + w], [-A, B - w, A, B], [-A, -B, -A + w, B], [A - w, -B, A, B]]) {
        const c = [P(u0, t, v0), P(u1, t, v0), P(u1, t, v1), P(u0, t, v1)], d = [P(u0, t + ph, v0), P(u1, t + ph, v0), P(u1, t + ph, v1), P(u0, t + ph, v1)];
        poly(d); for (let i = 0; i < 4; i++) quad(c[i], c[(i + 1) % 4], d[(i + 1) % 4], d[i]);
      }
    }
    H = () => t;
    south = [[-A + 0.8, t + 0.35, -B + 0.8], [A - 0.8, t + 0.35, -B + 0.8], [A - 0.8, t + 0.35, B - 0.8], [-A + 0.8, t + 0.35, B - 0.8]];
  } else if (type === 'pent') {
    const ph = 2 * B * Math.tan(p) * 0.5;
    quad(P(-A, ph, -B), P(A, ph, -B), P(A, 0, B), P(-A, 0, B));
    const iA = hw, iB = hd;
    const hAt = (v) => ph * (B - v) / (2 * B);
    for (const u of [-iA, iA].filter(endOk)) poly([P(u, 0, -iB), P(u, 0, iB), P(u, hAt(iB), iB), P(u, hAt(-iB), -iB)]);
    if (!skip.has('v-')) quad(P(-iA, 0, -iB), P(iA, 0, -iB), P(iA, hAt(-iB), -iB), P(-iA, hAt(-iB), -iB));
    H = (u, v) => hAt(v);
    south = [[-A, ph, -B], [A, ph, -B], [A, 0, B], [-A, 0, B]];
  } else if (type === 'mansard') {
    // upper roof: its own pitch (5–60°) when set, otherwise at most 30° as before
    const up = part.upperPitch != null && part.upperPitch !== '' && isFinite(+part.upperPitch) ? (Math.max(5, Math.min(60, +part.upperPitch)) * Math.PI) / 180 : Math.min(p, (30 * Math.PI) / 180);
    const wl = B * 0.32, hb = wl * Math.tan((72 * Math.PI) / 180), hu = (B - wl) * Math.tan(up);
    const top = hb + hu;
    for (const sgn of [1, -1]) {
      quad(P(-A, 0, sgn * B), P(A, 0, sgn * B), P(A, hb, sgn * (B - wl)), P(-A, hb, sgn * (B - wl)));
      quad(P(-A, hb, sgn * (B - wl)), P(A, hb, sgn * (B - wl)), P(A, top, 0), P(-A, top, 0));
    }
    for (const u of [-hw, hw].filter(endOk)) poly([P(u, 0, -hd), P(u, 0, hd), P(u, hb, Math.min(hd, B - wl)), P(u, top, 0), P(u, hb, -Math.min(hd, B - wl))]);
    H = (u, v) => { const a = Math.abs(v); return a > B - wl ? hb * (B - a) / wl : hb + hu * (1 - a / (B - wl)); };
    south = [[-A, 0, B], [A, 0, B], [A, hb, B - wl], [-A, hb, B - wl]];
  } else {
    const rh = B * Math.tan(p);
    if (type === 'gable') {
      for (const sgn of [1, -1]) quad(P(-A, 0, sgn * B), P(A, 0, sgn * B), P(A, rh, 0), P(-A, rh, 0));
      const ih = (B - ov) * Math.tan(p);
      for (const u of [-hw, hw].filter(endOk)) tri(P(u, 0, -hd), P(u, 0, hd), P(u, ih, 0));
      H = (u, v) => rh * (1 - Math.abs(v) / B);
      south = [[-A, 0, B], [A, 0, B], [A, rh, 0], [-A, rh, 0]];
    } else if (type === 'half_hip') {
      const k = B * 0.38, h1 = rh * (1 - k / B), Ar = A - k;
      for (const sgn of [1, -1]) poly([P(-A, 0, sgn * B), P(A, 0, sgn * B), P(A, h1, sgn * k), P(Ar, rh, 0), P(-Ar, rh, 0), P(-A, h1, sgn * k)]);
      for (const sgn of [1, -1]) tri(P(sgn * A, h1, k), P(sgn * A, h1, -k), P(sgn * Ar, rh, 0));
      const ih1 = rh * (1 - k / B);
      for (const u of [-hw, hw].filter(endOk)) poly([P(u, 0, -hd), P(u, 0, hd), P(u, ih1, Math.min(k, hd)), P(u, ih1, -Math.min(k, hd))]);
      H = (u, v) => Math.min(rh * (1 - Math.abs(v) / B), Math.abs(u) > Ar ? h1 + (rh - h1) * (A - Math.abs(u)) / k : rh);
      south = [[-A, 0, B], [A, 0, B], [Ar, rh, 0], [-Ar, rh, 0]];
    } else {
      // hip or pyramid
      let r0 = -(A - B), r1 = A - B; let hh = rh;
      if (type === 'pyramid' || r1 < 0) { r0 = r1 = 0; hh = Math.min(A, B) * Math.tan(p); }
      quad(P(-A, 0, B), P(A, 0, B), P(r1, hh, 0), P(r0, hh, 0));
      quad(P(A, 0, -B), P(-A, 0, -B), P(r0, hh, 0), P(r1, hh, 0));
      tri(P(-A, 0, -B), P(-A, 0, B), P(r0, hh, 0));
      tri(P(A, 0, B), P(A, 0, -B), P(r1, hh, 0));
      H = (u, v) => Math.max(0, Math.min(hh * (1 - Math.abs(v) / B), hh * (1 - Math.max(0, Math.abs(u) - Math.max(r1, 0)) / (A - Math.max(r1, 0) || 1))));
      south = [[-A * 0.55, 0, B], [A * 0.55, 0, B], [r1, hh, 0], [r0, hh, 0]];
    }
  }
  const heightAt = (x, y) => { const [u, v] = fr.toLocal(x, y); if (Math.abs(u) > A || Math.abs(v) > B) return null; return y0 + H(u, v); };
  const slopeAt = (x, y) => {
    // numeric gradient for placing windows and dormers
    const e = 0.05, h = heightAt(x, y) ?? y0;
    const hx = (heightAt(x + e, y) ?? h) - h, hy = (heightAt(x, y + e) ?? h) - h;
    return { h, gx: hx / e, gy: hy / e };
  };
  // height of the roof plane, also past the section's edge (to see whether a neighbour continues it)
  const planeAt = (x, y) => { const [u, v] = fr.toLocal(x, y); return y0 + H(u, v); };
  return { tris, heightAt, slopeAt, planeAt, south: south && south.map(([u, h, v]) => P(u, h, v)), frame: fr, A, B, hw, hd, part };
}

// gradient of a section's face at (x, y), measured a little towards its middle (not across a ridge or valley)
function faceSlope(R, x, y) {
  const dx = R.part.x - x, dy = R.part.y - y, l = Math.hypot(dx, dy) || 1, k = Math.min(0.15, l * 0.5);
  return R.slopeAt(x + (dx / l) * k, y + (dy / l) * k);
}

// true where section R2 continues the face of R1 at (x, y, h): same height and the same slope there
export function samePlane(R1, R2, x, y, h, tol = 0.03) {
  const h2 = R2.heightAt(x, y); if (h2 == null || Math.abs(h2 - h) > tol) return false;
  const a = faceSlope(R1, x, y), b = faceSlope(R2, x, y);
  return Math.abs(a.gx - b.gx) < 0.05 && Math.abs(a.gy - b.gy) < 0.05;
}

// the ends of each section that another section continues in the same plane (L-shaped or stepped roofs from pieces)
export function continuedEnds(parts, y0s) {
  const Rs = parts.map((p, i) => roofPart(p, y0s[i]));
  return Rs.map((R, i) => {
    const out = new Set();
    const ends = { 'u-': [[-R.hw, -1, 0]], 'u+': [[R.hw, 1, 0]], 'v-': [[-R.hd, 0, -1]], 'v+': [[R.hd, 0, 1]] };
    for (const key of Object.keys(ends)) {
      const along = key[0] === 'u';
      const half = along ? R.hd : R.hw;
      const samples = [-0.5, 0, 0.5].map((t) => t * half);
      const ok = samples.every((s) => {
        const [e, su, sv] = ends[key][0];
        const u = along ? e + su * 0.3 : s, v = along ? s : e + sv * 0.3;
        const [x, y] = R.frame.toWorld(u, v);
        const want = R.planeAt(x, y);
        return Rs.some((R2, j) => j !== i && R2.heightAt(x, y) != null && Math.abs(R2.heightAt(x, y) - want) < 0.03 && samePlaneSlope(R, R2, x, y));
      });
      if (ok) out.add(key);
    }
    return out;
  });
}
function samePlaneSlope(R1, R2, x, y) {
  const a = faceSlope(R2, x, y);
  // R1's own slope just inside its edge
  const [u, v] = R1.frame.toLocal(x, y);
  const [xi, yi] = R1.frame.toWorld(Math.max(-R1.hw + 0.1, Math.min(R1.hw - 0.1, u)), Math.max(-R1.hd + 0.1, Math.min(R1.hd - 0.1, v)));
  const b = faceSlope(R1, xi, yi);
  return Math.abs(a.gx - b.gx) < 0.05 && Math.abs(a.gy - b.gy) < 0.05;
}

// a dormer sits on a roof part: small house with its own gable (or shed) roof poking out of the slope
export function dormerTris(dormer, part, roof, y0) {
  const fr = partFrame(part);
  const [u0, v0] = fr.toLocal(dormer.x, dormer.y);
  const side = v0 >= 0 ? 1 : -1;
  const w = dormer.w || 1.6, depth = dormer.depth || 2.2, fh = dormer.h || 1.4;
  const baseFront = roof.heightAt(dormer.x, dormer.y) ?? y0;
  const tris = [];
  // the dormer extends from its front (towards the eave) back into the roof
  const Pl = (u, h, v) => { const [x, z] = fr.toWorld(u, v); return [x, h, z]; };
  const tri = (a, b, c) => tris.push(a, b, c);
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  const vf = v0, vb = v0 - side * depth;
  const yb = baseFront - 0.05, yt = baseFront + fh;
  const L = u0 - w / 2, R = u0 + w / 2;
  quad(Pl(L, yb, vf), Pl(R, yb, vf), Pl(R, yt, vf), Pl(L, yt, vf));
  quad(Pl(L, yb, vf), Pl(L, yt, vf), Pl(L, yt, vb), Pl(L, yb, vb));
  quad(Pl(R, yb, vf), Pl(R, yb, vb), Pl(R, yt, vb), Pl(R, yt, vf));
  if ((dormer.kind || 'gable') === 'shed') {
    quad(Pl(L - 0.15, yt + 0.05, vf + side * 0.3), Pl(R + 0.15, yt + 0.05, vf + side * 0.3), Pl(R + 0.15, yt + 0.4, vb), Pl(L - 0.15, yt + 0.4, vb));
  } else {
    const rh = (w / 2 + 0.15) * Math.tan((40 * Math.PI) / 180);
    for (const sgn of [-1, 1]) quad(Pl(u0 + sgn * (w / 2 + 0.15), yt, vf + side * 0.3), Pl(u0 + sgn * (w / 2 + 0.15), yt, vb), Pl(u0, yt + rh, vb), Pl(u0, yt + rh, vf + side * 0.3));
    tri(Pl(L, yt, vf), Pl(R, yt, vf), Pl(u0, yt + rh, vf));
  }
  const glass = [Pl(L + 0.15, yb + 0.35, vf + side * 0.01), Pl(R - 0.15, yb + 0.35, vf + side * 0.01), Pl(R - 0.15, yt - 0.15, vf + side * 0.01), Pl(L + 0.15, yt - 0.15, vf + side * 0.01)];
  return { tris, glass };
}
