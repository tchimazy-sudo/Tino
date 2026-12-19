import React, { useEffect, useRef, useState } from 'react';
import {
  Bone,
  Download,
  Grid,
  Moon,
  PanelRight,
  Redo2,
  Settings2,
  Sun,
  Undo2,
} from 'lucide-react';
import type { SceneId, ToolId, UITheme } from '../types/moho';
import { PWAInstallButton } from './PWAInstallButton';

interface TopMenuBarProps {
  projectName: string;
  sceneId: SceneId;
  theme: UITheme;
  activeTool: ToolId;
  showBones: boolean;
  showGrid: boolean;
  gridSize: number;
  canUndo: boolean;
  canRedo: boolean;
  rightPanelOpen: boolean;
  onSelectScene: (scene: SceneId) => void;
  onToggleTheme: () => void;
  onToggleBones: () => void;
  onToggleGrid: () => void;
  onChangeGridSize: (size: number) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenProperties: () => void;
  onOpenExport: () => void;
  onSelectTool: (tool: ToolId) => void;
  onAddVectorLayer: () => void;
  onAddBoneLayer: () => void;
  onResetPose: () => void;
  onToggleRightPanel: () => void;
}

const TOOL_LABELS: Record<ToolId, string> = {
  'select-points': 'Select Points',
  'transform-points': 'Transform Points',
  'add-point': 'Add Point',
  freehand: 'Freehand Draw',
  'draw-shape': 'Draw Shape',
  'delete-edge': 'Delete Shape',
  'select-shape': 'Select Shape',
  'paint-bucket': 'Paint Bucket',
  eyedropper: 'Eyedropper',
  'hide-edge': 'Hide / Show Edge',
  'select-bone': 'Select Bone',
  'add-bone': 'Add Bone',
  'transform-bone': 'Transform Bone',
  'manipulate-bone': 'Manipulate Bones (IK)',
  'bone-strength': 'Bone Strength',
  'translate-layer': 'Translate Layer',
  'scale-layer': 'Scale Layer',
  'rotate-layer': 'Rotate Layer',
  'pan-workspace': 'Pan Workspace',
  'zoom-workspace': 'Zoom Workspace',
};

