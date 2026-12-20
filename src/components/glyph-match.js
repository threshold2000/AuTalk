// Handwriting check for 寫字練習: does the ink in a cell look like the target
// character? Both the ink and each character of the practice set (drawn in
// the demo font, plus common handwritten forms) are scaled into an N×N box
// by their bounding box — a narrow shape is widened part of the way, since
// handwriting is rarely as narrow as the font — thinned to 1px centre
// lines, and compared:
//   coverage — how closely the character's centre line is followed by ink
//   accuracy — how closely the ink's centre line stays on the character
// where "closely" only counts lines running in a similar direction.
// A missing stroke lowers coverage, an extra or wrong stroke lowers accuracy.
// The ink passes when the target scores (about) best of the whole set (so a
// 口 is not taken for 日, nor a 6 for 0) and its score clears a minimum (so
// a scribble or a half-written character does not pass).

import { CHINESE_STROKES } from '../data/handwriting-chars.js';

const N = 40;             // normalised box size
const MARGIN = 3;         // empty border kept around the shape inside the box
const PEN = 2.5;          // ink line width inside the normalised box
const MIN_INK_SPAN = 0.35; // tiny marks are not blown up past this share of the cell
const WIDEN = 1.6;        // a shape's short side is stretched by up to this much
const BINS = 8;           // stroke directions told apart (every 22.5°)
// Tuned on other fonts (Kai, Ming, handwriting fonts) and hand-drawn strokes,
// squashed/slanted/bent well beyond neat writing: ~95–99% of digits and
// Chinese pass, while ~1–5% of other characters and ~10% of random
// scribbles do.
const SIGMA = 6;          // closeness falloff (box px)
const MIN_SCORE = 0.65;
const RANK_MARGIN = 0.05; // the target may trail the best match by this much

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

// Scale/centre factors that fit a w×h shape into the box; the short side is
// widened by up to WIDEN (never past the long side).
const fit = (w, h, minSpan = 0) => {
  const W = Math.max(w, 1e-6), H = Math.max(h, 1e-6);
  const long = Math.max(W, H, minSpan);
  const s = (N - 2 * MARGIN) / long;
  const widen = Math.min(WIDEN, long / Math.min(W, H));
  const sx = W < H ? s * widen : s;
  const sy = H <= W ? s * widen : s;
  return { sx, sy, dx: (N - W * sx) / 2, dy: (N - H * sy) / 2 };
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
  return canvasSkeleton(big, threshold);
}

function canvasSkeleton(big, threshold) {
  const S = big.width;
  const data = big.getContext('2d').getImageData(0, 0, S, S).data;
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
  const { sx, sy, dx, dy } = fit(w, h);
  const box = makeCanvas(N, N);
  box.getContext('2d').drawImage(big, x0, y0, w, h, dx, dy, w * sx, h * sy);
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
  const { sx, sy, dx, dy } = fit(x1 - x0, y1 - y0, cellSize * MIN_INK_SPAN);
  const box = makeCanvas(N, N);
  const ctx = box.getContext('2d');
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = PEN;
  ctx.strokeStyle = '#000';
  ctx.fillStyle = '#000';
  const map = ([x, y]) => [(x - x0) * sx + dx, (y - y0) * sy + dy];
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

// Local stroke direction of every skeleton pixel, as one of BINS bins over
// 0–180° (-1 for an isolated dot), from the spread of its skeleton neighbours.
function directions(bits) {
  const bin = new Int8Array(N * N).fill(-1);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (!bits[y * N + x]) continue;
      let sxx = 0, syy = 0, sxy = 0, n = 0;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx, yy = y + dy;
          if ((dx || dy) && xx >= 0 && yy >= 0 && xx < N && yy < N && bits[yy * N + xx]) {
            sxx += dx * dx; syy += dy * dy; sxy += dx * dy; n++;
          }
        }
      }
      if (n < 2) continue;
      let theta = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      if (theta < 0) theta += Math.PI;
      bin[y * N + x] = Math.round(theta / (Math.PI / BINS)) % BINS;
    }
  }
  return bin;
}

