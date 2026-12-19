import type { Vec2, VectorSettings } from '../types/moho';

/** Fast deterministic hash returning [-1, 1] */
export function hashNoise(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return (x - Math.floor(x)) * 2 - 1;
}

/** Smooth 1D value noise */
export function valueNoise1D(t: number, seed: number): number {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  const a = hashNoise(i + seed * 17.3);
  const b = hashNoise(i + 1 + seed * 17.3);
  return a + (b - a) * u;
}

/**
 * Generates displaced polyline points along a closed or open path using Moho's
 * Vector Settings (noisyOutlines, noisyShapes, animatedNoise, offsetPixels, scalePixels).
 */
export function subdivideAndDisplace(
  points: Vec2[],
  closed: boolean,
  settings: VectorSettings,
  seed: number,
  frame: number,
  extraPass = 0,
  forceJitter = false
): Vec2[] {
  if (points.length < 2) return points;
  const useNoise =
    forceJitter || settings.noisyOutlines || settings.noisyShapes || extraPass > 0;
  if (!useNoise) return points;

  const animSeed = settings.animatedNoise
    ? seed + Math.floor(frame / 2) * 3.17
    : seed;
  const passSeed = animSeed + extraPass * 41.3;
  const stepDist = Math.max(6, Math.min(80, settings.scalePixels || 28));
  const amp = Math.max(0.5, Math.min(28, settings.offsetPixels || 0)) * (extraPass > 0 ? 0.9 : 0.75);

  const out: Vec2[] = [];
  const count = closed ? points.length : points.length - 1;
  let arcLen = 0;

  for (let i = 0; i < count; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % points.length];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dist = Math.hypot(dx, dy);
    const nx = dist > 0.001 ? -dy / dist : 0;
    const ny = dist > 0.001 ? dx / dist : 0;
    const segs = Math.max(1, Math.min(28, Math.ceil(dist / (stepDist * 0.55))));

    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const x = p0.x + dx * t;
      const y = p0.y + dy * t;
      const n = valueNoise1D((arcLen + dist * t) / stepDist, passSeed);
      out.push({
        x: x + nx * n * amp,
        y: y + ny * n * amp,
      });
    }
    arcLen += dist;
  }

  if (!closed) {
    const last = points[points.length - 1];
    out.push({
      x: last.x + valueNoise1D(arcLen / stepDist, passSeed) * amp * 0.5,
      y: last.y + valueNoise1D(arcLen / stepDist + 9.2, passSeed) * amp * 0.5,
    });
  }

  return out;
}

/**
 * Computes a smooth Catmull-Rom curve sampled into dense polyline points.
 */
export function sampleSmoothPath(points: Vec2[], closed: boolean, stepsPerSeg = 8): Vec2[] {
  if (points.length < 3) return points;
  const n = points.length;
  const get = (idx: number): Vec2 => {
    if (closed) return points[((idx % n) + n) % n];
    return points[Math.max(0, Math.min(n - 1, idx))];
  };

  const out: Vec2[] = [];
  const segCount = closed ? n : n - 1;
  for (let i = 0; i < segCount; i++) {
    const p0 = get(i - 1);
    const p1 = get(i);
    const p2 = get(i + 1);
    const p3 = get(i + 2);
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x, y });
    }
  }
  if (!closed) {
    out.push(points[n - 1]);
  }
  return out;
}
