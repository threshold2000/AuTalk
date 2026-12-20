// Handwriting check for 寫字練習: does the ink in a cell look like the target
// character? Both the ink and each character of the practice set (drawn in
// the demo font) are scaled into an N×N box by their bounding box (aspect
// kept), thinned to 1px centre lines, and compared:
//   coverage — how closely the character's centre line is followed by ink
//   accuracy — how closely the ink's centre line stays on the character
// A missing stroke lowers coverage, an extra or wrong stroke lowers accuracy.
// The ink passes when the target scores (about) best of the whole set (so a
// 口 is not taken for 日, nor a 6 for 0) and its score clears a minimum (so
// a scribble or a half-written character does not pass).

import { CHINESE_STROKES } from '../data/handwriting-chars.js';

const N = 40;             // normalised box size
const MARGIN = 3;         // empty border kept around the shape inside the box
const PEN = 2.5;          // ink line width inside the normalised box
const SIGMA = 4.5;        // closeness falloff (box px)
const MIN_INK_SPAN = 0.35; // tiny marks are not blown up past this share of the cell
// Tuned on glyphs of other fonts (Kai, Ming, handwriting fonts) with small
// rotations/squashes standing in for handwriting: ~90% of those pass while
// ~3–6% of other characters and ~6–10% of random scribbles do.
export const MIN_SCORE = 0.75;
const RANK_MARGIN = 0.03; // the target may trail the best match by this much

const DEMO_FONT = '"PingFang TC", "Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';

const makeCanvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

// Zhang–Suen thinning: reduce a binary shape to its 1px centre line.
function thin(src) {
  const a = src.slice();
  const at = (x, y) => a[y * N + x];
  let changed = true;
  while (changed) {
    changed = false;
    for (let step = 0; step < 2; step++) {
      const del = [];
      for (let y = 1; y < N - 1; y++) {
        for (let x = 1; x < N - 1; x++) {
          if (!at(x, y)) continue;
          const p = [at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1),
                     at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1)];
          const b = p.reduce((s, v) => s + v, 0);
          if (b < 2 || b > 6) continue;
          let transitions = 0;
          for (let k = 0; k < 8; k++) if (!p[k] && p[(k + 1) % 8]) transitions++;
          if (transitions !== 1) continue;
          const [p2, , p4, , p6, , p8] = p;
          if (step === 0 ? (p2 && p4 && p6) || (p4 && p6 && p8)
                         : (p2 && p4 && p8) || (p2 && p6 && p8)) continue;
          del.push(y * N + x);
        }
      }
      if (del.length) {
        changed = true;
        for (const i of del) a[i] = 0;
      }
    }
  }
  return a;
}

// Distance from every box pixel to the nearest set pixel (chamfer 1 / √2).
function distanceMap(bits) {
  const d = new Float32Array(N * N);
  for (let i = 0; i < d.length; i++) d[i] = bits[i] ? 0 : 1e9;
  const relax = (i, j, w) => { if (d[j] + w < d[i]) d[i] = d[j] + w; };
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (x > 0) relax(i, i - 1, 1);
      if (y > 0) {
        relax(i, i - N, 1);
        if (x > 0) relax(i, i - N - 1, Math.SQRT2);
        if (x < N - 1) relax(i, i - N + 1, Math.SQRT2);
      }
    }
  }
  for (let y = N - 1; y >= 0; y--) {
    for (let x = N - 1; x >= 0; x--) {
      const i = y * N + x;
      if (x < N - 1) relax(i, i + 1, 1);
      if (y < N - 1) {
        relax(i, i + N, 1);
        if (x < N - 1) relax(i, i + N + 1, Math.SQRT2);
        if (x > 0) relax(i, i + N - 1, Math.SQRT2);
      }
    }
  }
  return d;
}

const toBits = (canvas, threshold) => {
  const data = canvas.getContext('2d').getImageData(0, 0, N, N).data;
  const bits = new Uint8Array(N * N);
  for (let i = 0; i < bits.length; i++) bits[i] = data[i * 4 + 3] > threshold ? 1 : 0;
  return bits;
};

// Scale/centre factors that fit a w×h shape into the box, aspect kept.
const fit = (w, h, minSpan = 0) => {
  const scale = (N - 2 * MARGIN) / Math.max(w, h, minSpan, 1e-6);
  return { scale, dx: (N - w * scale) / 2, dy: (N - h * scale) / 2 };
};

