// Sun and moon for the real sky; no three.js, so it can be tested in node.
// Derived from SunCalc 1.9.0, Copyright (c) 2014, Vladimir Agafonkin, BSD-2-Clause, https://github.com/mourner/suncalc
// Full license: licenses/suncalc-1.9.0.txt
const RAD = Math.PI / 180, DAY = 864e5, J1970 = 2440588, J2000 = 2451545, OBL = RAD * 23.4397;
const toDays = (ms) => ms / DAY - 0.5 + J1970 - J2000;
const ra = (l, b) => Math.atan2(Math.sin(l) * Math.cos(OBL) - Math.tan(b) * Math.sin(OBL), Math.cos(l));
const dec = (l, b) => Math.asin(Math.sin(b) * Math.cos(OBL) + Math.cos(b) * Math.sin(OBL) * Math.sin(l));
const sidereal = (d, lw) => RAD * (280.16 + 360.9856235 * d) - lw;
const azim = (H, phi, de) => Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(de) * Math.cos(phi));
const alt = (H, phi, de) => Math.asin(Math.sin(phi) * Math.sin(de) + Math.cos(phi) * Math.cos(de) * Math.cos(H));
function sunCoords(d) {
  const M = RAD * (357.5291 + 0.98560028 * d);
  const C = RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + RAD * 102.9372 + Math.PI;
  return { ra: ra(L, 0), dec: dec(L, 0) };
}
function moonCoords(d) {
  const L = RAD * (218.316 + 13.176396 * d), M = RAD * (134.963 + 13.064993 * d), F = RAD * (93.272 + 13.22935 * d);
  const l = L + RAD * 6.289 * Math.sin(M), b = RAD * 5.128 * Math.sin(F);
  return { ra: ra(l, b), dec: dec(l, b), dist: 385001 - 20905 * Math.cos(M) };
}
// compass azimuth (0 = north, 90 = east) and elevation in degrees
const toCompass = (H, phi, de) => ({ az: ((azim(H, phi, de) / RAD) + 180 + 360) % 360, el: alt(H, phi, de) / RAD });
export function sunPosition(ms, lat, lng) {
  const d = toDays(ms), c = sunCoords(d);
  return toCompass(sidereal(d, -lng * RAD) - c.ra, lat * RAD, c.dec);
}
export function moonPosition(ms, lat, lng) {
  const d = toDays(ms), c = moonCoords(d);
  return toCompass(sidereal(d, -lng * RAD) - c.ra, lat * RAD, c.dec);
}
// phase 0 = new moon, 0.25 first quarter, 0.5 full, 0.75 last quarter; fraction = lit part
export function moonPhase(ms) {
  const d = toDays(ms), s = sunCoords(d), m = moonCoords(d), sd = 149598000;
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sd * Math.sin(phi), m.dist - sd * Math.cos(phi));
  const ang = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra), Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
  return { fraction: (1 + Math.cos(inc)) / 2, phase: 0.5 + (0.5 * inc * (ang < 0 ? -1 : 1)) / Math.PI };
}
export function siderealAngle(ms, lng) { return sidereal(toDays(ms), -lng * RAD); }


// how much the stars show: 0 by day, 1 in a dark night
export const starAmount = (el) => Math.max(0, Math.min(1, (-el - 5) / 9));
