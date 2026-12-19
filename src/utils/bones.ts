import type { Bone, BonePoseKeyframe, LayerTransformKeyframe, Vec2 } from '../types/moho';

export interface WorldBone {
  bone: Bone;
  start: Vec2;
  end: Vec2;
  worldAngle: number;
  restStart: Vec2;
  restEnd: Vec2;
  restWorldAngle: number;
}

export function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

export function lerpAngle(a: number, b: number, t: number): number {
  const diff = normalizeAngle(b - a);
  return a + diff * t;
}

/** Interpolate bone pose offsets at a given frame from keyframes */
export function evaluateBonePose(
  frame: number,
  bones: Bone[],
  keyframes: BonePoseKeyframe[]
): { angles: Record<string, number>; rootOffsets: Record<string, Vec2> } {
  const angles: Record<string, number> = {};
  const rootOffsets: Record<string, Vec2> = {};
  for (const b of bones) {
    angles[b.id] = 0;
    if (!b.parentId) rootOffsets[b.id] = { x: 0, y: 0 };
  }
  if (!keyframes.length) return { angles, rootOffsets };

  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  if (frame <= sorted[0].frame) {
    for (const b of bones) {
      angles[b.id] = sorted[0].angles[b.id] ?? 0;
      if (sorted[0].rootOffsets?.[b.id]) {
        rootOffsets[b.id] = { ...sorted[0].rootOffsets[b.id] };
      }
    }
    return { angles, rootOffsets };
  }
  if (frame >= sorted[sorted.length - 1].frame) {
    const last = sorted[sorted.length - 1];
    for (const b of bones) {
      angles[b.id] = last.angles[b.id] ?? 0;
      if (last.rootOffsets?.[b.id]) {
        rootOffsets[b.id] = { ...last.rootOffsets[b.id] };
      }
    }
    return { angles, rootOffsets };
  }

  let prev = sorted[0];
  let next = sorted[sorted.length - 1];
  for (let i = 0; i < sorted.length - 1; i++) {
    if (frame >= sorted[i].frame && frame <= sorted[i + 1].frame) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }
  const span = Math.max(1, next.frame - prev.frame);
  const rawT = (frame - prev.frame) / span;
  // Smooth ease-in-out interpolation (Moho default smooth keyframe)
  const t = rawT * rawT * (3 - 2 * rawT);

  for (const b of bones) {
    const a0 = prev.angles[b.id] ?? 0;
    const a1 = next.angles[b.id] ?? 0;
    angles[b.id] = lerpAngle(a0, a1, t);
    const o0 = prev.rootOffsets?.[b.id] ?? { x: 0, y: 0 };
    const o1 = next.rootOffsets?.[b.id] ?? { x: 0, y: 0 };
    rootOffsets[b.id] = {
      x: o0.x + (o1.x - o0.x) * t,
      y: o0.y + (o1.y - o0.y) * t,
    };
  }

  return { angles, rootOffsets };
}

/** Interpolate layer transform at a given frame */
export function evaluateLayerTransform(
  frame: number,
  fallback: { tx: number; ty: number; scale: number; rotation: number },
  keyframes?: LayerTransformKeyframe[]
): { tx: number; ty: number; scale: number; rotation: number } {
  if (!keyframes || keyframes.length === 0) return fallback;
  const sorted = [...keyframes].sort((a, b) => a.frame - b.frame);
  if (frame <= sorted[0].frame) return sorted[0];
  if (frame >= sorted[sorted.length - 1].frame) return sorted[sorted.length - 1];
  for (let i = 0; i < sorted.length - 1; i++) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (frame >= k0.frame && frame <= k1.frame) {
      const rawT = (frame - k0.frame) / Math.max(1, k1.frame - k0.frame);
      const t = rawT * rawT * (3 - 2 * rawT);
      return {
        tx: k0.tx + (k1.tx - k0.tx) * t,
        ty: k0.ty + (k1.ty - k0.ty) * t,
        scale: k0.scale + (k1.scale - k0.scale) * t,
        rotation: lerpAngle(k0.rotation, k1.rotation, t),
      };
    }
  }
  return fallback;
}

