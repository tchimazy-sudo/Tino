export type UITheme = 'dark' | 'classic';

export type SceneId = 'dragon' | 'classic' | 'blank';

export type ToolId =
  // Draw
  | 'select-points'
  | 'transform-points'
  | 'add-point'
  | 'freehand'
  | 'draw-shape'
  | 'delete-edge'
  // Fill / Style
  | 'select-shape'
  | 'paint-bucket'
  | 'eyedropper'
  | 'hide-edge'
  // Bone
  | 'select-bone'
  | 'add-bone'
  | 'transform-bone'
  | 'manipulate-bone'
  | 'bone-strength'
  // Layer
  | 'translate-layer'
  | 'scale-layer'
  | 'rotate-layer'
  // Workspace / Camera
  | 'pan-workspace'
  | 'zoom-workspace';

export type ShapeKind = 'oval' | 'rect' | 'triangle' | 'polygon';

export interface Vec2 {
  x: number;
  y: number;
}

export interface VectorPoint {
  id: string;
  x: number;
  y: number;
  /** Optional relative curve tension (0 = sharp corner, 0.5 = smooth) */
  smooth?: number;
  /** Optional bone influence overrides */
  boneId?: string;
}

export interface VectorShape {
  id: string;
  name: string;
  points: VectorPoint[];
  closed: boolean;
  fill: string;
  fillEnabled: boolean;
  /** Optional vertical gradient end color for richer illustrations */
  fillGradientEnd?: string;
  stroke: string;
  strokeEnabled: boolean;
  strokeWidth: number;
  opacity?: number;
  /** Optional decorative shape hint */
  kind?: 'path' | 'polygon' | 'line';
  /** If true, uses smooth Catmull-Rom spline curve through points */
  curved?: boolean;
  /** Optional texture dots/spots drawn inside the shape */
  spots?: Array<{ x: number; y: number; rx: number; ry: number; color: string; rot?: number }>;
  /** Optional primary bone id this shape is bound to */
  boneId?: string;
}

export interface VectorSettings {
  scaleCompensation: boolean;
  noisyOutlines: boolean;
  noisyShapes: boolean;
  animatedNoise: boolean;
  offsetPixels: number;
  scalePixels: number;
  extraLines: number;
}

export interface CyclingSettings {
  enabled: boolean;
  mode: 'loop' | 'ping-pong' | 'once';
  startFrame: number;
  endFrame: number;
}

export type LayerType = 'bone' | 'group' | 'vector';

export interface Layer {
  id: string;
  name: string;
  type: LayerType;
  parentId: string | null;
  visible: boolean;
  locked?: boolean;
  expanded?: boolean;
  opacity: number;
  /** Local layer transform */
  tx: number;
  ty: number;
  scale: number;
  rotation: number;
  shapes: VectorShape[];
  vectorSettings: VectorSettings;
  cycling: CyclingSettings;
}

export interface Bone {
  id: string;
  name: string;
  parentId: string | null;
  /** Rest position relative to parent joint (or world root if no parent) */
  restX: number;
  restY: number;
  /** Rest angle in radians (world angle when unposed, stored relative to parent for FK) */
  restAngle: number;
  length: number;
  strength: number;
  color?: string;
}

export interface BonePoseKeyframe {
  frame: number;
  /** Map of boneId -> local angle offset in radians */
  angles: Record<string, number>;
  /** Optional root bone position offset */
  rootOffsets?: Record<string, Vec2>;
}

export interface LayerTransformKeyframe {
  frame: number;
  tx: number;
  ty: number;
  scale: number;
  rotation: number;
}

export interface StyleState {
  fill: string;
  fillEnabled: boolean;
  stroke: string;
  strokeEnabled: boolean;
  strokeWidth: number;
  drawShapeKind: ShapeKind;
  autoWeld: boolean;
}

export interface ProjectData {
  id: string;
  name: string;
  width: number;
  height: number;
  fps: number;
  totalFrames: number;
  backgroundTop: string;
  backgroundBottom: string;
  showStars?: boolean;
  layers: Layer[];
  bones: Bone[];
  boneKeyframes: BonePoseKeyframe[];
  layerKeyframes: Record<string, LayerTransformKeyframe[]>;
}
