// Bedienelemente anordnen (1.16): drag the chips, Rundgang, clock, Designs, Zuhause, Anzeige … with the mouse (or a finger)
// to where you want them. Positions are the element's centre in % of the app (settings.uiPos = { id: { x, y } }), so they
// follow the screen size; with „Anzeige nur für dieses Gerät“ every screen keeps its own (uiPos is in DEVICE_KEYS).
// Dashboard cards use the same positions (1.17); the card option fixed_layout: true keeps their fixed order instead.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

// id, name, element to measure inside the app
export const MOVABLE = [
  ['chips', 'Status-Chips', '.fx-statuschips'],
  ['walk', 'Rundgang', '.fx-right-top'],
  ['quick', '⚡ ◫ Schalter', '.fx-quick'],
  ['tools', 'Runde Knöpfe', '.fx-left-bottom'],
  ['designs', 'Designs', 'button.fx-designs'],
  ['home', 'Zuhause', '.fx-homebtn'],
  ['display', 'Anzeige', '.fx-dispwrap'],
  ['time', 'Zeitreise', '.fx-timebtn'],
  ['clock', 'Uhr', '.fx-clock'],
];

// an element somewhere else than its default place: centred on pos (in % of the app)
export function Free({ id, pos, className = '', children }) {
  return <div className={'fx-free ' + className} data-mv={id} style={{ left: pos.x + '%', top: pos.y + '%' }}>{children}</div>;
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round1 = (v) => Math.round(v * 10) / 10;

// the drag handles over every movable element while arranging, plus the bar with Fertig / Zurücksetzen
export function ArrangeLayer({ rootRef, pos, onLive, onCommit, onReset, onResetAll, onDone, onEditor }) {
  const [boxes, setBoxes] = useState([]);
  const drag = useRef(null);
  const measure = () => {
    const root = rootRef.current; if (!root) return;
    const R = root.getBoundingClientRect();
    const out = [];
    for (const [id, name, sel] of MOVABLE) {
      const el = root.querySelector(sel); if (!el) continue;
      const b = el.getBoundingClientRect(); if (b.width < 2 || b.height < 2) continue;
      out.push({ id, name, x: b.left - R.left, y: b.top - R.top, w: b.width, h: b.height, moved: !!pos[id] });
    }
    setBoxes((old) => (JSON.stringify(old) === JSON.stringify(out) ? old : out));
  };
  useLayoutEffect(measure);
  useEffect(() => { const h = () => measure(); window.addEventListener('resize', h); const t = setInterval(h, 400); return () => { window.removeEventListener('resize', h); clearInterval(t); }; }, []);
  const down = (e, b) => {
    if (e.button && e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const R = rootRef.current.getBoundingClientRect();
    drag.current = { id: b.id, px: e.clientX, py: e.clientY, cx: b.x + b.w / 2, cy: b.y + b.h / 2, w: b.w, h: b.h, W: R.width, H: R.height, last: null };
    e.currentTarget.setPointerCapture && e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    const d = drag.current; if (!d) return;
    // the whole element stays inside the app
    const cx = clamp(d.cx + e.clientX - d.px, d.w / 2 + 4, d.W - d.w / 2 - 4), cy = clamp(d.cy + e.clientY - d.py, d.h / 2 + 4, d.H - d.h / 2 - 4);
    d.last = { x: round1((cx / d.W) * 100), y: round1((cy / d.H) * 100) };
    onLive(d.id, d.last);
  };
  const up = () => { const d = drag.current; drag.current = null; if (d && d.last) onCommit(d.id, d.last); };
  return (
    <div className="fx-arrange" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {boxes.map((b) => (
        <div key={b.id} className={'fx-grip' + (b.moved ? ' moved' : '')} data-grip={b.id} style={{ left: b.x - 4, top: b.y - 4, width: b.w + 8, height: b.h + 8 }} onPointerDown={(e) => down(e, b)} title={'„' + b.name + '“ verschieben'}>
          <span>{b.name}</span>
          {b.moved && <button aria-label={b.name + ' zurück an den Standardplatz'} title="Zurück an den Standardplatz" onPointerDown={(e) => e.stopPropagation()} onClick={() => onReset(b.id)}>↺</button>}
        </div>
      ))}
      <div className="fx-arrangebar">
        <b>✥ Bedienelemente anordnen</b>
        <small>Ziehe Knöpfe, Chips und Menüs mit der Maus an ihren Platz.</small>
        <div className="np-actions">
          <button onClick={onResetAll}>↺ Alles zurücksetzen</button>
          {onEditor && <button onClick={onEditor}>✏️ Zum Editor</button>}
          <button className="np-primary" onClick={onDone}>✓ Fertig</button>
        </div>
      </div>
    </div>
  );
}