/** Compute rest and posed world coordinates for every bone using FK */
export function solveWorldBones(
  bones: Bone[],
  angleOffsets: Record<string, number>,
  rootOffsets: Record<string, Vec2>
): WorldBone[] {
  const byId = new Map<string, Bone>();
  bones.forEach((b) => byId.set(b.id, b));

  const solved = new Map<string, WorldBone>();

  const compute = (bone: Bone): WorldBone => {
    const cached = solved.get(bone.id);
    if (cached) return cached;

    let start: Vec2;
    let worldAngle: number;
    let restStart: Vec2;
    let restWorldAngle: number;

    if (bone.parentId && byId.has(bone.parentId)) {
      const parent = compute(byId.get(bone.parentId)!);
      restStart = { x: parent.restEnd.x, y: parent.restEnd.y };
      restWorldAngle = parent.restWorldAngle + bone.restAngle;
      start = { x: parent.end.x, y: parent.end.y };
      worldAngle = parent.worldAngle + bone.restAngle + (angleOffsets[bone.id] ?? 0);
    } else {
      const ro = rootOffsets[bone.id] ?? { x: 0, y: 0 };
      restStart = { x: bone.restX, y: bone.restY };
      restWorldAngle = bone.restAngle;
      start = { x: bone.restX + ro.x, y: bone.restY + ro.y };
      worldAngle = bone.restAngle + (angleOffsets[bone.id] ?? 0);
    }

    const restEnd = {
      x: restStart.x + Math.cos(restWorldAngle) * bone.length,
      y: restStart.y + Math.sin(restWorldAngle) * bone.length,
    };
    const end = {
      x: start.x + Math.cos(worldAngle) * bone.length,
      y: start.y + Math.sin(worldAngle) * bone.length,
    };

    const wb: WorldBone = { bone, start, end, worldAngle, restStart, restEnd, restWorldAngle };
    solved.set(bone.id, wb);
    return wb;
  };

  return bones.map((b) => compute(b));
}

/** Distance from point p to line segment ab */
export function pointToSegmentDist(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * Transform a rest-space point by either its explicit bone binding or smooth
 * inverse-distance weighted bone skinning (like Moho Flexi-Binding).
 */
export function transformPointByBones(
  pt: Vec2,
  worldBones: WorldBone[],
  explicitBoneId?: string
): Vec2 {
  if (!worldBones.length) return pt;

  const mapBySingle = (wb: WorldBone): Vec2 => {
    const dx = pt.x - wb.restStart.x;
    const dy = pt.y - wb.restStart.y;
    const da = wb.worldAngle - wb.restWorldAngle;
    const c = Math.cos(da);
    const s = Math.sin(da);
    return {
      x: wb.start.x + dx * c - dy * s,
      y: wb.start.y + dx * s + dy * c,
    };
  };

  if (explicitBoneId) {
    const found = worldBones.find((w) => w.bone.id === explicitBoneId);
    if (found) return mapBySingle(found);
  }

  let totalWeight = 0;
  let sx = 0;
  let sy = 0;

  for (const wb of worldBones) {
    const str = Math.max(12, wb.bone.strength);
    const d = pointToSegmentDist(pt, wb.restStart, wb.restEnd);
    const ratio = d / str;
    // Smooth falloff mimicking Moho flexible bone envelopes
    const weight = 1 / Math.pow(Math.max(0.18, ratio), 2.35);
    const mapped = mapBySingle(wb);
    sx += mapped.x * weight;
    sy += mapped.y * weight;
    totalWeight += weight;
  }

  if (totalWeight <= 0.0001) return pt;
  return { x: sx / totalWeight, y: sy / totalWeight };
}

/**
 * Interactive CCD Inverse Kinematics solver for Moho's Manipulate Bones tool.
 * Adjusts local angle offsets along the ancestor chain of `targetBoneId`.
 */
export function solveChainIK(
  bones: Bone[],
  currentAngles: Record<string, number>,
  rootOffsets: Record<string, Vec2>,
  targetBoneId: string,
  targetPos: Vec2,
  maxChainLength = 3
): Record<string, number> {
  const byId = new Map<string, Bone>();
  bones.forEach((b) => byId.set(b.id, b));

  const chain: Bone[] = [];
  let cur = byId.get(targetBoneId);
  while (cur && chain.length < maxChainLength) {
    chain.push(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }

  if (!chain.length) return currentAngles;
  const nextAngles: Record<string, number> = { ...currentAngles };

  // CCD iterations for silky-smooth real-time IK dragging
  for (let iter = 0; iter < 6; iter++) {
    for (const jointBone of chain) {
      const world = solveWorldBones(bones, nextAngles, rootOffsets);
      const eff = world.find((w) => w.bone.id === targetBoneId);
      const joint = world.find((w) => w.bone.id === jointBone.id);
      if (!eff || !joint) continue;

      const toEffX = eff.end.x - joint.start.x;
      const toEffY = eff.end.y - joint.start.y;
      const toTargetX = targetPos.x - joint.start.x;
      const toTargetY = targetPos.y - joint.start.y;

      const aEff = Math.atan2(toEffY, toEffX);
      const aTarget = Math.atan2(toTargetY, toTargetX);
      let delta = normalizeAngle(aTarget - aEff);

      // Gentle damping on parent bones so the bend looks organic
      const factor = jointBone.id === targetBoneId ? 0.72 : 0.45;
      delta *= factor;

      const curVal = nextAngles[jointBone.id] ?? 0;
      const clamped = Math.max(-1.45, Math.min(1.45, curVal + delta));
      nextAngles[jointBone.id] = clamped;
    }
  }

  return nextAngles;
}
