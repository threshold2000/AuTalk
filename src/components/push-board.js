// Module 9 (push-dots) component — 50 coloured dots and a round hole on the
// right, 5× a dot's diameter across. A finger (or pen) on the board brings
// up a square that pushes the dots; a dot whose centre gets over the hole
// drops in and disappears. All gone → reward, until reset(). shake() jolts
// the board and sends dots lying near an edge back toward the middle.

import { showReward, clearReward } from './reward.js';

const DOTS = 50;
const HOLE_RATIO = 5;     // hole diameter / dot diameter
const PUSHER_RATIO = 1.6; // pusher side / dot diameter
const SPREAD = 0.6;       // dots start in the middle 60% (each way) of the area left of the hole
const FRICTION = 5;       // 1/s — how fast a shaken dot slows down
const FALL_MS = 350;

export function createPushBoard() {
  const el = document.createElement('div');
  el.className = 'pushboard';
  const canvas = document.createElement('canvas');
  canvas.className = 'pushboard__canvas';
  el.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  let W = 0, H = 0, dpr = 1;
  let r = 0;                          // dot radius
  const hole = { x: 0, y: 0, r: 0 };
  let dots = [];                      // { x, y, vx, vy, color, fall }
  let pusher = null;                  // square centre while touching
  let target = null;                  // finger position
  let pointerId = null;
  let won = false;

  const half = () => r * PUSHER_RATIO; // half the pusher side (side = PUSHER_RATIO × 2r)

  const layout = () => {
    r = Math.min(W, H) / 40;
    hole.r = r * HOLE_RATIO;
    hole.x = W - hole.r - r * 2;
    hole.y = H / 2;
  };

  const scatter = () => {
    dots = [];
    const right = hole.x - hole.r - 2 * r; // the area left of the hole
    const hw = (right * SPREAD) / 2, hh = (H * SPREAD) / 2;
    const cx = right / 2, cy = H / 2;
    for (let i = 0; i < DOTS; i++) {
      // best of 40 random spots: the one farthest from the dots so far
      let x = cx, y = cy, best = -1;
      for (let k = 0; k < 40; k++) {
        const px = cx - hw + Math.random() * 2 * hw;
        const py = cy - hh + Math.random() * 2 * hh;
        const gap = dots.reduce((m, d) => Math.min(m, Math.hypot(d.x - px, d.y - py)), Infinity);
        if (gap > best) { best = gap; x = px; y = py; }
      }
      // golden-angle hues, alternating lightness: 50 distinct colours
      const color = `hsl(${(i * 137.508) % 360} 78% ${i % 2 ? 46 : 62}%)`;
      dots.push({ x, y, vx: 0, vy: 0, color, fall: null });
    }
    resolve(); // in case two ended up touching
  };

  const live = () => dots.filter((d) => !d.fall);

  const clampToWalls = (d) => {
    if (d.x < r) { d.x = r; d.vx = Math.abs(d.vx) * 0.3; }
    if (d.x > W - r) { d.x = W - r; d.vx = -Math.abs(d.vx) * 0.3; }
    if (d.y < r) { d.y = r; d.vy = Math.abs(d.vy) * 0.3; }
    if (d.y > H - r) { d.y = H - r; d.vy = -Math.abs(d.vy) * 0.3; }
  };

  // How far a dot must move to stop overlapping the pusher (null if clear).
  const pushOut = (d) => {
    const h = half();
    const cx = Math.min(Math.max(d.x, pusher.x - h), pusher.x + h);
    const cy = Math.min(Math.max(d.y, pusher.y - h), pusher.y + h);
    const nx = d.x - cx, ny = d.y - cy;
    const dist = Math.hypot(nx, ny);
    if (dist >= r) return null;
    if (dist > 1e-6) return [nx * (r - dist) / dist, ny * (r - dist) / dist];
    // centre inside the square: out through the nearest side
    const left = d.x - (pusher.x - h), right = pusher.x + h - d.x;
    const top = d.y - (pusher.y - h), bottom = pusher.y + h - d.y;
    const m = Math.min(left, right, top, bottom);
    if (m === left) return [-(left + r), 0];
    if (m === right) return [right + r, 0];
    if (m === top) return [0, -(top + r)];
    return [0, bottom + r];
  };

  // Settle overlaps: pusher → dots, dot ↔ dot, walls. A dot pinned against a
  // wall pushes the square back instead of being squeezed through it.
  const resolve = () => {
    const ds = live();
    for (let it = 0; it < 4; it++) {
      if (pusher) {
        for (const d of ds) {
          const c = pushOut(d);
          if (c) { d.x += c[0]; d.y += c[1]; }
        }
      }
      for (let i = 0; i < ds.length; i++) {
        for (let j = i + 1; j < ds.length; j++) {
          const a = ds[i], b = ds[j];
          const dx = b.x - a.x, dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist >= 2 * r) continue;
          const nx = dist > 1e-6 ? dx / dist : 1, ny = dist > 1e-6 ? dy / dist : 0;
          const k = (2 * r - dist) / 2;
          a.x -= nx * k; a.y -= ny * k;
          b.x += nx * k; b.y += ny * k;
        }
      }
      for (const d of ds) clampToWalls(d);
    }
    if (pusher) {
      for (const d of ds) {
        const c = pushOut(d);
        if (c) { pusher.x -= c[0]; pusher.y -= c[1]; }
      }
    }
  };

  // A dot whose centre is over the hole drops in.
  const dropIn = (now) => {
    for (const d of dots) {
      if (!d.fall && Math.hypot(d.x - hole.x, d.y - hole.y) < hole.r) {
        d.fall = { t0: now, x: d.x, y: d.y };
      }
    }
  };

  const step = (dt, now) => {
    if (pusher && target) {
      // steps of at most half a dot radius so a quick swipe cannot jump over
      // a dot; stop once a pinned dot holds the square back
      for (let s = 0; s < 24; s++) {
        const dx = target.x - pusher.x, dy = target.y - pusher.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.01) break;
        const k = Math.min(1, (r * 0.5) / dist);
        const px = pusher.x, py = pusher.y;
        pusher.x += dx * k;
        pusher.y += dy * k;
        resolve();
        dropIn(now);
        if (Math.hypot(pusher.x - px, pusher.y - py) < 0.01) break;
      }
    }
    const decay = Math.exp(-FRICTION * dt);
    let moving = false;
    for (const d of live()) {
      if (!d.vx && !d.vy) continue;
      moving = true;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= decay;
      d.vy *= decay;
      if (Math.hypot(d.vx, d.vy) < r * 0.2) { d.vx = 0; d.vy = 0; }
    }
    if (moving) { resolve(); dropIn(now); }
    const before = dots.length;
    dots = dots.filter((d) => !d.fall || now - d.fall.t0 < FALL_MS);
    if (!won && before && !dots.length) {
      won = true;
      showReward(el);
    }
  };

  const draw = (now) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    // hole
    const g = ctx.createRadialGradient(hole.x - hole.r * 0.2, hole.y - hole.r * 0.25, hole.r * 0.1, hole.x, hole.y, hole.r);
    g.addColorStop(0, '#000');
    g.addColorStop(0.75, '#1e1a17');
    g.addColorStop(1, '#4a4038');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, hole.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = Math.max(2, r * 0.25);
    ctx.strokeStyle = '#8c7a68';
    ctx.stroke();
    // dots (falling ones shrink toward the hole's centre)
    for (const d of dots) {
      let x = d.x, y = d.y, rr = r, alpha = 1;
      if (d.fall) {
        const p = Math.min(1, (now - d.fall.t0) / FALL_MS);
        const e = p * p;
        x = d.fall.x + (hole.x - d.fall.x) * e;
        y = d.fall.y + (hole.y - d.fall.y) * e;
        rr = r * (1 - 0.8 * p);
        alpha = 1 - p;
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.beginPath();
      ctx.arc(x - rr * 0.35, y - rr * 0.35, rr * 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // pusher
    if (pusher) {
      const h = half();
      ctx.fillStyle = 'rgba(77, 150, 255, 0.3)';
      ctx.strokeStyle = '#2f6fd6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.rect(pusher.x - h, pusher.y - h, 2 * h, 2 * h);
      ctx.fill();
      ctx.stroke();
    }
  };

  const resize = () => {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const oldW = W, oldH = H;
    W = rect.width;
    H = rect.height;
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    layout();
    if (!oldW) {
      scatter();
    } else {
      for (const d of dots) { d.x *= W / oldW; d.y *= H / oldH; }
      resolve();
    }
  };

  const toLocal = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  canvas.addEventListener('pointerdown', (e) => {
    // One square at a time; a new first finger means the old touch ended
    // even if its up event never arrived.
    if (pointerId !== null && !e.isPrimary) return;
    if (!W) resize();
    e.preventDefault();
    pointerId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    target = toLocal(e);
    pusher = { ...target };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === pointerId) target = toLocal(e);
  });
  const lift = (e) => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    pusher = null;
    target = null;
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  // keep iPadOS from scrolling, zooming or starting Scribble on the board
  const blockTouch = (e) => { if (e.cancelable) e.preventDefault(); };
  canvas.addEventListener('touchstart', blockTouch, { passive: false });
  canvas.addEventListener('touchmove', blockTouch, { passive: false });

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(el);

  // Animation loop; ends once the page is left.
  let mounted = false;
  let last = 0;
  const tick = (now) => {
    if (el.isConnected) mounted = true;
    else if (mounted) return;
    if (!W) resize();
    if (W) {
      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 0;
      step(dt, now);
      draw(now);
    }
    last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  const shake = () => {
    el.classList.remove('pushboard--shake');
    void el.offsetWidth;
    el.classList.add('pushboard--shake');
    const edge = 3 * r;
    for (const d of live()) {
      if (Math.min(d.x, W - d.x, d.y, H - d.y) - r > edge) continue;
      const angle = Math.atan2(H / 2 - d.y, W / 2 - d.x) + (Math.random() - 0.5) * 0.6;
      const travel = r * (6 + Math.random() * 4);
      d.vx = Math.cos(angle) * travel * FRICTION;
      d.vy = Math.sin(angle) * travel * FRICTION;
    }
  };

  const reset = () => {
    clearReward(el);
    won = false;
    pusher = null;
    target = null;
    pointerId = null;
    if (W) scatter();
  };

  return { el, shake, reset };
}