// Centre-line skeleton of a character drawn in a font. `transform` (tests
// only) lets a glyph be rotated/squashed to mimic handwriting variation.
export function glyphSkeleton(char, font = DEMO_FONT, transform = null, threshold = 40) {
  const S = 240;
  const big = makeCanvas(S, S);
  const g = big.getContext('2d');
  g.fillStyle = '#000';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `160px ${font}`;
  g.translate(S / 2, S / 2);
  if (transform) transform(g);
  g.fillText(char, 0, 0);
  const data = g.getImageData(0, 0, S, S).data;
  let x0 = S, y0 = S, x1 = -1, y1 = -1;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      if (data[(y * S + x) * 4 + 3] > 100) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const { scale, dx, dy } = fit(w, h);
  const box = makeCanvas(N, N);
  box.getContext('2d').drawImage(big, x0, y0, w, h, dx, dy, w * scale, h * scale);
  // a low alpha threshold keeps thin (serif) strokes that shrink below 1px
  return thin(toBits(box, threshold));
}

// Centre-line skeleton of the strokes written in a cell of `cellSize` px.
export function inkSkeleton(strokes, cellSize) {
  const pts = strokes.flat();
  if (!pts.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  const { scale, dx, dy } = fit(x1 - x0, y1 - y0, cellSize * MIN_INK_SPAN);
  const box = makeCanvas(N, N);
  const ctx = box.getContext('2d');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = PEN;
  ctx.strokeStyle = '#000';
  ctx.fillStyle = '#000';
  const map = ([x, y]) => [(x - x0) * scale + dx, (y - y0) * scale + dy];
  for (const stroke of strokes) {
    if (!stroke.length) continue;
    const m = stroke.map(map);
    ctx.beginPath();
    if (m.length === 1) {
      ctx.arc(m[0][0], m[0][1], PEN / 2, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.moveTo(m[0][0], m[0][1]);
    for (let i = 1; i < m.length; i++) ctx.lineTo(m[i][0], m[i][1]);
    ctx.stroke();
  }
  return thin(toBits(box, 90));
}

// Skeleton plus its distance map, so one side of a comparison is reusable.
export const shape = (bits) => (bits ? { bits, dist: distanceMap(bits) } : null);

export function similarity(ink, ref, sigma = SIGMA) {
  if (!ink || !ref) return { coverage: 0, accuracy: 0, score: 0 };
  const closeness = (d) => Math.exp(-(d * d) / (2 * sigma * sigma));
  let cSum = 0, cN = 0, aSum = 0, aN = 0;
  for (let i = 0; i < N * N; i++) {
    if (ref.bits[i]) { cN++; cSum += closeness(ink.dist[i]); }
    if (ink.bits[i]) { aN++; aSum += closeness(ref.dist[i]); }
  }
  const coverage = cN ? cSum / cN : 0;
  const accuracy = aN ? aSum / aN : 0;
  const score = coverage + accuracy ? (2 * coverage * accuracy) / (coverage + accuracy) : 0;
  return { coverage, accuracy, score };
}

const refCache = new Map();
const refFor = (char) => {
  if (!refCache.has(char)) refCache.set(char, shape(glyphSkeleton(char)));
  return refCache.get(char);
};

// Simpler characters (口 for 日, 工 for 王) look like the target with a stroke
// missing, so they get extra suspicion.
const fewerStrokes = (a, b) => (CHINESE_STROKES[a] ?? 0) < (CHINESE_STROKES[b] ?? 0);
// With a stroke short of the standard count, the target must beat every
// simpler character by this much.
const SHORT_MARGIN = 0.03;

// Rank `ink` against every character of `pool`; it looks like `target` when
// the target scores at least MIN_SCORE and is the best match — or within
// RANK_MARGIN of it, unless the best match is a simpler character.
export function judgeShape(ink, target, pool, short = false) {
  let best = null, bestScore = -1, targetScore = 0, simplerScore = 0;
  for (const c of new Set([...pool, target])) {
    const { score } = similarity(ink, refFor(c));
    if (score > bestScore) { bestScore = score; best = c; }
    if (c === target) targetScore = score;
    if (fewerStrokes(c, target)) simplerScore = Math.max(simplerScore, score);
  }
  const ranked = best === target
    || (targetScore >= bestScore - RANK_MARGIN && !fewerStrokes(best, target));
  const clear = !short || targetScore >= simplerScore + SHORT_MARGIN;
  return { ok: ranked && clear && targetScore >= MIN_SCORE, best, score: targetScore };
}

// Chinese characters are judged once at most one stroke is missing (joined
// strokes are common), and more strictly while that one is missing.
export function judgeInk(strokes, target, pool, cellSize) {
  const standard = CHINESE_STROKES[target] ?? 0;
  if (strokes.length < standard - 1) return { ok: false, best: null, score: 0 };
  return judgeShape(shape(inkSkeleton(strokes, cellSize)), target, pool, strokes.length < standard);
}
