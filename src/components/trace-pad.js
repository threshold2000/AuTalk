// Module 7 (trace-square) component — a thick-framed square canvas the child
// paints inside with a square brush. A stroke that crosses past the outer
// edge of the frame is cancelled and Oops is spoken.

// Geometry, expressed as a fraction of the pad size so everything scales
// together as the responsive canvas resizes.
// Frame thickness is ~1/3 of its original look, centred on the old midline.
const FRAME_OUTER = 0.127; // outer edge of the black frame, inset from canvas
const FRAME_INNER = 0.173; // inner edge of the black frame, inset from canvas
const BRUSH       = 0.11;  // brush side length
const BORDER      = 0.012; // gray border — only visible on the in-progress stroke

export function createTracePad() {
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
  let committed = []; // committed strokes: array of [x, y] arrays (in CSS px)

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
    const outSize = W - out * 2;
    const innSize = W - inn * 2;
    // thick black frame = outer rect minus inner rect
    ctx.fillStyle = '#111';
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

  // Live brush trail on the preview canvas: black band with a gray edge.
  // Two passes — all gray first, then black on top — so the black inner
  // never gets overwritten by a later stamp's gray outer rectangle.
  const renderBrushTrail = (ctx, strokePts) => {
    ctx.clearRect(0, 0, W, H);
    const path = stampPath(strokePts);
    if (!path.length) return;
    const b = BRUSH * W;
    const br = BORDER * W;
    const outerHalf = b / 2 + br;
    const innerHalf = b / 2;
    ctx.fillStyle = '#9aa0a6';
    for (const [x, y] of path) {
      ctx.fillRect(x - outerHalf, y - outerHalf, outerHalf * 2, outerHalf * 2);
    }
    ctx.fillStyle = '#000';
    for (const [x, y] of path) {
      ctx.fillRect(x - innerHalf, y - innerHalf, innerHalf * 2, innerHalf * 2);
    }
  };

  // Committed paint on the base canvas: pure black band, no gray edge.
  const paintCommittedStroke = (ctx, strokePts) => {
    const path = stampPath(strokePts);
    if (!path.length) return;
    const half = (BRUSH * W) / 2;
    ctx.fillStyle = '#000';
    for (const [x, y] of path) {
      ctx.fillRect(x - half, y - half, half * 2, half * 2);
    }
  };

  const replayCommitted = () => {
    const ctx = base.getContext('2d');
    drawFrame(ctx);
    for (const stroke of committed) paintCommittedStroke(ctx, stroke);
  };

  const resize = () => {
    const rect = pad.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    W = rect.width;
    H = rect.height;
    dpr = window.devicePixelRatio || 1;
    sizeCanvas(base);
    sizeCanvas(prev);
    replayCommitted();
  };

  // A brush stamp whose extent crosses past the outer edge of the frame is a
  // fail. Compare brush edges against the outer-frame inset.
  const isOutOfBounds = (x, y) => {
    const half = (BRUSH * W) / 2;
    const out  = FRAME_OUTER * W;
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

  const onUp = (e) => {
    if (!active || e.pointerId !== activePointerId) return;
    try { prev.releasePointerCapture?.(e.pointerId); } catch (_) {}
    if (failed) {
      // fail() owns the preview — its flash timeout will clear it.
    } else {
      if (pts.length) {
        committed.push(pts);
        replayCommitted();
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
    clearPreview();
    replayCommitted();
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
