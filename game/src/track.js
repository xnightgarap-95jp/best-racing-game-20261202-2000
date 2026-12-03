// The Cinder Loop circuit: a closed Catmull-Rom spline through the control
// points, sampled into a lookup table of positions, headings, curvature and
// distance along the lap. Everything that needs the track — the physics, the
// rivals, the lap counter, the minimap — asks this module, never raw points.

import { TRACK, TRACK_POINTS } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const points = TRACK_POINTS;
  const count = points.length;
  const perSegment = Math.max(4, Math.floor(TRACK.samples / count));
  const raw = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let step = 0; step < perSegment; step += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, step / perSegment));
    }
  }
  // Resample to even spacing so distance along the lap is a table lookup.
  const total = raw.length;
  const cum = [0];
  for (let i = 1; i <= total; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % total];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[total];
  const spacing = length / TRACK.samples;
  const samples = [];
  let seg = 0;
  for (let i = 0; i < TRACK.samples; i += 1) {
    const target = i * spacing;
    while (seg < total - 1 && cum[seg + 1] < target) seg += 1;
    const a = raw[seg];
    const b = raw[(seg + 1) % total];
    const span = cum[seg + 1] - cum[seg] || 1;
    const t = (target - cum[seg]) / span;
    const x = a[0] + (b[0] - a[0]) * t;
    const y = a[1] + (b[1] - a[1]) * t;
    samples.push({ x, y, distance: target, angle: 0, curve: 0 });
  }
  for (let i = 0; i < TRACK.samples; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % TRACK.samples];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < TRACK.samples; i += 1) {
    const a = samples[i];
    const prev = samples[(i - 1 + TRACK.samples) % TRACK.samples];
    const next = samples[(i + 1) % TRACK.samples];
    const dAngle = Math.atan2(Math.sin(next.angle - prev.angle), Math.cos(next.angle - prev.angle));
    a.curve = Math.abs(dAngle) / (2 * spacing);
  }
  return { samples, length };
}

const built = buildSamples();

export const TRACK_LENGTH = built.length;
export const TRACK_SAMPLES = built.samples;
export const HALF_WIDTH = TRACK.width / 2;

/** Centreline point, heading and curvature at a distance along the lap (wraps). */
export function pointAt(distance) {
  const wrapped = ((distance % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const index = Math.floor((wrapped / TRACK_LENGTH) * TRACK.samples) % TRACK.samples;
  return TRACK_SAMPLES[index];
}

/** The sharpest bend within `ahead` units past `distance`, as curvature. */
export function maxCurveAhead(distance, ahead) {
  const start = Math.floor((((distance % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH) / TRACK_LENGTH * TRACK.samples);
  const steps = Math.max(1, Math.floor((ahead / TRACK_LENGTH) * TRACK.samples));
  let worst = 0;
  for (let i = 0; i <= steps; i += 1) {
    const curve = TRACK_SAMPLES[(start + i) % TRACK.samples].curve;
    if (curve > worst) worst = curve;
  }
  return worst;
}

/**
 * The nearest centreline sample to (x, y): its distance along the lap, the
 * signed sideways offset from the centreline (positive is to the left of the
 * driving direction) and the straight-line distance to the centreline.
 * `hint` is the sample index from the last call for the same car: a car moves
 * only a couple of samples a step, so a window around it is enough, and the
 * full scan runs only when the window's best sits on its edge.
 */
export function nearestOnTrack(x, y, hint = -1) {
  if (hint >= 0) {
    const window = 64;
    let best = hint;
    let bestDist = Infinity;
    for (let k = -window; k <= window; k += 1) {
      const i = (hint + k + TRACK.samples) % TRACK.samples;
      const s = TRACK_SAMPLES[i];
      const dx = x - s.x;
      const dy = y - s.y;
      const d = dx * dx + dy * dy;
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    const offset = (best - hint + TRACK.samples * 2) % TRACK.samples;
    const wrapped = offset > TRACK.samples / 2 ? offset - TRACK.samples : offset;
    if (Math.abs(wrapped) < window - 8) return finishNearest(x, y, best, bestDist);
  }
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < TRACK.samples; i += 1) {
    const s = TRACK_SAMPLES[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return finishNearest(x, y, best, bestDist);
}

function finishNearest(x, y, best, bestDist) {
  const s = TRACK_SAMPLES[best];
  const dx = x - s.x;
  const dy = y - s.y;
  const lateral = -dx * Math.sin(s.angle) + dy * Math.cos(s.angle);
  return { distance: s.distance, lateral, off: Math.sqrt(bestDist), index: best };
}

/** The sharpest bend within `ahead` units past `distance`, as curvature. */