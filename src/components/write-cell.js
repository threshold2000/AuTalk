// A single 1.5cm × 1.5cm writing cell. Two kinds:
//   - demo cell: static character on the left column.
//   - practice cell: pointer-driven canvas pair (base + preview). A stroke
//     whose brush edge crosses the cell boundary fails: the stroke tints
//     red, the cell flashes three times, Oops is spoken, and the whole
//     cell is wiped (every previously committed stroke included).
//     Shortly after the pen lifts, the ink is compared with the row's
//     character; once it looks like it, the cell turns light green and
//     takes no more strokes.

import { judgeInk } from './glyph-match.js';

const LINE = 3; // CSS px — pencil-like stroke thickness for a 1.5cm cell
// Judge only once the pen has rested this long, so a character is not
// judged (and passed) halfway while the next stroke is on its way.
const JUDGE_DELAY = 900;

// Once an Apple Pencil has been used, finger/palm touches are ignored so a
// hand resting on the screen can't start strokes in other cells.
let penSeen = false;

export function createWriteCell({ demo = null, onSolved = null } = {}) {
  const el = document.createElement('div');
  el.className = 'wcell' + (demo != null ? ' wcell--demo' : '');

  if (demo != null) {
    const label = document.createElement('div');
    label.className = 'wcell__demo';
    label.textContent = demo;
    el.appendChild(label);
    return {
      el,
      reset: () => {},
      setDemo: (c) => { label.textContent = c ?? ''; },
    };
  }

  const base = document.createElement('canvas');
  base.className = 'wcell__base';
  const prev = document.createElement('canvas');
  prev.className = 'wcell__preview';
  el.append(base, prev);

  let W = 0, H = 0, dpr = 1;
  let committed = [];
  let active = false;
  let failed = false;
  let pts = [];
  let activeId = null;
  let flashTimer = null;
  // What this cell should look like: the row's character and the practice
  // set it is ranked against.
  let target = null;
  let pool = [];
  let solved = false;
  let judgeTimer = null;

  const cancelJudge = () => {
    if (judgeTimer) { clearTimeout(judgeTimer); judgeTimer = null; }
  };
  const scheduleJudge = () => {
    cancelJudge();
    if (!target || solved || !committed.length) return;
    judgeTimer = setTimeout(() => {
      judgeTimer = null;
      if (solved || active || !committed.length) return;
      if (judgeInk(committed, target, pool, Math.min(W, H)).ok) {
        solved = true;
        el.classList.add('wcell--done');
        onSolved?.();
      }
    }, JUDGE_DELAY);
  };

  const sizeCanvas = (c) => {
    c.width  = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    c.style.width  = `${W}px`;
    c.style.height = `${H}px`;
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  };

  const paintStroke = (ctx, stroke, color) => {
    if (!stroke.length) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = LINE;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(stroke[0][0], stroke[0][1]);
    for (let i = 1; i < stroke.length; i++) ctx.lineTo(stroke[i][0], stroke[i][1]);
    ctx.stroke();
    if (stroke.length === 1) {
      ctx.beginPath();
      ctx.arc(stroke[0][0], stroke[0][1], LINE / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const replayBase = () => {
    const ctx = base.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    for (const s of committed) paintStroke(ctx, s, '#000');
  };

  const clearPreview = () => {
    const ctx = prev.getContext('2d');
    ctx.clearRect(0, 0, W, H);
  };

  const outOfBounds = (x, y) => {
    const half = LINE / 2;
    return x - half < 0 || y - half < 0 || x + half > W || y + half > H;
  };

  const redrawPreview = () => {
    clearPreview();
    paintStroke(prev.getContext('2d'), pts, '#000');
  };

  // Append pointer positions to the live stroke and redraw it; fail as soon
  // as a point leaves the cell (after drawing it, so the red tint covers it).
  const addPoints = (events) => {
    const r = prev.getBoundingClientRect();
    for (const ev of events) {
      const x = ev.clientX - r.left;
      const y = ev.clientY - r.top;
      pts.push([x, y]);
      if (outOfBounds(x, y)) {
        redrawPreview();
        fail();
        return;
      }
    }
    redrawPreview();
  };

  const fail = () => {
    if (failed) return;
    failed = true;
    // Tint the whole stroke on the preview red, then blink via CSS class.
    const ctx = prev.getContext('2d');
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = '#e53935';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
    // Re-trigger the flash animation.
    el.classList.remove('wcell--flashing');
    void el.offsetWidth;
    el.classList.add('wcell--flashing');
    oops();
    if (flashTimer) clearTimeout(flashTimer);
    flashTimer = setTimeout(finishWipe, 720);
  };

  // The post-fail wipe. Also run early if a new stroke starts mid-flash, so
  // the wipe can't erase the stroke the child is writing next.
  const finishWipe = () => {
    if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }
    cancelJudge();
    el.classList.remove('wcell--flashing');
    committed = [];
    replayBase();
    clearPreview();
  };

  // While a stroke is active, move/up/cancel are heard on window: a pen
  // lifted just outside the small cell (or an up event that never reaches
  // the canvas) would otherwise leave the cell stuck as "active" and every
  // following stroke in it would be ignored.
  const listen = (on) => {
    const method = on ? 'addEventListener' : 'removeEventListener';
    window[method]('pointermove', onMove);
    window[method]('pointerup', onUp);
    window[method]('pointercancel', onUp);
  };

  const endStroke = () => {
    listen(false);
    if (!failed) {
      if (pts.length > 0) {
        committed.push(pts);
        replayBase();
        scheduleJudge();
      }
      clearPreview();
    }
    active = false;
    failed = false;
    pts = [];
    activeId = null;
  };

  const onDown = (e) => {
    if (e.pointerType === 'pen') penSeen = true;
    else if (penSeen && e.pointerType === 'touch') return; // palm resting while writing with a pen
    if (solved) return; // passed: locked
    if (!W) resize(); // touched before the first layout pass sized the canvases
    cancelJudge();
    // A new contact means the previous one is over, even if its up event
    // never arrived (the pen's pointerId may be reused between strokes).
    if (active) endStroke();
    if (flashTimer) finishWipe();
    e.preventDefault();
    activeId = e.pointerId;
    try { prev.setPointerCapture?.(e.pointerId); } catch (_) {}
    active = true;
    failed = false;
    pts = [];
    listen(true);
    addPoints([e]);
  };

  const onMove = (e) => {
    if (!active || failed || e.pointerId !== activeId) return;
    // Pen moves arrive once per frame; the coalesced list holds the
    // positions in between, which matter for quick short strokes.
    const coalesced = e.getCoalescedEvents?.();
    addPoints(coalesced && coalesced.length ? coalesced : [e]);
  };

  const onUp = (e) => {
    if (!active || e.pointerId !== activeId) return;
    try { prev.releasePointerCapture?.(e.pointerId); } catch (_) {}
    // The lift point is usually past the last move event on a fast stroke;
    // without it the end of the stroke is cut off.
    if (!failed && e.type === 'pointerup') addPoints([e]);
    endStroke();
  };

  prev.addEventListener('pointerdown', onDown);
  // iPadOS Scribble (Apple Pencil handwriting recognition) swallows the
  // pointer events of quick follow-up strokes unless the touch events on the
  // drawing target are cancelled (WebKit bug 217430).
  const blockTouch = (e) => { if (e.cancelable) e.preventDefault(); };
  prev.addEventListener('touchstart', blockTouch, { passive: false });
  prev.addEventListener('touchmove', blockTouch, { passive: false });

  const reset = () => {
    listen(false);
    if (flashTimer) { clearTimeout(flashTimer); flashTimer = null; }
    cancelJudge();
    solved = false;
    el.classList.remove('wcell--flashing', 'wcell--done');
    committed = [];
    active = false;
    failed = false;
    pts = [];
    activeId = null;
    clearPreview();
    replayBase();
  };

  const resize = () => {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    W = rect.width;
    H = rect.height;
    dpr = window.devicePixelRatio || 1;
    sizeCanvas(base);
    sizeCanvas(prev);
    replayBase();
  };

  if ('ResizeObserver' in window) {
    const ro = new ResizeObserver(() => resize());
    ro.observe(el);
  }
  requestAnimationFrame(resize);

  const setTarget = (char, charPool) => {
    target = char || null;
    pool = charPool || [];
  };

  return { el, reset, setTarget, setDemo: () => {} };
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
  } catch (_) {}
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ac = new Ctx();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(520, ac.currentTime);
    o.frequency.exponentialRampToValueAtTime(220, ac.currentTime + 0.25);
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.3, ac.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.28);
    o.connect(g); g.connect(ac.destination);
    o.start(); o.stop(ac.currentTime + 0.3);
  } catch (_) {}
}