export const TopMenuBar: React.FC<TopMenuBarProps> = ({
  projectName,
  sceneId,
  theme,
  activeTool,
  showBones,
  showGrid,
  gridSize,
  canUndo,
  canRedo,
  rightPanelOpen,
  onSelectScene,
  onToggleTheme,
  onToggleBones,
  onToggleGrid,
  onChangeGridSize,
  onUndo,
  onRedo,
  onOpenProperties,
  onOpenExport,
  onSelectTool,
  onAddVectorLayer,
  onAddBoneLayer,
  onResetPose,
  onToggleRightPanel,
}) => {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, []);

  const menus: Array<{ label: string; items: Array<{ label: string; action: () => void }> }> = [
    {
      label: 'File',
      items: [
        { label: 'Load Dragon Rig (Dark)', action: () => onSelectScene('dragon') },
        { label: 'Load Forest Character (Classic)', action: () => onSelectScene('classic') },
        { label: 'New Blank Scene', action: () => onSelectScene('blank') },
        { label: 'Export PNG / WebM / JSON...', action: onOpenExport },
      ],
    },
    {
      label: 'Edit',
      items: [
        { label: 'Undo', action: onUndo },
        { label: 'Redo', action: onRedo },
      ],
    },
    {
      label: 'Draw',
      items: [
        { label: 'Select Points', action: () => onSelectTool('select-points') },
        { label: 'Freehand Brush', action: () => onSelectTool('freehand') },
        { label: 'Draw Shape', action: () => onSelectTool('draw-shape') },
        { label: 'Paint Bucket', action: () => onSelectTool('paint-bucket') },
      ],
    },
    {
      label: 'Bone',
      items: [
        { label: 'Manipulate Bones (IK)', action: () => onSelectTool('manipulate-bone') },
        { label: 'Transform Bone (FK)', action: () => onSelectTool('transform-bone') },
        { label: 'Add Bone', action: () => onSelectTool('add-bone') },
        { label: 'Reset All Bones', action: onResetPose },
      ],
    },
    {
      label: 'Layer',
      items: [
        { label: 'New Vector Layer', action: onAddVectorLayer },
        { label: 'New Bone Layer', action: onAddBoneLayer },
        { label: 'Layer Properties...', action: onOpenProperties },
      ],
    },
    {
      label: 'View',
      items: [
        { label: showBones ? 'Hide Bones' : 'Show Bones', action: onToggleBones },
        { label: showGrid ? 'Hide Grid' : 'Show Grid', action: onToggleGrid },
        { label: theme === 'dark' ? 'Switch to Classic UI' : 'Switch to Dark Pro UI', action: onToggleTheme },
      ],
    },
  ];

  const smallBtn: React.CSSProperties = {
    backgroundColor: 'var(--moho-surface)',
    borderColor: 'var(--moho-border)',
    color: 'var(--moho-text)',
  };

  return (
    <header ref={barRef} className="shrink-0 z-30 no-select pt-safe">
      {/* Row 1: Classic Moho Menu Bar */}
      <div
        className="flex items-center justify-between px-2 h-7 border-b text-[11px]"
        style={{
          backgroundColor: 'var(--moho-panel)',
          borderColor: 'var(--moho-border)',
          color: 'var(--moho-text)',
        }}
      >
        <div className="flex items-center gap-0.5 min-w-0">
          <span className="font-bold pr-2 whitespace-nowrap shrink-0 flex items-center gap-1.5">
            <img src="/icon.svg" alt="Moho Studio" className="w-4 h-4 rounded-sm" />
            <span className="hidden xs:inline sm:inline">Moho</span>
          </span>

          <nav className="flex items-center gap-0.5 overflow-x-auto no-scrollbar">
            {menus.map((m) => (
              <div key={m.label} className="relative">
                <button
                  onClick={() => setOpenMenu(openMenu === m.label ? null : m.label)}
                  className="px-1.5 py-0.5 rounded-[2px] hover:bg-black/15 cursor-pointer whitespace-nowrap shrink-0 font-medium"
                  style={{
                    backgroundColor: openMenu === m.label ? 'var(--moho-accent-soft)' : 'transparent',
                  }}
                >
                  {m.label}
                </button>
                {openMenu === m.label && (
                  <div
                    className="fixed sm:absolute left-2 sm:left-0 top-auto sm:top-full mt-0.5 min-w-[210px] py-1 rounded-[3px] border shadow-xl z-50"
                    style={{
                      backgroundColor: 'var(--moho-surface)',
                      borderColor: 'var(--moho-border-dark)',
                      color: 'var(--moho-text)',
                    }}
                  >
                    {m.items.map((item) => (
                      <button
                        key={item.label}
                        onClick={() => {
                          setOpenMenu(null);
                          item.action();
                        }}
                        className="w-full text-left px-3 py-1.5 text-[11px] hover:bg-teal-500/20 cursor-pointer whitespace-nowrap"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 pl-2">
          <span
            className="hidden md:inline text-[10px] font-mono-tabular truncate max-w-[140px]"
            style={{ color: 'var(--moho-text-muted)' }}
          >
            {projectName}
          </span>
          <PWAInstallButton />
        </div>
      </div>

      {/* Row 2: Contextual Tool Options Bar (matches Screenshot 2) */}
      <div
        className="flex items-center gap-1.5 px-2 h-8 border-b overflow-x-auto moho-scroll text-[11px]"
        style={{
          backgroundColor: 'var(--moho-surface)',
          borderColor: 'var(--moho-border)',
          color: 'var(--moho-text)',
        }}
      >
        {/* Active Tool label */}
        <span className="font-semibold whitespace-nowrap shrink-0 text-[11px] pr-1">
          {TOOL_LABELS[activeTool]}
        </span>

        <div className="w-px h-4 shrink-0" style={{ backgroundColor: 'var(--moho-border)' }} />

        {/* Scene switcher */}
        <select
          value={sceneId}
          onChange={(e) => onSelectScene(e.target.value as SceneId)}
          aria-label="Choose scene preset"
          className="text-[11px] px-1.5 py-0.5 rounded-[3px] border outline-none shrink-0 cursor-pointer"
          style={{
            backgroundColor: 'var(--moho-input-bg)',
            borderColor: 'var(--moho-border)',
            color: 'var(--moho-text)',
          }}
        >
          <option value="dragon">Dragon Rig</option>
          <option value="classic">Forest Character</option>
          <option value="blank">Blank Canvas</option>
        </select>

        {/* Undo / Redo */}
        <button
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo"
          className="p-1 rounded-[3px] border disabled:opacity-35 cursor-pointer shrink-0"
          style={smallBtn}
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo"
          className="p-1 rounded-[3px] border disabled:opacity-35 cursor-pointer shrink-0"
          style={smallBtn}
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        {/* Bones toggle */}
        <button
          onClick={onToggleBones}
          title="Show/Hide Bones"
          className="px-1.5 py-0.5 rounded-[3px] border flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 text-[10px] font-medium"
          style={{
            backgroundColor: showBones ? 'var(--moho-accent-soft)' : 'var(--moho-surface)',
            borderColor: showBones ? 'var(--moho-accent)' : 'var(--moho-border)',
            color: showBones && theme === 'dark' ? '#9ff4f7' : 'var(--moho-text)',
          }}
        >
          <Bone className="w-3 h-3" />
          Bones
        </button>

        {/* Grid toggle + size */}
        <button
          onClick={onToggleGrid}
          title="Toggle Grid"
          className="px-1.5 py-0.5 rounded-[3px] border flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 text-[10px] font-medium"
          style={{
            backgroundColor: showGrid ? 'var(--moho-accent-soft)' : 'var(--moho-surface)',
            borderColor: showGrid ? 'var(--moho-accent)' : 'var(--moho-border)',
            color: showGrid && theme === 'dark' ? '#9ff4f7' : 'var(--moho-text)',
          }}
        >
          <Grid className="w-3 h-3" />
          Grid
        </button>
        {showGrid && (
          <input
            type="number"
            min={16}
            max={128}
            step={4}
            value={gridSize}
            onChange={(e) => onChangeGridSize(Math.max(16, Math.min(128, Number(e.target.value) || 32)))}
            className="w-11 px-1 py-0.5 text-[10px] font-mono-tabular border rounded-[2px] outline-none shrink-0"
            style={{
              backgroundColor: 'var(--moho-input-bg)',
              borderColor: 'var(--moho-border)',
              color: 'var(--moho-text)',
            }}
          />
        )}

        {/* Layer Properties dialog shortcut */}
        <button
          onClick={onOpenProperties}
          title="Layer Properties & Vector Settings"
          className="px-2 py-0.5 rounded-[3px] border flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 text-[10px] font-medium"
          style={smallBtn}
        >
          <Settings2 className="w-3 h-3" />
          Properties
        </button>

        {/* Right spacer */}
        <div className="flex items-center gap-1 ml-auto shrink-0">
          <button
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to Classic Moho UI' : 'Switch to Dark Pro UI'}
            className="px-1.5 py-0.5 rounded-[3px] border flex items-center gap-1 cursor-pointer whitespace-nowrap text-[10px] font-medium"
            style={smallBtn}
          >
            {theme === 'dark' ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
            <span>{theme === 'dark' ? 'Classic' : 'Dark Pro'}</span>
          </button>

          <button
            onClick={onOpenExport}
            title="Export Animation"
            className="px-2 py-0.5 rounded-[3px] border flex items-center gap-1 cursor-pointer whitespace-nowrap text-[10px] font-semibold"
            style={{
              backgroundColor: 'var(--moho-accent)',
              borderColor: 'var(--moho-accent)',
              color: 'var(--moho-accent-text)',
            }}
          >
            <Download className="w-3 h-3" />
            Export
          </button>

          <button
            onClick={onToggleRightPanel}
            title="Toggle Style & Layers panel"
            className="p-1 rounded-[3px] border cursor-pointer shrink-0"
            style={{
              backgroundColor: rightPanelOpen ? 'var(--moho-accent-soft)' : 'var(--moho-surface)',
              borderColor: rightPanelOpen ? 'var(--moho-accent)' : 'var(--moho-border)',
              color: rightPanelOpen && theme === 'dark' ? '#9ff4f7' : 'var(--moho-text)',
            }}
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
