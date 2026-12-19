import React from 'react';
import {
  Bone as BoneIcon,
  CircleDot,
  EyeOff,
  GitBranch,
  Hand,
  Maximize2,
  MousePointer2,
  Move,
  PaintBucket,
  PenTool,
  Pipette,
  Plus,
  RotateCw,
  Shapes,
  Sparkles,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import type { ToolId, UITheme } from '../types/moho';

interface ToolDef {
  id: ToolId;
  label: string;
  short: string;
  icon: React.FC<{ className?: string }>;
}

const TOOL_GROUPS: Array<{ title: string; tools: ToolDef[] }> = [
  {
    title: 'Draw',
    tools: [
      { id: 'select-points', label: 'Select Points', short: 'Select', icon: MousePointer2 },
      { id: 'transform-points', label: 'Transform Points', short: 'Move', icon: Move },
      { id: 'add-point', label: 'Add Point', short: 'Point', icon: Plus },
      { id: 'freehand', label: 'Freehand Draw', short: 'Brush', icon: PenTool },
      { id: 'draw-shape', label: 'Draw Shape', short: 'Shape', icon: Shapes },
      { id: 'delete-edge', label: 'Delete Shape', short: 'Delete', icon: Trash2 },
    ],
  },
  {
    title: 'Fill',
    tools: [
      { id: 'select-shape', label: 'Select Shape', short: 'Pick', icon: CircleDot },
      { id: 'paint-bucket', label: 'Paint Bucket', short: 'Fill', icon: PaintBucket },
      { id: 'eyedropper', label: 'Eyedropper', short: 'Sample', icon: Pipette },
      { id: 'hide-edge', label: 'Hide / Show Edge', short: 'Edge', icon: EyeOff },
    ],
  },
  {
    title: 'Bone',
    tools: [
      { id: 'select-bone', label: 'Select Bone', short: 'SelBone', icon: BoneIcon },
      { id: 'add-bone', label: 'Add Bone', short: 'AddBone', icon: GitBranch },
      { id: 'transform-bone', label: 'Transform Bone (FK)', short: 'Pose', icon: RotateCw },
      { id: 'manipulate-bone', label: 'Manipulate Bones (IK)', short: 'IK', icon: Sparkles },
      { id: 'bone-strength', label: 'Bone Strength', short: 'Flex', icon: Maximize2 },
    ],
  },
  {
    title: 'Layer',
    tools: [
      { id: 'translate-layer', label: 'Translate Layer', short: 'L.Move', icon: Move },
      { id: 'scale-layer', label: 'Scale Layer', short: 'L.Scale', icon: Maximize2 },
      { id: 'rotate-layer', label: 'Rotate Layer', short: 'L.Rot', icon: RotateCw },
    ],
  },
  {
    title: 'Workspace',
    tools: [
      { id: 'pan-workspace', label: 'Pan Workspace', short: 'Pan', icon: Hand },
      { id: 'zoom-workspace', label: 'Zoom Workspace', short: 'Zoom', icon: ZoomIn },
    ],
  },
];

interface ToolDockProps {
  activeTool: ToolId;
  theme: UITheme;
  onSelectTool: (tool: ToolId) => void;
  horizontal?: boolean;
}

export const ToolDock: React.FC<ToolDockProps> = ({
  activeTool,
  theme,
  onSelectTool,
  horizontal = false,
}) => {
  if (horizontal) {
    return (
      <div
        className="flex items-center gap-1 overflow-x-auto px-2 py-1 border-t no-select moho-scroll shrink-0"
        style={{
          backgroundColor: 'var(--moho-panel)',
          borderColor: 'var(--moho-border)',
        }}
      >
        {TOOL_GROUPS.flatMap((g) => g.tools).map((tool) => {
          const Icon = tool.icon;
          const active = activeTool === tool.id;
          return (
            <button
              key={tool.id}
              title={tool.label}
              onClick={() => onSelectTool(tool.id)}
              className={`min-w-[44px] h-10 px-2 flex flex-col items-center justify-center rounded text-[10px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                theme === 'classic' ? (active ? 'classic-bevel-inset' : 'classic-bevel') : ''
              }`}
              style={{
                backgroundColor: active ? 'var(--moho-accent-soft)' : 'transparent',
                color: active
                  ? theme === 'classic'
                    ? '#0e2d31'
                    : '#9ff4f7'
                  : 'var(--moho-text)',
                border: active
                  ? '1px solid var(--moho-accent)'
                  : '1px solid transparent',
              }}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="leading-none mt-0.5">{tool.short}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <aside
      className="w-[70px] shrink-0 h-full overflow-y-auto moho-scroll border-r px-1 py-1.5 flex flex-col gap-2 no-select"
      style={{
        backgroundColor: 'var(--moho-panel)',
        borderColor: 'var(--moho-border)',
      }}
    >
      {TOOL_GROUPS.map((group) => (
        <div key={group.title} className="flex flex-col gap-1">
          <div
            className="text-[10px] font-semibold px-1 truncate"
            style={{ color: 'var(--moho-text-muted)' }}
          >
            {group.title}
          </div>
          <div className="grid grid-cols-2 gap-1">
            {group.tools.map((tool) => {
              const Icon = tool.icon;
              const active = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  title={tool.label}
                  aria-label={tool.label}
                  onClick={() => onSelectTool(tool.id)}
                  className={`h-[30px] flex items-center justify-center rounded-[3px] transition-colors cursor-pointer ${
                    theme === 'classic'
                      ? active
                        ? 'classic-bevel-inset'
                        : 'classic-bevel'
                      : ''
                  }`}
                  style={{
                    backgroundColor: active
                      ? 'var(--moho-accent-soft)'
                      : theme === 'classic'
                        ? 'var(--moho-surface)'
                        : 'rgba(255,255,255,0.03)',
                    color: active
                      ? theme === 'classic'
                        ? '#0d2b2e'
                        : '#8ff6f9'
                      : 'var(--moho-text)',
                    border: active
                      ? '1px solid var(--moho-accent)'
                      : theme === 'classic'
                        ? '1px solid var(--moho-border)'
                        : '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
          <div
            className="h-px mx-0.5 mt-0.5"
            style={{ backgroundColor: 'var(--moho-border)' }}
          />
        </div>
      ))}
    </aside>
  );
};
