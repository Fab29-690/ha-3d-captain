// Wall view: one wall seen from the front, with its doors, windows and the furniture standing at it.
// Everything can be dragged sideways (along the wall) and up/down; measures in centimetres.
import React, { useRef, useState } from 'react';
import { pointInPoly, polyLabelPoint, FURNITURE, OPENING_KINDS } from './model.js';

export default function WallView({ plan, floor, wall, update, snapshot, units, onClose }) {
  const ref = useRef(null);
  const [drag, setDrag] = useState(null);
  const [sel, setSel] = useState(null);
  const H = floor.height || 2.6;
  const L = Math.hypot(wall.b[0] - wall.a[0], wall.b[1] - wall.a[1]);
  const dir = [(wall.b[0] - wall.a[0]) / L, (wall.b[1] - wall.a[1]) / L];
  // look at the wall from inside the first room
  let n = [-dir[1], dir[0]];
  const room = plan.rooms.find((r) => r.id === wall.rooms[0]);
  if (room) { const c = polyLabelPoint(room.points); const mid = [(wall.a[0] + wall.b[0]) / 2, (wall.a[1] + wall.b[1]) / 2]; if ((c[0] - mid[0]) * n[0] + (c[1] - mid[1]) * n[1] < 0) n = [-n[0], -n[1]]; }
  // viewer faces -n; screen-right is the wall direction or its opposite
  const facing = [-n[0], -n[1]], right = [-facing[1], facing[0]];
  const flip = right[0] * dir[0] + right[1] * dir[1] < 0;
  const uOf = (x, y) => { const t = (x - wall.a[0]) * dir[0] + (y - wall.a[1]) * dir[1]; return flip ? L - t : t; };
  const ptAt = (u) => { const t = flip ? L - u : u; return [wall.a[0] + dir[0] * t, wall.a[1] + dir[1] * t]; };
  const dist = (x, y) => (x - wall.a[0]) * n[0] + (y - wall.a[1]) * n[1];

  const openings = plan.openings.filter((o) => o.floorId === floor.id && Math.abs(dist(o.x, o.y)) < 0.3 && uOf(o.x, o.y) > -0.05 && uOf(o.x, o.y) < L + 0.05);
  const furn = plan.furniture.filter((f) => {
    if (f.floorId !== floor.id) return false;
    const dd = dist(f.x, f.y); const u = uOf(f.x, f.y);
    return dd > -0.1 && dd < 0.9 && u > -0.3 && u < L + 0.3 && (!room || pointInPoly([f.x, f.y], room.points) || dd < 0.5);
  });
  const extent = (f) => { const a = (f.rot || 0) - Math.atan2(dir[1], dir[0]); return Math.abs(f.w * Math.cos(a)) + Math.abs(f.d * Math.sin(a)); };
  const items = [
    ...openings.map((o) => ({ type: 'opening', o, u: uOf(o.x, o.y), w: o.width, y0: o.sill || 0, h: o.height, label: (OPENING_KINDS[o.kind] || {}).name })),
    ...furn.map((f) => ({ type: 'furniture', o: f, u: uOf(f.x, f.y), w: extent(f), y0: f.elev ?? (FURNITURE[f.kind] || {}).elev ?? 0, h: f.h, label: (FURNITURE[f.kind] || {}).name || f.kind })),
  ];

  const pad = 50, W = 1000, S = (W - pad * 2) / Math.max(L, 1), Ht = H * S + pad * 2 + 40;
  const X = (u) => pad + u * S, Y = (y) => pad + (H - y) * S;
  const fmt = (m) => (units === 'ft' ? Math.round(m * 39.37) + '″' : Math.round(m * 100) + ' cm');
  const toLocal = (e) => { const r = ref.current.getBoundingClientRect(); const k = W / r.width; return [((e.clientX - r.left) * k - pad) / S, H - ((e.clientY - r.top) * k - pad) / S]; };

  const down = (e, it) => { e.stopPropagation(); ref.current.setPointerCapture(e.pointerId); setSel(it.o.id); if (it.o.fixed || plan.locked) return; snapshot(); setDrag({ it, start: toLocal(e), u: it.u, y0: it.y0 }); };
  const move = (e) => {
    if (!drag) return;
    const [u, y] = toLocal(e);
    let nu = Math.round((drag.u + u - drag.start[0]) * 100) / 100;
    nu = Math.max(drag.it.w / 2, Math.min(L - drag.it.w / 2, nu));
    let ny = Math.max(0, Math.round((drag.y0 + y - drag.start[1]) * 100) / 100);
    const p = ptAt(nu);
    update((pl) => {
      const list = drag.it.type === 'opening' ? pl.openings : pl.furniture;
      const o = list.find((x) => x.id === drag.it.o.id); if (!o) return;
      if (drag.it.type === 'opening') { o.x = p[0]; o.y = p[1]; o.sill = ny; }
      else { const dd = dist(o.x, o.y); o.x = p[0] + n[0] * dd; o.y = p[1] + n[1] * dd; o.elev = ny > 0.01 ? ny : undefined; }
    }, false);
  };
  // dimension chain along the bottom: wall start, every item edge, wall end
  const edges = [0, L, ...items.flatMap((it) => [it.u - it.w / 2, it.u + it.w / 2])].map((v) => Math.max(0, Math.min(L, v))).sort((a, b) => a - b).filter((v, i, a) => i === 0 || v - a[i - 1] > 0.02);
  return (
    <div className="fx-wallview">
      <div className="fx-wv-head"><b>🧱 Wandansicht</b><span>{fmt(L)} lang · {fmt(H)} hoch{room ? ' · von ' + room.name + ' aus' : ''}</span><span className="fx-spacer" /><span className="np-hint">Türen, Fenster und Möbel seitlich und in der Höhe ziehen.</span><button onClick={onClose}>Zurück zum Grundriss</button></div>
      <svg ref={ref} viewBox={`0 0 ${W} ${Ht}`} onPointerMove={move} onPointerUp={() => setDrag(null)} onPointerDown={() => setSel(null)}>
        <rect x={X(0)} y={Y(H)} width={L * S} height={H * S} className="wv-wall" />
        <line x1={X(0) - 20} y1={Y(0)} x2={X(L) + 20} y2={Y(0)} className="wv-floor" />
        {items.map((it) => (
          <g key={it.o.id} className={'wv-item ' + it.type + (sel === it.o.id ? ' sel' : '') + (it.o.fixed ? ' fixed' : '')} onPointerDown={(e) => down(e, it)}>
            <rect x={X(it.u - it.w / 2)} y={Y(it.y0 + it.h)} width={it.w * S} height={it.h * S} rx="3" />
            <text x={X(it.u)} y={Y(it.y0 + it.h / 2)} textAnchor="middle">{it.label}</text>
            {sel === it.o.id && <>
              <text x={X(it.u)} y={Y(it.y0 + it.h) - 8} textAnchor="middle" className="wv-dim">{fmt(it.w)} × {fmt(it.h)}</text>
              {it.y0 > 0.01 && <><line x1={X(it.u)} y1={Y(0)} x2={X(it.u)} y2={Y(it.y0)} className="wv-dimline" /><text x={X(it.u) + 6} y={Y(it.y0 / 2)} className="wv-dim">{fmt(it.y0)}</text></>}
            </>}
          </g>
        ))}
        {edges.slice(0, -1).map((e0, i) => {
          const e1 = edges[i + 1];
          return <g key={i} className="wv-chain"><line x1={X(e0)} y1={Y(0) + 24} x2={X(e1)} y2={Y(0) + 24} /><line x1={X(e0)} y1={Y(0) + 18} x2={X(e0)} y2={Y(0) + 30} /><line x1={X(e1)} y1={Y(0) + 18} x2={X(e1)} y2={Y(0) + 30} /><text x={(X(e0) + X(e1)) / 2} y={Y(0) + 42} textAnchor="middle">{fmt(e1 - e0)}</text></g>;
        })}
        <text x={X(L) + 10} y={Y(H) + 4} className="wv-dim">{fmt(H)}</text>
      </svg>
    </div>
  );
}
