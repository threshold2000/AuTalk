// Module 7 (trace-square) component — a canvas with a black square frame (or
// ring) the child paints inside with a matching square (or round) brush. A
// stroke that crosses past the outer edge of the frame is cancelled and Oops
// is spoken.

// Geometry, expressed as a fraction of the pad size so everything scales
// together as the responsive canvas resizes.
const BRUSH_PRESETS = {
  large:  0.15,
  medium: 0.11,
  small:  0.075,
};
const OPACITY_PRESETS = {
  solid:       1.0,
  translucent: 0.25, // paint accumulates additively: 4 overlapping strokes = full black
};
const FRAME_MIDLINE = 0.15;      // frame sits centred on this inset
const BRUSH_EDGE_PX = 1;         // gray outline of the live brush, inside its footprint
const FILL_DONE     = 0.995;     // share of the area inside the frame that must be solid black
const SHAPES = ['square', 'round'];

export function createTracePad({ brush = 'medium', opacity = 'solid', shape = 'square' } = {}) {
  const el = document.createElement('div');
  el.className = 'scene scene--tracepad';
  el.innerHTML = `
    <div class="tracepad">
      <canvas class="tracepad__base"></canvas>
      <canvas class="tracepad__preview"></canvas>
    </div>
  `;
  const pad  = el.querySelector('.tracepad');
  const base = el.querySelector('.tracepad__base');
  const prev = el.querySelector('.tracepad__preview');

  let W = 0, H = 0, dpr = 1;
  // Committed strokes: { pts: [[x,y], …], alpha, shape }. Each stroke paints
  // with the alpha and brush shape it had when it was drawn, so toggling them
  // later leaves older strokes alone and only affects fresh ones.
  let committed = [];

  let BRUSH  = BRUSH_PRESETS[brush] ?? BRUSH_PRESETS.medium;
  // Frame thickness tracks the brush: thickness = brush / 5, centred on
  // FRAME_MIDLINE so the frame always sits at the same visual depth.
  let FRAME_OUTER, FRAME_INNER;
  const recomputeFrame = () => {
    const t = BRUSH / 5;
    FRAME_OUTER = FRAME_MIDLINE - t / 2;
    FRAME_INNER = FRAME_MIDLINE + t / 2;
  };
  recomputeFrame();

  let currentAlpha = OPACITY_PRESETS[opacity] ?? OPACITY_PRESETS.solid;
  let currentShape = SHAPES.includes(shape) ? shape : 'square';

  // Scratch canvas used to render one stroke at full opacity before blitting
  // it onto the destination at the desired alpha — stamps overlap heavily, so
  // stacking them directly at a reduced globalAlpha would compound into solid
  // black. One stroke → one blit keeps each stroke's opacity uniform.
  const offscreen = document.createElement('canvas');
  // All committed paint is accumulated here with 'lighter' so opacities add
  // (0.25 × 4 = 1) instead of compounding (1 − 0.75⁴ ≈ 0.68).
  const paintLayer = document.createElement('canvas');

  const sizeCanvas = (c) => {
    c.width  = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    c.style.width  = `${W}px`;
    c.style.height = `${H}px`;
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  };

  const drawFrame = (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    const out = FRAME_OUTER * W;
    const inn = FRAME_INNER * W;
    ctx.fillStyle = '#111';
    if (currentShape === 'round') {
      // round area: a ring between the outer and inner circles
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, W / 2 - out, 0, Math.PI * 2);
      ctx.arc(W / 2, H / 2, W / 2 - inn, 0, Math.PI * 2);
      ctx.fill('evenodd');
      return;
    }
    const outSize = W - out * 2;
    const innSize = W - inn * 2;
    // thick black frame = outer rect minus inner rect
    ctx.fillRect(out, out, outSize, outSize);
    ctx.fillStyle = '#fff';
    ctx.fillRect(inn, inn, innSize, innSize);
  };

  // Interpolate a stroke's user-recorded points into evenly spaced stamp
  // positions so the trail reads as a continuous band.
  const stampPath = (strokePts) => {
    if (!strokePts.length) return [];
    const b = BRUSH * W;
    const step = Math.max(1, b * 0.25);
    const out = [strokePts[0]];
    for (let i = 1; i < strokePts.length; i++) {
      const [x0, y0] = strokePts[i - 1];
      const [x1, y1] = strokePts[i];
      const dx = x1 - x0, dy = y1 - y0;
      const dist = Math.hypot(dx, dy);
      const n = Math.max(1, Math.ceil(dist / step));
      for (let k = 1; k <= n; k++) {
        const t = k / n;
        out.push([x0 + dx * t, y0 + dy * t]);
      }
    }
    return out;
  };

  // Round brush: the swept area of a disc is the path stroked with round caps
  // and joins at the brush diameter (plus a disc at the start, so a single tap
  // still paints a dot).
  const paintRoundOffscreen = (ctx, strokePts, withBorder) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const sweep = (radius, color) => {
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.lineWidth = radius * 2;
      const [x0, y0] = strokePts[0];
      ctx.beginPath();
      ctx.arc(x0, y0, radius, 0, Math.PI * 2);
      ctx.fill();
      if (strokePts.length > 1) {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        for (let i = 1; i < strokePts.length; i++) ctx.lineTo(strokePts[i][0], strokePts[i][1]);
        ctx.stroke();
      }
    };
    const outerR = (BRUSH * W) / 2;
    if (withBorder) {
      sweep(outerR, '#9aa0a6');
      sweep(outerR - BRUSH_EDGE_PX, '#000');
    } else {
      sweep(outerR, '#000');
    }
  };

  // Render one stroke at full opacity onto the scratch canvas, covering the
  // brush's whole footprint. With a border the band is drawn in two passes —
  // the full footprint gray first, then black inset by the 1px edge — so a
  // later stamp's gray never covers an earlier stamp's black. Without a
  // border (committed paint) the whole footprint is black.
  const paintStrokeOffscreen = (strokePts, withBorder, shape) => {
    const ctx = offscreen.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    if (!strokePts.length) return false;
    if (shape === 'round') {
      paintRoundOffscreen(ctx, strokePts, withBorder);
      return true;
    }
    // Stamps are snapped to whole device pixels so the 1px edge stays crisp
    // instead of smearing into anti-aliased gray.
    const snap = (v) => Math.round(v * dpr) / dpr;
    const path = stampPath(strokePts).map(([x, y]) => [snap(x), snap(y)]);
    if (!path.length) return false;
    const outerHalf = snap((BRUSH * W) / 2);
    let innerHalf = outerHalf;
    if (withBorder) {
      innerHalf = outerHalf - BRUSH_EDGE_PX;
      ctx.fillStyle = '#9aa0a6';
      for (const [x, y] of path) {
        ctx.fillRect(x - outerHalf, y - outerHalf, outerHalf * 2, outerHalf * 2);
      }
    }
    ctx.fillStyle = '#000';
    for (const [x, y] of path) {
      ctx.fillRect(x - innerHalf, y - innerHalf, innerHalf * 2, innerHalf * 2);
    }
    return true;
  };

  // Copy one same-sized canvas onto another pixel for pixel. Drawing at W×H
  // would rescale slightly (the backing store is W×dpr rounded) and blur edges.
  const copyLayer = (ctx, src) => ctx.drawImage(src, 0, 0, src.width / dpr, src.height / dpr);

  const blitOffscreen = (ctx, alpha) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    copyLayer(ctx, offscreen);
    ctx.restore();
  };

  // Live brush trail on the preview canvas: black band with a gray edge, at
  // the current opacity so the child sees what the stroke will commit as.
  const renderBrushTrail = (ctx, strokePts) => {
    ctx.clearRect(0, 0, W, H);
    if (paintStrokeOffscreen(strokePts, true, currentShape)) blitOffscreen(ctx, currentAlpha);
  };

  // Committed paint: each stroke is black over the brush's whole footprint
  // (where the gray edge was too) at the alpha it was drawn with, added onto
  // the paint layer, which then goes over the frame.
  const replayCommitted = () => {
    const ctx = base.getContext('2d');
    drawFrame(ctx);
    const lctx = paintLayer.getContext('2d');
    lctx.clearRect(0, 0, W, H);
    lctx.save();
    lctx.globalCompositeOperation = 'lighter';
    for (const stroke of committed) {
      if (!paintStrokeOffscreen(stroke.pts, false, stroke.shape)) continue;
      lctx.globalAlpha = stroke.alpha;
      copyLayer(lctx, offscreen);
    }
    lctx.restore();
    copyLayer(ctx, paintLayer);
  };

  const resize = () => {
    const rect = pad.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    W = rect.width;
    H = rect.height;
    dpr = window.devicePixelRatio || 1;
    sizeCanvas(base);
    sizeCanvas(prev);
    sizeCanvas(offscreen);
    sizeCanvas(paintLayer);
    replayCommitted();
  };

  // A brush stamp whose extent crosses past the outer edge of the frame is a
  // fail. Compare brush edges against the outer-frame inset (for the round
  // area: the round brush's far edge against the ring's outer circle).
  const isOutOfBounds = (x, y) => {
    const half = (BRUSH * W) / 2;
    const out  = FRAME_OUTER * W;
    if (currentShape === 'round') {
      return Math.hypot(x - W / 2, y - H / 2) + half > W / 2 - out;
    }
    return (
      x - half < out ||
      y - half < out ||
      x + half > W - out ||
      y + half > H - out
    );
  };

  let active = false;
  let failed = false;
  let pts = [];
  let lastX = 0, lastY = 0;
  let activePointerId = null;

  const toLocal = (e) => {
    const r = prev.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const clearPreview = () => {
    const ctx = prev.getContext('2d');
    ctx.clearRect(0, 0, W, H);
  };

  const onDown = (e) => {
    if (active) return;
    e.preventDefault();
    activePointerId = e.pointerId;
    try { prev.setPointerCapture?.(e.pointerId); } catch (_) {}
    active = true;
    failed = false;
    pts = [];
    const [x, y] = toLocal(e);
    lastX = x; lastY = y;
    const ctx = prev.getContext('2d');
    prev.classList.remove('tracepad__preview--flash');
    pts.push([x, y]);
    renderBrushTrail(ctx, pts);
    if (isOutOfBounds(x, y)) fail();
  };

  const onMove = (e) => {
    if (!active || failed || e.pointerId !== activePointerId) return;
    const [x, y] = toLocal(e);
    const ctx = prev.getContext('2d');
    pts.push([x, y]);
    renderBrushTrail(ctx, pts);
    if (isOutOfBounds(x, y)) {
      fail();
      return;
    }
    lastX = x; lastY = y;
  };

  // Share of the area inside the frame (square or round) that is solid
  // black on the paint layer. Sampled once per CSS pixel.
  const filledShare = () => {
    const size = paintLayer.width;
    const inn = FRAME_INNER * W * dpr;
    const x0 = Math.ceil(inn);
    const box = Math.floor(size - inn) - x0;
    if (box <= 0) return 0;
    const data = paintLayer.getContext('2d').getImageData(x0, x0, box, box).data;
    const step = Math.max(1, Math.round(dpr));
    const c = size / 2;
    const r = size / 2 - inn;
    let total = 0, solid = 0;
    for (let y = 0; y < box; y += step) {
      for (let x = 0; x < box; x += step) {
        if (currentShape === 'round' && Math.hypot(x0 + x + 0.5 - c, x0 + y + 0.5 - c) > r) continue;
        total++;
        if (data[(y * box + x) * 4 + 3] >= 230) solid++;
      }
    }
    return total ? solid / total : 0;
  };

  let celebrated = false;
  const celebrate = () => {
    const layer = document.createElement('div');
    layer.className = 'tracepad__reward';
    const colors = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#ff8fd8', '#ff9f43'];
    for (let i = 0; i < 40; i++) {
      const bit = document.createElement('span');
      bit.className = 'tracepad__confetti';
      const angle = Math.random() * Math.PI * 2;
      const dist = W * (0.25 + Math.random() * 0.3);
      bit.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
      bit.style.setProperty('--dy', `${Math.sin(angle) * dist + W * 0.15}px`);
      bit.style.setProperty('--rot', `${Math.round(Math.random() * 720 - 360)}deg`);
      bit.style.background = colors[i % colors.length];
      bit.style.animationDelay = `${(Math.random() * 0.2).toFixed(2)}s`;
      layer.appendChild(bit);
    }
    const badge = document.createElement('div');
    badge.className = 'tracepad__badge';
    badge.innerHTML = '<span class="tracepad__star">⭐</span><span>太棒了！</span>';
    layer.appendChild(badge);
    pad.appendChild(layer);
    cheer();
    setTimeout(() => layer.remove(), 3200);
  };

  const onUp = (e) => {
    if (!active || e.pointerId !== activePointerId) return;
    try { prev.releasePointerCapture?.(e.pointerId); } catch (_) {}
    if (failed) {
      // fail() owns the preview — its flash timeout will clear it.
    } else {
      if (pts.length) {
        committed.push({ pts, alpha: currentAlpha, shape: currentShape });
        replayCommitted();
        if (!celebrated && filledShare() >= FILL_DONE) {
          celebrated = true;
          celebrate();
        }
      }
      clearPreview();
    }
    active = false;
    failed = false;
    pts = [];
    activePointerId = null;
  };

  const fail = () => {
    failed = true;
    // Tint the offending stroke red so the child sees where they went out,
    // flash it, then wipe the preview so the stroke leaves no mark.
    const ctx = prev.getContext('2d');
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = '#e53935';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    prev.classList.add('tracepad__preview--flash');
    oops();
    setTimeout(() => {
      prev.classList.remove('tracepad__preview--flash');
      clearPreview();
    }, 520);
  };

  prev.addEventListener('pointerdown',  onDown);
  prev.addEventListener('pointermove',  onMove);
  prev.addEventListener('pointerup',    onUp);
  prev.addEventListener('pointercancel', onUp);
  prev.addEventListener('pointerleave', (e) => {
    // Pointer capture keeps events flowing even past the edge; leave is only
    // triggered when capture was never obtained — treat it as an abort.
    if (active && e.pointerId === activePointerId && !prev.hasPointerCapture?.(e.pointerId)) {
      onUp(e);
    }
  });

  // Public reset: clear everything and redraw blank frame.
  el.reset = () => {
    committed = [];
    active = false;
    failed = false;
    pts = [];
    celebrated = false;
    pad.querySelector('.tracepad__reward')?.remove();
    clearPreview();
    replayCommitted();
  };

  // Changing brush size changes the frame geometry too, so start fresh.
  el.setBrush = (key) => {
    if (!(key in BRUSH_PRESETS)) return;
    BRUSH = BRUSH_PRESETS[key];
    recomputeFrame();
    el.reset();
  };

  // Opacity only affects strokes drawn from now on.
  el.setOpacity = (mode) => {
    if (!(mode in OPACITY_PRESETS)) return;
    currentAlpha = OPACITY_PRESETS[mode];
  };

  // The shape sets both the brush and the area to paint (square frame or
  // ring); a different area means starting fresh.
  el.setShape = (s) => {
    if (!SHAPES.includes(s)) return;
    currentShape = s;
    el.reset();
  };

  // Lazy resize via ResizeObserver so the canvases follow the scene's
  // responsive sizing without stretching.
  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(() => resize());
    ro.observe(pad);
  } else {
    window.addEventListener('resize', resize);
  }
  // Initial paint once laid out.
  requestAnimationFrame(resize);

  return el;
}

// Reward sound: a quick rising chime, then "太棒了" spoken.
function cheer() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      const ac = new Ctx();
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = 'triangle';
        o.frequency.value = freq;
        const t = ac.currentTime + i * 0.12;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        o.connect(g);
        g.connect(ac.destination);
        o.start(t);
        o.stop(t + 0.4);
      });
      setTimeout(() => ac.close?.(), 1200);
    }
  } catch (_) { /* no audio */ }
  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance('太棒了');
      u.lang = 'zh-TW';
      u.pitch = 1.3;
      window.speechSynthesis.speak(u);
    }
  } catch (_) { /* no speech */ }
}

function oops() {
  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance('Oops');
      u.lang = 'en-US';
      u.rate = 1.1;
      u.pitch = 1.2;
      window.speechSynthesis.speak(u);
      return;
    }
  } catch (_) { /* fall through */ }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ac = new Ctx();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(520, ac.currentTime);
    o.frequency.exponentialRampToValueAtTime(220, ac.currentTime + 0.28);
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.35, ac.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.32);
    o.connect(g); g.connect(ac.destination);
    o.start(); o.stop(ac.currentTime + 0.33);
  } catch (_) { /* give up */ }
}
