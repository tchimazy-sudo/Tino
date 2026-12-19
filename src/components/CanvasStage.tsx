import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type {
  Bone,
  Layer,
  ProjectData,
  ShapeKind,
  StyleState,
  ToolId,
  UITheme,
  Vec2,
  VectorPoint,
  VectorShape,
} from '../types/moho';
import {
  evaluateBonePose,
  evaluateLayerTransform,
  normalizeAngle,
  pointToSegmentDist,
  solveChainIK,
  solveWorldBones,
  transformPointByBones,
  type WorldBone,
} from '../utils/bones';
import { hashNoise, sampleSmoothPath, subdivideAndDisplace } from '../utils/noise';

export interface CanvasStageHandle {
  resetView: () => void;
  exportPNG: () => string | null;
  getCanvas: () => HTMLCanvasElement | null;
}

interface CanvasStageProps {
  project: ProjectData;
  theme: UITheme;
  activeTool: ToolId;
  selectedLayerId: string | null;
  selectedBoneId: string | null;
  selectedShapeId: string | null;
  currentFrame: number;
  showBones: boolean;
  showGrid: boolean;
  gridSize: number;
  onionSkin: boolean;
  styleState: StyleState;
  onSelectBone: (boneId: string | null) => void;
  onSelectShape: (shapeId: string | null, layerId?: string) => void;
  onUpdateBonePose: (
    angles: Record<string, number>,
    rootOffsets: Record<string, Vec2>,
    commit: boolean
  ) => void;
  onUpdateBoneStrength: (boneId: string, strength: number) => void;
  onAddBone: (bone: Bone) => void;
  onUpdatePoint: (layerId: string, shapeId: string, pointId: string, pos: Vec2, commit: boolean) => void;
  onAddShape: (layerId: string, shape: VectorShape) => void;
  onUpdateShape: (layerId: string, shapeId: string, updater: (s: VectorShape) => VectorShape) => void;
  onDeleteShape: (layerId: string, shapeId: string) => void;
  onPickStyle: (fill: string, stroke: string, strokeWidth: number) => void;
  onUpdateLayerTransform: (
    layerId: string,
    patch: Partial<Pick<Layer, 'tx' | 'ty' | 'scale' | 'rotation'>>
  ) => void;
  onStatusHint: (msg: string) => void;
}

function getEffectiveVisibility(layer: Layer, layersById: Map<string, Layer>): boolean {
  let cur: Layer | undefined = layer;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parentId ? layersById.get(cur.parentId) : undefined;
  }
  return true;
}

function buildShapePoints(kind: ShapeKind, a: Vec2, b: Vec2, prefix: string): VectorPoint[] {
  const cx = (a.x + b.x) / 2;
  const cy = (a.y + b.y) / 2;
  const rx = Math.max(8, Math.abs(b.x - a.x) / 2);
  const ry = Math.max(8, Math.abs(b.y - a.y) / 2);

  if (kind === 'rect') {
    return [
      { id: `${prefix}_0`, x: cx - rx, y: cy - ry, smooth: 0 },
      { id: `${prefix}_1`, x: cx + rx, y: cy - ry, smooth: 0 },
      { id: `${prefix}_2`, x: cx + rx, y: cy + ry, smooth: 0 },
      { id: `${prefix}_3`, x: cx - rx, y: cy + ry, smooth: 0 },
    ];
  }
  if (kind === 'triangle') {
    return [
      { id: `${prefix}_0`, x: cx, y: cy - ry, smooth: 0 },
      { id: `${prefix}_1`, x: cx + rx, y: cy + ry, smooth: 0 },
      { id: `${prefix}_2`, x: cx - rx, y: cy + ry, smooth: 0 },
    ];
  }
  if (kind === 'polygon') {
    return Array.from({ length: 6 }, (_, i) => {
      const ang = (i / 6) * Math.PI * 2 - Math.PI / 2;
      return {
        id: `${prefix}_${i}`,
        x: cx + Math.cos(ang) * rx,
        y: cy + Math.sin(ang) * ry,
        smooth: 0,
      };
    });
  }
  // oval
  return Array.from({ length: 8 }, (_, i) => {
    const ang = (i / 8) * Math.PI * 2;
    return {
      id: `${prefix}_${i}`,
      x: cx + Math.cos(ang) * rx,
      y: cy + Math.sin(ang) * ry,
      smooth: 0.5,
    };
  });
}