// Skeleton plus its distance maps — to any of its pixels, and per direction
// to its pixels within one bin of that direction — so one side of a
// comparison is reusable.
export const shape = (bits) => {
  if (!bits) return null;
  const bin = directions(bits);
  const distB = [];
  for (let b = 0; b < BINS; b++) {
    const sel = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) {
      const off = Math.abs(bin[i] - b);
      if (bits[i] && (bin[i] < 0 || Math.min(off, BINS - off) <= 1)) sel[i] = 1;
    }
    distB.push(distanceMap(sel));
  }
  return { bits, bin, dist: distanceMap(bits), distB };
};

// Distance from pixel i of `self` to the nearest line of `other` running in
// a similar direction.
const near = (other, self, i) => (self.bin[i] < 0 ? other.dist[i] : other.distB[self.bin[i]][i]);

export function similarity(ink, ref, sigma = SIGMA) {
  if (!ink || !ref) return { coverage: 0, accuracy: 0, score: 0 };
  const closeness = (d) => Math.exp(-(d * d) / (2 * sigma * sigma));
  let cSum = 0, cN = 0, aSum = 0, aN = 0;
  for (let i = 0; i < N * N; i++) {
    if (ref.bits[i]) { cN++; cSum += closeness(near(ink, ref, i)); }
    if (ink.bits[i]) { aN++; aSum += closeness(near(ref, ink, i)); }
  }
  const coverage = cN ? cSum / cN : 0;
  const accuracy = aN ? aSum / aN : 0;
  const score = coverage + accuracy ? (2 * coverage * accuracy) / (coverage + accuracy) : 0;
  return { coverage, accuracy, score };
}

// Common handwritten forms that differ from the demo font, as strokes in a
// unit box: a plain 1, an open 4, a 9 with a straight tail, I and J with
// bars, single-storey a and g.
const HAND_FORMS = {
  1: [[[0.5, 0.05], [0.5, 0.95]]],
  4: [[[0.25, 0.05], [0.2, 0.62], [0.85, 0.62]], [[0.65, 0.15], [0.65, 0.95]]],
  9: [[[0.72, 0.3], [0.6, 0.1], [0.4, 0.08], [0.27, 0.22], [0.3, 0.42], [0.5, 0.5], [0.68, 0.42], [0.72, 0.3], [0.7, 0.95]]],
  I: [[[0.3, 0.08], [0.7, 0.08]], [[0.5, 0.08], [0.5, 0.92]], [[0.3, 0.92], [0.7, 0.92]]],
  J: [[[0.3, 0.08], [0.8, 0.08]], [[0.6, 0.08], [0.6, 0.75], [0.5, 0.9], [0.32, 0.9], [0.22, 0.75]]],
  a: [[[0.72, 0.32], [0.55, 0.2], [0.35, 0.25], [0.25, 0.5], [0.32, 0.75], [0.5, 0.8], [0.68, 0.68], [0.72, 0.32]],
      [[0.72, 0.2], [0.72, 0.82]]],
  g: [[[0.72, 0.22], [0.5, 0.1], [0.3, 0.2], [0.27, 0.38], [0.4, 0.5], [0.6, 0.48], [0.72, 0.35]],
      [[0.72, 0.1], [0.72, 0.8], [0.6, 0.95], [0.4, 0.95], [0.28, 0.85]]],
};

// Every reference shape of a character: the demo font, plus any handwritten
// form. A character scores its best match among them.
const refCache = new Map();
const refsFor = (char) => {
  if (!refCache.has(char)) {
    const refs = [shape(glyphSkeleton(char))];
    if (HAND_FORMS[char]) {
      refs.push(shape(inkSkeleton(HAND_FORMS[char].map((s) => s.map(([x, y]) => [x * 100, y * 100])), 100)));
    }
    refCache.set(char, refs);
  }
  return refCache.get(char);
};
const charScore = (ink, char) => Math.max(...refsFor(char).map((ref) => similarity(ink, ref).score));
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
    const score = charScore(ink, c);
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