function pointInPolygon(p: Vec2, poly: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi + 1e-6) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function simplifyStroke(points: Vec2[], minDist = 12): Vec2[] {
  if (points.length <= 2) return points;
  const out: Vec2[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = out[out.length - 1];
    if (Math.hypot(points[i].x - prev.x, points[i].y - prev.y) >= minDist) {
      out.push(points[i]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

export const CanvasStage = React.forwardRef<CanvasStageHandle, CanvasStageProps>(
  (
    {
      project,
      theme,
      activeTool,
      selectedLayerId,
      selectedBoneId,
      selectedShapeId,
      currentFrame,
      showBones,
      showGrid,
      gridSize,
      onionSkin,
      styleState,
      onSelectBone,
      onSelectShape,
      onUpdateBonePose,
      onUpdateBoneStrength,
      onAddBone,
      onUpdatePoint,
      onAddShape,
      onUpdateShape,
      onDeleteShape,
      onPickStyle,
      onUpdateLayerTransform,
      onStatusHint,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [view, setView] = useState({ zoom: 1, panX: 0, panY: 0 });
    const [containerSize, setContainerSize] = useState({ width: 960, height: 540 });

    // Transient drag state kept in refs for crisp 60fps feedback
    const dragRef = useRef<{
      mode:
        | 'none'
        | 'pan'
        | 'ik'
        | 'fk-bone'
        | 'add-bone'
        | 'strength'
        | 'point'
        | 'draw-shape'
        | 'freehand'
        | 'layer';
      startScreen: Vec2;
      startWorld: Vec2;
      curWorld: Vec2;
      initialPan: Vec2;
      boneId?: string;
      initialAngleOffset?: number;
      initialBoneAngle?: number;
      initialStrength?: number;
      layerId?: string;
      shapeId?: string;
      pointId?: string;
      initialLayerTx?: number;
      initialLayerTy?: number;
      initialLayerScale?: number;
      initialLayerRot?: number;
      freehandPts?: Vec2[];
      liveAngles?: Record<string, number>;
      liveRootOffsets?: Record<string, Vec2>;
    }>({
      mode: 'none',
      startScreen: { x: 0, y: 0 },
      startWorld: { x: 0, y: 0 },
      curWorld: { x: 0, y: 0 },
      initialPan: { x: 0, y: 0 },
    });

    const [previewTick, setPreviewTick] = useState(0);
    const pinchRef = useRef<{ dist: number; zoom: number } | null>(null);
    const activePointersRef = useRef<Map<number, Vec2>>(new Map());

    // Measure container responsively
    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const update = () => {
        setContainerSize({
          width: Math.max(200, el.clientWidth),
          height: Math.max(180, el.clientHeight),
        });
      };
      update();
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    // Compute scale fitting the 1280x720 Moho stage inside the viewport
    const getBaseScale = useCallback(() => {
      const padX = containerSize.width < 640 ? 12 : 28;
      const padY = containerSize.height < 360 ? 10 : 22;
      return Math.min(
        (containerSize.width - padX * 2) / project.width,
        (containerSize.height - padY * 2) / project.height
      );
    }, [containerSize, project.width, project.height]);

    const screenToWorld = useCallback(
      (sx: number, sy: number): Vec2 => {
        const baseScale = getBaseScale();
        const totalScale = baseScale * view.zoom;
        const cx = containerSize.width / 2 + view.panX;
        const cy = containerSize.height / 2 + view.panY;
        return {
          x: (sx - cx) / totalScale + project.width / 2,
          y: (sy - cy) / totalScale + project.height / 2,
        };
      },
      [containerSize, getBaseScale, view, project.width, project.height]
    );

    const resetView = useCallback(() => {
      setView({ zoom: 1, panX: 0, panY: 0 });
    }, []);

    const drawShapePath = (
      ctx: CanvasRenderingContext2D,
      points: Vec2[],
      closed: boolean
    ) => {
      if (points.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      if (closed) ctx.closePath();
    };

    const renderVectorLayers = useCallback(
      (
        ctx: CanvasRenderingContext2D,
        worldBones: WorldBone[],
        frame: number,
        alphaScale: number,
        tintColor: string | null,
        showControlPoints: boolean
      ) => {
        const layersById = new Map<string, Layer>();
        project.layers.forEach((l) => layersById.set(l.id, l));

        // Render bottom-to-top (reverse of tree display order so top layer renders on top)
        const drawOrder = [...project.layers].reverse();

        for (const layer of drawOrder) {
          if (layer.type !== 'vector') continue;
          if (!getEffectiveVisibility(layer, layersById)) continue;

          const lt = evaluateLayerTransform(
            frame,
            { tx: layer.tx, ty: layer.ty, scale: layer.scale, rotation: layer.rotation },
            project.layerKeyframes[layer.id]
          );

          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity * alphaScale));

          // Apply layer transform around stage center
          if (lt.tx !== 0 || lt.ty !== 0 || lt.scale !== 1 || lt.rotation !== 0) {
            ctx.translate(project.width / 2 + lt.tx, project.height / 2 + lt.ty);
            ctx.rotate(lt.rotation);
            ctx.scale(lt.scale, lt.scale);
            ctx.translate(-project.width / 2, -project.height / 2);
          }

          const vs = layer.vectorSettings;

          for (let si = 0; si < layer.shapes.length; si++) {
            const shape = layer.shapes[si];
            if (!shape.points.length) continue;

            // Deform points by skeletal bones
            const boneList = project.layers.some((l) => l.id === layer.parentId && l.type === 'bone') ||
              (layer.parentId && getEffectiveParentType(layer, layersById) === 'bone')
              ? worldBones
              : [];

            const deformed = shape.points.map((pt) =>
              boneList.length
                ? transformPointByBones(pt, boneList, pt.boneId ?? shape.boneId)
                : { x: pt.x, y: pt.y }
            );

            const basePoly =
              shape.curved && deformed.length >= 3
                ? sampleSmoothPath(deformed, shape.closed, 7)
                : deformed;

            const shapeSeed = si * 13.7 + shape.id.charCodeAt(shape.id.length - 1);
            const noisyPoly = vs.noisyShapes || vs.noisyOutlines
              ? subdivideAndDisplace(basePoly, shape.closed, vs, shapeSeed, frame, 0, false)
              : basePoly;

            const fillPoly = vs.noisyShapes ? noisyPoly : basePoly;
            const strokePoly = vs.noisyOutlines ? noisyPoly : basePoly;

            // Fill
            if (shape.fillEnabled && shape.closed && fillPoly.length >= 3) {
              drawShapePath(ctx, fillPoly, true);
              if (tintColor) {
                ctx.fillStyle = tintColor;
              } else if (shape.fillGradientEnd) {
                let minY = Infinity;
                let maxY = -Infinity;
                for (const p of fillPoly) {
                  if (p.y < minY) minY = p.y;
                  if (p.y > maxY) maxY = p.y;
                }
                const grad = ctx.createLinearGradient(0, minY, 0, maxY || minY + 1);
                grad.addColorStop(0, shape.fill);
                grad.addColorStop(1, shape.fillGradientEnd);
                ctx.fillStyle = grad;
              } else {
                ctx.fillStyle = shape.fill;
              }
              ctx.fill();

              // Optional scale spots clipped inside the shape (Dragon textures!)
              if (shape.spots && shape.spots.length && !tintColor) {
                ctx.save();
                drawShapePath(ctx, fillPoly, true);
                ctx.clip();
                for (const spot of shape.spots) {
                  const sp = boneList.length
                    ? transformPointByBones({ x: spot.x, y: spot.y }, boneList, shape.boneId)
                    : { x: spot.x, y: spot.y };
                  ctx.save();
                  ctx.translate(sp.x, sp.y);
                  ctx.rotate(spot.rot ?? 0);
                  ctx.fillStyle = spot.color;
                  ctx.globalAlpha *= 0.65;
                  ctx.beginPath();
                  ctx.ellipse(0, 0, spot.rx, spot.ry, 0, 0, Math.PI * 2);
                  ctx.fill();
                  ctx.restore();
                }
                ctx.restore();
              }
            }

            // Stroke
            if (shape.strokeEnabled && strokePoly.length >= 2) {
              const strokeW = vs.scaleCompensation
                ? shape.strokeWidth
                : shape.strokeWidth / Math.max(0.25, lt.scale);
              ctx.strokeStyle = tintColor ?? shape.stroke;
              ctx.lineWidth = Math.max(0.5, strokeW);
              ctx.lineJoin = 'round';
              ctx.lineCap = 'round';
              drawShapePath(ctx, strokePoly, shape.closed);
              ctx.stroke();

              // Extra sketchy lines (Moho Vector Settings: Extra lines)
              if (vs.extraLines > 0 && !tintColor) {
                ctx.save();
                ctx.globalAlpha *= 0.45;
                ctx.lineWidth = Math.max(0.7, strokeW * 0.55);
                const extras = Math.min(5, Math.max(0, vs.extraLines));
                for (let e = 1; e <= extras; e++) {
                  const extraPoly = subdivideAndDisplace(
                    basePoly,
                    shape.closed,
                    vs,
                    shapeSeed,
                    frame,
                    e,
                    true
                  );
                  drawShapePath(ctx, extraPoly, shape.closed);
                  ctx.stroke();
                }
                ctx.restore();
              }
            }

            // Selection highlight for shape
            if (
              !tintColor &&
              selectedShapeId === shape.id &&
              (activeTool === 'select-shape' || activeTool === 'paint-bucket' || activeTool === 'delete-edge')
            ) {
              ctx.save();
              drawShapePath(ctx, strokePoly, shape.closed);
              ctx.strokeStyle = '#5ce1e6';
              ctx.lineWidth = 2.5;
              ctx.setLineDash([8, 6]);
              ctx.stroke();
              ctx.restore();
            }

            // Vector control points (like Screenshot 1!)
            if (showControlPoints && layer.id === selectedLayerId && !tintColor) {
              for (const dp of deformed) {
                ctx.save();
                ctx.fillStyle = theme === 'classic' ? '#b8f0f4' : '#ffffff';
                ctx.strokeStyle = selectedShapeId === shape.id ? '#e84393' : '#1aa6a6';
                ctx.lineWidth = 1.6;
                ctx.fillRect(dp.x - 4, dp.y - 4, 8, 8);
                ctx.strokeRect(dp.x - 4, dp.y - 4, 8, 8);
                ctx.restore();
              }
            }
          }

          ctx.restore();
        }
      },
      [project, selectedLayerId, selectedShapeId, activeTool, theme]
    );

    const drawBonesOverlay = useCallback(
      (ctx: CanvasRenderingContext2D, worldBones: WorldBone[]) => {
        if (!showBones) return;
        for (const wb of worldBones) {
          const isSelected = wb.bone.id === selectedBoneId;
          const dx = wb.end.x - wb.start.x;
          const dy = wb.end.y - wb.start.y;
          const len = Math.hypot(dx, dy);
          if (len < 2) continue;

          // Bone strength envelope when Bone Strength tool active
          if (activeTool === 'bone-strength') {
            ctx.save();
            ctx.translate(wb.start.x, wb.start.y);
            ctx.rotate(wb.worldAngle);
            ctx.fillStyle = isSelected ? 'rgba(92, 225, 230, 0.22)' : 'rgba(92, 225, 230, 0.1)';
            ctx.strokeStyle = isSelected ? 'rgba(92, 225, 230, 0.85)' : 'rgba(92, 225, 230, 0.4)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.ellipse(len / 2, 0, len / 2 + wb.bone.strength * 0.25, wb.bone.strength * 0.42, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }

          // Tapered Moho bone shape
          const baseRadius = Math.max(8, Math.min(18, len * 0.08));
          const tipRadius = 3;
          ctx.save();
          ctx.translate(wb.start.x, wb.start.y);
          ctx.rotate(wb.worldAngle);

          ctx.beginPath();
          ctx.moveTo(0, -baseRadius);
          ctx.lineTo(len, -tipRadius);
          ctx.arc(len, 0, tipRadius, -Math.PI / 2, Math.PI / 2);
          ctx.lineTo(0, baseRadius);
          ctx.arc(0, 0, baseRadius, Math.PI / 2, -Math.PI / 2);
          ctx.closePath();

          if (theme === 'classic') {
            ctx.fillStyle = isSelected ? 'rgba(47, 125, 134, 0.35)' : 'rgba(255, 255, 255, 0.22)';
            ctx.strokeStyle = isSelected ? '#e03131' : '#2b3a42';
          } else {
            ctx.fillStyle = isSelected ? 'rgba(92, 225, 230, 0.42)' : 'rgba(78, 196, 200, 0.22)';
            ctx.strokeStyle = isSelected ? '#8ff6f9' : 'rgba(92, 225, 230, 0.85)';
          }
          ctx.lineWidth = isSelected ? 2.6 : 1.7;
          ctx.fill();
          ctx.stroke();

          // Base joint ring
          ctx.beginPath();
          ctx.arc(0, 0, baseRadius * 0.45, 0, Math.PI * 2);
          ctx.fillStyle = isSelected ? '#ffffff' : 'rgba(255,255,255,0.65)';
          ctx.fill();

          ctx.restore();
        }
      },
      [showBones, selectedBoneId, activeTool, theme]
    );

    const renderSceneToContext = useCallback(
      (
        ctx: CanvasRenderingContext2D,
        frame: number,
        includeOnion: boolean,
        includeBones: boolean,
        includePoints: boolean,
        overrideAngles: Record<string, number> | null,
        overrideRoots: Record<string, Vec2> | null
      ) => {
        // Sky / Stage Background
        const bgGrad = ctx.createLinearGradient(0, 0, 0, project.height);
        bgGrad.addColorStop(0, project.backgroundTop);
        bgGrad.addColorStop(1, project.backgroundBottom);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, project.width, project.height);

        // Optional stars for Dragon sky
        if (project.showStars) {
          ctx.save();
          for (let i = 0; i < 42; i++) {
            const sx = (hashNoise(i * 3.1) * 0.5 + 0.5) * project.width;
            const sy = (hashNoise(i * 7.7 + 4.2) * 0.5 + 0.5) * project.height * 0.88;
            const sr = 1 + (hashNoise(i * 11.3) * 0.5 + 0.5) * 2.4;
            const twinkle = 0.35 + 0.45 * Math.abs(Math.sin(frame * 0.08 + i * 1.4));
            ctx.fillStyle = `rgba(255, 224, 245, ${twinkle.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, sr, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Optional Onion Skinning ghosts (previous & next frames)
        if (includeOnion) {
          const prevFrame = Math.max(0, frame - 6);
          const nextFrame = Math.min(project.totalFrames, frame + 6);
          if (prevFrame !== frame) {
            const pPose = evaluateBonePose(prevFrame, project.bones, project.boneKeyframes);
            const pWorld = solveWorldBones(project.bones, pPose.angles, pPose.rootOffsets);
            renderVectorLayers(ctx, pWorld, prevFrame, 0.22, 'rgba(235, 80, 120, 0.8)', false);
          }
          if (nextFrame !== frame) {
            const nPose = evaluateBonePose(nextFrame, project.bones, project.boneKeyframes);
            const nWorld = solveWorldBones(project.bones, nPose.angles, nPose.rootOffsets);
            renderVectorLayers(ctx, nWorld, nextFrame, 0.2, 'rgba(60, 195, 225, 0.8)', false);
          }
        }

        // Current frame pose
        const pose = evaluateBonePose(frame, project.bones, project.boneKeyframes);
        const angles = overrideAngles ?? pose.angles;
        const roots = overrideRoots ?? pose.rootOffsets;
        const worldBones = solveWorldBones(project.bones, angles, roots);

        renderVectorLayers(ctx, worldBones, frame, 1, null, includePoints);

        // Optional grid overlay
        if (showGrid && includeBones) {
          ctx.save();
          ctx.strokeStyle =
            theme === 'classic' ? 'rgba(20, 30, 35, 0.16)' : 'rgba(255, 255, 255, 0.1)';
          ctx.lineWidth = 1;
          const step = Math.max(16, gridSize);
          for (let x = 0; x <= project.width; x += step) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, project.height);
            ctx.stroke();
          }
          for (let y = 0; y <= project.height; y += step) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(project.width, y);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Live drag preview for shape / freehand / add-bone
        const drag = dragRef.current;
        if (includeBones && drag.mode === 'draw-shape') {
          const previewPts = buildShapePoints(
            styleState.drawShapeKind,
            drag.startWorld,
            drag.curWorld,
            'prev'
          );
          const poly =
            styleState.drawShapeKind === 'oval'
              ? sampleSmoothPath(previewPts, true, 6)
              : previewPts;
          ctx.save();
          drawShapePath(ctx, poly, true);
          if (styleState.fillEnabled) {
            ctx.fillStyle = styleState.fill;
            ctx.globalAlpha = 0.7;
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          ctx.strokeStyle = styleState.strokeEnabled ? styleState.stroke : '#5ce1e6';
          ctx.lineWidth = Math.max(2, styleState.strokeWidth);
          ctx.stroke();
          ctx.restore();
        }

        if (includeBones && drag.mode === 'freehand' && drag.freehandPts && drag.freehandPts.length > 1) {
          ctx.save();
          drawShapePath(ctx, drag.freehandPts, false);
          ctx.strokeStyle = styleState.stroke;
          ctx.lineWidth = Math.max(2, styleState.strokeWidth);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
          ctx.restore();
        }

        if (includeBones && drag.mode === 'add-bone') {
          ctx.save();
          ctx.strokeStyle = '#5ce1e6';
          ctx.lineWidth = 3;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(drag.startWorld.x, drag.startWorld.y);
          ctx.lineTo(drag.curWorld.x, drag.curWorld.y);
          ctx.stroke();
          ctx.restore();
        }

        if (includeBones) {
          drawBonesOverlay(ctx, worldBones);
        }
      },
      [
        project,
        renderVectorLayers,
        drawBonesOverlay,
        showGrid,
        gridSize,
        theme,
        styleState,
      ]
    );

    useImperativeHandle(
      ref,
      () => ({
        resetView,
        getCanvas: () => canvasRef.current,
        exportPNG: () => {
          const off = document.createElement('canvas');
          off.width = project.width;
          off.height = project.height;
          const ctx = off.getContext('2d');
          if (!ctx) return null;
          renderSceneToContext(ctx, currentFrame, false, false, false, null, null);
          return off.toDataURL('image/png');
        },
      }),
      [project.width, project.height, currentFrame, resetView, renderSceneToContext]
    );

    // Paint main viewport canvas
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(containerSize.width * dpr);
      canvas.height = Math.round(containerSize.height * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = theme === 'classic' ? '#b8b8b8' : '#181a1e';
      ctx.fillRect(0, 0, containerSize.width, containerSize.height);

      const baseScale = getBaseScale();
      const totalScale = baseScale * view.zoom;
      const cx = containerSize.width / 2 + view.panX;
      const cy = containerSize.height / 2 + view.panY;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(totalScale, totalScale);
      ctx.translate(-project.width / 2, -project.height / 2);

      // Subtle frame shadow
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, project.width, project.height);
      ctx.restore();

      // Clip inside Moho camera frame
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, project.width, project.height);
      ctx.clip();

      const showPts =
        activeTool === 'select-points' ||
        activeTool === 'transform-points' ||
        activeTool === 'add-point' ||
        activeTool === 'delete-edge';

      renderSceneToContext(
        ctx,
        currentFrame,
        onionSkin,
        true,
        showPts,
        dragRef.current.liveAngles ?? null,
        dragRef.current.liveRootOffsets ?? null
      );

      ctx.restore();

      // Camera frame hairline border
      ctx.strokeStyle = theme === 'classic' ? '#5c5c5c' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.5 / Math.max(0.25, totalScale);
      ctx.strokeRect(0, 0, project.width, project.height);

      ctx.restore();
    }, [
      containerSize,
      view,
      getBaseScale,
      project,
      currentFrame,
      onionSkin,
      activeTool,
      theme,
      renderSceneToContext,
      previewTick,
    ]);

    const getLocalCoords = (e: React.PointerEvent<HTMLCanvasElement>): Vec2 => {
      const rect = e.currentTarget.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    const findHitBone = (worldPos: Vec2, worldBones: WorldBone[]): WorldBone | null => {
      let best: WorldBone | null = null;
      let bestDist = 34;
      for (const wb of worldBones) {
        const d = pointToSegmentDist(worldPos, wb.start, wb.end);
        if (d < bestDist) {
          bestDist = d;
          best = wb;
        }
      }
      return best;
    };

    const findHitPoint = (
      worldPos: Vec2,
      layer: Layer | undefined,
      worldBones: WorldBone[]
    ): { shape: VectorShape; point: VectorPoint } | null => {
      if (!layer || layer.type !== 'vector') return null;
      const layersById = new Map<string, Layer>();
      project.layers.forEach((l) => layersById.set(l.id, l));
      const useBones = getEffectiveParentType(layer, layersById) === 'bone';

      let best: { shape: VectorShape; point: VectorPoint } | null = null;
      let bestDist = 28;
      for (const s of [...layer.shapes].reverse()) {
        for (const p of s.points) {
          const dp = useBones ? transformPointByBones(p, worldBones, p.boneId ?? s.boneId) : p;
          const d = Math.hypot(worldPos.x - dp.x, worldPos.y - dp.y);
          if (d < bestDist) {
            bestDist = d;
            best = { shape: s, point: p };
          }
        }
      }
      return best;
    };

    const findHitShape = (
      worldPos: Vec2,
      worldBones: WorldBone[],
      onlyLayerId?: string
    ): { layer: Layer; shape: VectorShape } | null => {
      const layersById = new Map<string, Layer>();
      project.layers.forEach((l) => layersById.set(l.id, l));
      for (const layer of project.layers) {
        if (layer.type !== 'vector') continue;
        if (onlyLayerId && layer.id !== onlyLayerId) continue;
        if (!getEffectiveVisibility(layer, layersById)) continue;
        const useBones = getEffectiveParentType(layer, layersById) === 'bone';

        for (const s of [...layer.shapes].reverse()) {
          const deformed = s.points.map((p) =>
            useBones ? transformPointByBones(p, worldBones, p.boneId ?? s.boneId) : p
          );
          if (s.closed && deformed.length >= 3 && pointInPolygon(worldPos, deformed)) {
            return { layer, shape: s };
          }
          // Check proximity to stroke
          for (let i = 0; i < deformed.length - 1; i++) {
            if (pointToSegmentDist(worldPos, deformed[i], deformed[i + 1]) < 16) {
              return { layer, shape: s };
            }
          }
        }
      }
      return null;
    };

    const getTargetVectorLayer = (): Layer | undefined => {
      const sel = project.layers.find((l) => l.id === selectedLayerId);
      if (sel?.type === 'vector') return sel;
      return project.layers.find((l) => l.type === 'vector');
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      const local = getLocalCoords(e);
      activePointersRef.current.set(e.pointerId, local);

      // Two-finger pinch zoom for Android touch
      if (activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        pinchRef.current = {
          dist: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y),
          zoom: view.zoom,
        };
        dragRef.current.mode = 'none';
        return;
      }

      const world = screenToWorld(local.x, local.y);
      const pose = evaluateBonePose(currentFrame, project.bones, project.boneKeyframes);
      const worldBones = solveWorldBones(project.bones, pose.angles, pose.rootOffsets);
      const targetLayer = getTargetVectorLayer();

      if (activeTool === 'pan-workspace' || e.button === 1) {
        dragRef.current = {
          mode: 'pan',
          startScreen: local,
          startWorld: world,
          curWorld: world,
          initialPan: { x: view.panX, y: view.panY },
        };
        return;
      }

      if (activeTool === 'zoom-workspace') {
        const nextZoom = Math.min(4, Math.max(0.35, view.zoom * (e.shiftKey ? 0.8 : 1.22)));
        setView((v) => ({ ...v, zoom: nextZoom }));
        onStatusHint(`Zoom ${Math.round(nextZoom * 100)}%`);
        return;
      }

      if (activeTool === 'manipulate-bone') {
        const hit = findHitBone(world, worldBones);
        if (hit) {
          onSelectBone(hit.bone.id);
          dragRef.current = {
            mode: 'ik',
            startScreen: local,
            startWorld: world,
            curWorld: world,
            initialPan: { x: view.panX, y: view.panY },
            boneId: hit.bone.id,
            liveAngles: { ...pose.angles },
            liveRootOffsets: { ...pose.rootOffsets },
          };
          onStatusHint(`IK drag: ${hit.bone.name}`);
        } else {
          // Pan gracefully when dragging background on touch
          dragRef.current = {
            mode: 'pan',
            startScreen: local,
            startWorld: world,
            curWorld: world,
            initialPan: { x: view.panX, y: view.panY },
          };
        }
        return;
      }

      if (activeTool === 'select-bone') {
        const hit = findHitBone(world, worldBones);
        onSelectBone(hit ? hit.bone.id : null);
        if (hit) onStatusHint(`Selected bone: ${hit.bone.name}`);
        return;
      }

      if (activeTool === 'transform-bone') {
        const hit = findHitBone(world, worldBones);
        if (hit) {
          onSelectBone(hit.bone.id);
          const initAng = Math.atan2(world.y - hit.start.y, world.x - hit.start.x);
          dragRef.current = {
            mode: 'fk-bone',
            startScreen: local,
            startWorld: world,
            curWorld: world,
            initialPan: { x: view.panX, y: view.panY },
            boneId: hit.bone.id,
            initialAngleOffset: pose.angles[hit.bone.id] ?? 0,
            initialBoneAngle: initAng,
            liveAngles: { ...pose.angles },
            liveRootOffsets: { ...pose.rootOffsets },
          };
          onStatusHint(`Rotate bone: ${hit.bone.name}`);
        }
        return;
      }

      if (activeTool === 'bone-strength') {
        const hit = findHitBone(world, worldBones);
        if (hit) {
          onSelectBone(hit.bone.id);
          dragRef.current = {
            mode: 'strength',
            startScreen: local,
            startWorld: world,
            curWorld: world,
            initialPan: { x: view.panX, y: view.panY },
            boneId: hit.bone.id,
            initialStrength: hit.bone.strength,
          };
          onStatusHint(`Bone strength: ${Math.round(hit.bone.strength)}`);
        }
        return;
      }

      if (activeTool === 'add-bone') {
        dragRef.current = {
          mode: 'add-bone',
          startScreen: local,
          startWorld: world,
          curWorld: world,
          initialPan: { x: view.panX, y: view.panY },
          boneId: selectedBoneId ?? undefined,
        };
        setPreviewTick((t) => t + 1);
        return;
      }

      if (activeTool === 'select-points' || activeTool === 'transform-points') {
        const hitPt = findHitPoint(world, targetLayer, worldBones);
        if (hitPt && targetLayer) {
          onSelectShape(hitPt.shape.id, targetLayer.id);
          dragRef.current = {
            mode: 'point',
            startScreen: local,
            startWorld: world,
            curWorld: world,
            initialPan: { x: view.panX, y: view.panY },
            layerId: targetLayer.id,
            shapeId: hitPt.shape.id,
            pointId: hitPt.point.id,
          };
          onStatusHint(`Moving point on ${hitPt.shape.name}`);
          return;
        }
        const hitSh = findHitShape(world, worldBones);
        if (hitSh) {
          onSelectShape(hitSh.shape.id, hitSh.layer.id);
        }
        return;
      }

      if (activeTool === 'add-point' && targetLayer) {
        const activeShape = targetLayer.shapes.find((s) => s.id === selectedShapeId);
        const pt: VectorPoint = {
          id: `pt_${Date.now()}`,
          x: world.x,
          y: world.y,
          smooth: 0.5,
        };
        if (activeShape) {
          onUpdateShape(targetLayer.id, activeShape.id, (s) => ({
            ...s,
            points: [...s.points, pt],
          }));
          onStatusHint(`Added point to ${activeShape.name}`);
        } else {
          const newShape: VectorShape = {
            id: `sh_${Date.now()}`,
            name: `Path ${targetLayer.shapes.length + 1}`,
            points: [pt],
            closed: false,
            curved: true,
            fill: styleState.fill,
            fillEnabled: false,
            stroke: styleState.stroke,
            strokeEnabled: true,
            strokeWidth: styleState.strokeWidth,
          };
          onAddShape(targetLayer.id, newShape);
          onSelectShape(newShape.id, targetLayer.id);
          onStatusHint('Started new vector path');
        }
        return;
      }

      if (activeTool === 'draw-shape' && targetLayer) {
        dragRef.current = {
          mode: 'draw-shape',
          startScreen: local,
          startWorld: world,
          curWorld: world,
          initialPan: { x: view.panX, y: view.panY },
          layerId: targetLayer.id,
        };
        setPreviewTick((t) => t + 1);
        return;
      }

      if (activeTool === 'freehand' && targetLayer) {
        dragRef.current = {
          mode: 'freehand',
          startScreen: local,
          startWorld: world,
          curWorld: world,
          initialPan: { x: view.panX, y: view.panY },
          layerId: targetLayer.id,
          freehandPts: [world],
        };
        setPreviewTick((t) => t + 1);
        return;
      }

      if (activeTool === 'select-shape') {
        const hitSh = findHitShape(world, worldBones);
        onSelectShape(hitSh ? hitSh.shape.id : null, hitSh?.layer.id);
        if (hitSh) onStatusHint(`Selected shape: ${hitSh.shape.name}`);
        return;
      }

      if (activeTool === 'paint-bucket') {
        const hitSh = findHitShape(world, worldBones);
        if (hitSh) {
          onSelectShape(hitSh.shape.id, hitSh.layer.id);
          onUpdateShape(hitSh.layer.id, hitSh.shape.id, (s) => ({
            ...s,
            fill: styleState.fill,
            fillGradientEnd: undefined,
            fillEnabled: styleState.fillEnabled,
            stroke: styleState.stroke,
            strokeEnabled: styleState.strokeEnabled,
            strokeWidth: styleState.strokeWidth,
          }));
          onStatusHint(`Applied style to ${hitSh.shape.name}`);
        }
        return;
      }

      if (activeTool === 'eyedropper') {
        const hitSh = findHitShape(world, worldBones);
        if (hitSh) {
          onPickStyle(hitSh.shape.fill, hitSh.shape.stroke, hitSh.shape.strokeWidth);
          onStatusHint(`Picked style from ${hitSh.shape.name}`);
        }
        return;
      }

      if (activeTool === 'hide-edge') {
        const hitSh = findHitShape(world, worldBones);
        if (hitSh) {
          onUpdateShape(hitSh.layer.id, hitSh.shape.id, (s) => ({
            ...s,
            strokeEnabled: !s.strokeEnabled,
          }));
          onStatusHint(`Toggled outline on ${hitSh.shape.name}`);
        }
        return;
      }

      if (activeTool === 'delete-edge') {
        const hitSh = findHitShape(world, worldBones);
        if (hitSh) {
          onDeleteShape(hitSh.layer.id, hitSh.shape.id);
          onStatusHint(`Deleted ${hitSh.shape.name}`);
        }
        return;
      }

      if (
        (activeTool === 'translate-layer' ||
          activeTool === 'scale-layer' ||
          activeTool === 'rotate-layer') &&
        targetLayer
      ) {
        dragRef.current = {
          mode: 'layer',
          startScreen: local,
          startWorld: world,
          curWorld: world,
          initialPan: { x: view.panX, y: view.panY },
          layerId: targetLayer.id,
          initialLayerTx: targetLayer.tx,
          initialLayerTy: targetLayer.ty,
          initialLayerScale: targetLayer.scale,
          initialLayerRot: targetLayer.rotation,
        };
      }
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const local = getLocalCoords(e);
      if (activePointersRef.current.has(e.pointerId)) {
        activePointersRef.current.set(e.pointerId, local);
      }

      // Two-finger pinch zoom
      if (activePointersRef.current.size === 2 && pinchRef.current) {
        const pts = Array.from(activePointersRef.current.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        const factor = dist / Math.max(10, pinchRef.current.dist);
        const nextZoom = Math.max(0.35, Math.min(4, pinchRef.current.zoom * factor));
        setView((v) => ({ ...v, zoom: nextZoom }));
        return;
      }

      const drag = dragRef.current;
      if (drag.mode === 'none') return;
      const world = screenToWorld(local.x, local.y);
      drag.curWorld = world;

      if (drag.mode === 'pan') {
        setView((v) => ({
          ...v,
          panX: drag.initialPan.x + (local.x - drag.startScreen.x),
          panY: drag.initialPan.y + (local.y - drag.startScreen.y),
        }));
        return;
      }

      if (drag.mode === 'ik' && drag.boneId) {
        const nextAngles = solveChainIK(
          project.bones,
          drag.liveAngles ?? {},
          drag.liveRootOffsets ?? {},
          drag.boneId,
          world,
          3
        );
        drag.liveAngles = nextAngles;
        onUpdateBonePose(nextAngles, drag.liveRootOffsets ?? {}, false);
        setPreviewTick((t) => t + 1);
        return;
      }

      if (drag.mode === 'fk-bone' && drag.boneId) {
        const worldBones = solveWorldBones(
          project.bones,
          drag.liveAngles ?? {},
          drag.liveRootOffsets ?? {}
        );
        const wb = worldBones.find((w) => w.bone.id === drag.boneId);
        if (!wb) return;
        const curAng = Math.atan2(world.y - wb.start.y, world.x - wb.start.x);
        const delta = normalizeAngle(curAng - (drag.initialBoneAngle ?? 0));
        const nextAngles = {
          ...(drag.liveAngles ?? {}),
          [drag.boneId]: (drag.initialAngleOffset ?? 0) + delta,
        };
        drag.liveAngles = nextAngles;
        onUpdateBonePose(nextAngles, drag.liveRootOffsets ?? {}, false);
        setPreviewTick((t) => t + 1);
        return;
      }

      if (drag.mode === 'strength' && drag.boneId) {
        const delta = (local.x - drag.startScreen.x) * 1.4;
        const next = Math.max(20, Math.min(360, (drag.initialStrength ?? 140) + delta));
        onUpdateBoneStrength(drag.boneId, next);
        return;
      }

      if (drag.mode === 'point' && drag.layerId && drag.shapeId && drag.pointId) {
        onUpdatePoint(drag.layerId, drag.shapeId, drag.pointId, world, false);
        return;
      }

      if (drag.mode === 'draw-shape' || drag.mode === 'add-bone') {
        setPreviewTick((t) => t + 1);
        return;
      }

      if (drag.mode === 'freehand' && drag.freehandPts) {
        const last = drag.freehandPts[drag.freehandPts.length - 1];
        if (Math.hypot(world.x - last.x, world.y - last.y) > 4) {
          drag.freehandPts.push(world);
          setPreviewTick((t) => t + 1);
        }
        return;
      }

      if (drag.mode === 'layer' && drag.layerId) {
        const dx = world.x - drag.startWorld.x;
        const dy = world.y - drag.startWorld.y;
        if (activeTool === 'translate-layer') {
          onUpdateLayerTransform(drag.layerId, {
            tx: (drag.initialLayerTx ?? 0) + dx,
            ty: (drag.initialLayerTy ?? 0) + dy,
          });
        } else if (activeTool === 'scale-layer') {
          const sc = Math.max(0.2, Math.min(4, (drag.initialLayerScale ?? 1) + dx * 0.004));
          onUpdateLayerTransform(drag.layerId, { scale: sc });
        } else if (activeTool === 'rotate-layer') {
          onUpdateLayerTransform(drag.layerId, {
            rotation: (drag.initialLayerRot ?? 0) + dx * 0.008,
          });
        }
      }
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
      activePointersRef.current.delete(e.pointerId);
      if (activePointersRef.current.size < 2) pinchRef.current = null;

      const drag = dragRef.current;
      dragRef.current = {
        mode: 'none',
        startScreen: { x: 0, y: 0 },
        startWorld: { x: 0, y: 0 },
        curWorld: { x: 0, y: 0 },
        initialPan: { x: 0, y: 0 },
      };

      if ((drag.mode === 'ik' || drag.mode === 'fk-bone') && drag.liveAngles) {
        onUpdateBonePose(drag.liveAngles, drag.liveRootOffsets ?? {}, true);
        setPreviewTick((t) => t + 1);
      } else if (drag.mode === 'draw-shape' && drag.layerId) {
        const dist = Math.hypot(
          drag.curWorld.x - drag.startWorld.x,
          drag.curWorld.y - drag.startWorld.y
        );
        if (dist > 10) {
          const sid = `sh_${Date.now()}`;
          const newShape: VectorShape = {
            id: sid,
            name: `${styleState.drawShapeKind[0].toUpperCase()}${styleState.drawShapeKind.slice(1)}`,
            points: buildShapePoints(styleState.drawShapeKind, drag.startWorld, drag.curWorld, sid),
            closed: true,
            curved: styleState.drawShapeKind === 'oval',
            fill: styleState.fill,
            fillEnabled: styleState.fillEnabled,
            stroke: styleState.stroke,
            strokeEnabled: styleState.strokeEnabled,
            strokeWidth: styleState.strokeWidth,
          };
          onAddShape(drag.layerId, newShape);
          onSelectShape(sid, drag.layerId);
          onStatusHint(`Created ${newShape.name}`);
        }
        setPreviewTick((t) => t + 1);
      } else if (drag.mode === 'freehand' && drag.layerId && drag.freehandPts) {
        const simplified = simplifyStroke(drag.freehandPts, 14);
        if (simplified.length >= 2) {
          const sid = `fh_${Date.now()}`;
          const closed =
            simplified.length >= 4 &&
            Math.hypot(
              simplified[0].x - simplified[simplified.length - 1].x,
              simplified[0].y - simplified[simplified.length - 1].y
            ) < 42;
          const newShape: VectorShape = {
            id: sid,
            name: `Stroke`,
            points: simplified.map((p, i) => ({
              id: `${sid}_${i}`,
              x: p.x,
              y: p.y,
              smooth: 0.5,
            })),
            closed,
            curved: true,
            fill: styleState.fill,
            fillEnabled: closed && styleState.fillEnabled,
            stroke: styleState.stroke,
            strokeEnabled: true,
            strokeWidth: styleState.strokeWidth,
          };
          onAddShape(drag.layerId, newShape);
          onSelectShape(sid, drag.layerId);
          onStatusHint('Added freehand vector stroke');
        }
        setPreviewTick((t) => t + 1);
      } else if (drag.mode === 'add-bone') {
        const len = Math.hypot(
          drag.curWorld.x - drag.startWorld.x,
          drag.curWorld.y - drag.startWorld.y
        );
        if (len > 16) {
          const worldAngle = Math.atan2(
            drag.curWorld.y - drag.startWorld.y,
            drag.curWorld.x - drag.startWorld.x
          );
          const pose = evaluateBonePose(currentFrame, project.bones, project.boneKeyframes);
          const worldBones = solveWorldBones(project.bones, pose.angles, pose.rootOffsets);
          const parentWb = drag.boneId
            ? worldBones.find((w) => w.bone.id === drag.boneId)
            : undefined;
          const newBone: Bone = {
            id: `bone_${Date.now()}`,
            name: `Bone ${project.bones.length + 1}`,
            parentId: parentWb ? parentWb.bone.id : null,
            restX: parentWb ? 0 : drag.startWorld.x,
            restY: parentWb ? 0 : drag.startWorld.y,
            restAngle: parentWb ? normalizeAngle(worldAngle - parentWb.worldAngle) : worldAngle,
            length: len,
            strength: Math.max(80, len * 0.9),
            color: '#5ce1e6',
          };
          onAddBone(newBone);
          onSelectBone(newBone.id);
          onStatusHint(`Added ${newBone.name}`);
        }
        setPreviewTick((t) => t + 1);
      }
    };

    const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      setView((v) => ({
        ...v,
        zoom: Math.max(0.35, Math.min(4.2, v.zoom * factor)),
      }));
    };

    const cursorClass =
      activeTool === 'pan-workspace'
        ? 'cursor-grab active:cursor-grabbing'
        : activeTool === 'zoom-workspace'
          ? 'cursor-zoom-in'
          : activeTool === 'freehand' || activeTool === 'draw-shape' || activeTool === 'add-bone' || activeTool === 'add-point'
            ? 'cursor-crosshair'
            : activeTool === 'manipulate-bone' || activeTool === 'transform-bone'
              ? 'cursor-pointer'
              : 'cursor-default';

    return (
      <div
        ref={containerRef}
        className="relative flex-1 w-full h-full overflow-hidden no-select"
        style={{ backgroundColor: 'var(--moho-stage-bg)' }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
          className={`w-full h-full block touch-none ${cursorClass}`}
        />

        {/* Compact stage zoom reset button in top-right corner of viewport */}
        {Math.abs(view.zoom - 1) > 0.04 || Math.abs(view.panX) > 10 || Math.abs(view.panY) > 10 ? (
          <button
            onClick={resetView}
            className="absolute top-2 right-2 px-2.5 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--moho-surface)',
              borderColor: 'var(--moho-border-light)',
              color: 'var(--moho-text)',
            }}
          >
            Fit {Math.round(view.zoom * 100)}%
          </button>
        ) : null}
      </div>
    );
  }
);

function getEffectiveParentType(layer: Layer, layersById: Map<string, Layer>): string | null {
  let cur: Layer | undefined = layer.parentId ? layersById.get(layer.parentId) : undefined;
  while (cur) {
    if (cur.type === 'bone') return 'bone';
    cur = cur.parentId ? layersById.get(cur.parentId) : undefined;
  }
  return null;
}
