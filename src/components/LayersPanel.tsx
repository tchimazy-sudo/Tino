import React, { useMemo, useState } from 'react';
import {
  Bone,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Folder,
  MoveDown,
  MoveUp,
  Plus,
  Search,
  Settings2,
  Trash2,
  VectorSquare,
} from 'lucide-react';
import type { Layer, UITheme } from '../types/moho';

interface LayersPanelProps {
  layers: Layer[];
  selectedLayerId: string | null;
  theme: UITheme;
  onSelectLayer: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onToggleExpand: (id: string) => void;
  onAddLayer: (type: 'vector' | 'bone') => void;
  onDuplicateLayer: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onMoveLayer: (id: string, dir: 'up' | 'down') => void;
  onOpenProperties: (id: string) => void;
}

export const LayersPanel: React.FC<LayersPanelProps> = ({
  layers,
  selectedLayerId,
  theme,
  onSelectLayer,
  onToggleVisibility,
  onToggleExpand,
  onAddLayer,
  onDuplicateLayer,
  onDeleteLayer,
  onMoveLayer,
  onOpenProperties,
}) => {
  const [query, setQuery] = useState('');

  const treeRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byId = new Map<string, Layer>();
    layers.forEach((l) => byId.set(l.id, l));

    if (q) {
      return layers
        .filter((l) => l.name.toLowerCase().includes(q))
        .map((layer) => ({ layer, depth: 0, hasChildren: false }));
    }

    const childrenMap = new Map<string | null, Layer[]>();
    for (const l of layers) {
      const key = l.parentId && byId.has(l.parentId) ? l.parentId : null;
      const arr = childrenMap.get(key) ?? [];
      arr.push(l);
      childrenMap.set(key, arr);
    }

    const rows: Array<{ layer: Layer; depth: number; hasChildren: boolean }> = [];
    const visit = (parentId: string | null, depth: number) => {
      const kids = childrenMap.get(parentId) ?? [];
      for (const kid of kids) {
        const sub = childrenMap.get(kid.id) ?? [];
        rows.push({ layer: kid, depth, hasChildren: sub.length > 0 });
        if (kid.expanded !== false && sub.length > 0) {
          visit(kid.id, depth + 1);
        }
      }
    };
    visit(null, 0);
    return rows;
  }, [layers, query]);

  const iconBtnStyle: React.CSSProperties = {
    color: 'var(--moho-text)',
    backgroundColor: 'transparent',
  };

  return (
    <div
      className="flex flex-col flex-1 min-h-0 no-select"
      style={{ backgroundColor: 'var(--moho-panel)' }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-2.5 py-1.5 border-b"
        style={{ borderColor: 'var(--moho-border)' }}
      >
        <span className="text-[11px] font-semibold" style={{ color: 'var(--moho-text)' }}>
          Layers
        </span>
        <div className="flex items-center gap-0.5">
          <button
            title="New Vector Layer"
            onClick={() => onAddLayer('vector')}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            style={iconBtnStyle}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            title="New Bone Layer"
            onClick={() => onAddLayer('bone')}
            className="p-1 rounded hover:bg-white/10 cursor-pointer"
            style={iconBtnStyle}
          >
            <Bone className="w-3.5 h-3.5" />
          </button>
          <button
            title="Duplicate Layer"
            disabled={!selectedLayerId}
            onClick={() => selectedLayerId && onDuplicateLayer(selectedLayerId)}
            className="p-1 rounded hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            style={iconBtnStyle}
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            title="Layer Properties"
            disabled={!selectedLayerId}
            onClick={() => selectedLayerId && onOpenProperties(selectedLayerId)}
            className="p-1 rounded hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            style={iconBtnStyle}
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>
          <button
            title="Delete Layer"
            disabled={!selectedLayerId || layers.length <= 1}
            onClick={() => selectedLayerId && onDeleteLayer(selectedLayerId)}
            className="p-1 rounded hover:bg-white/10 disabled:opacity-35 cursor-pointer"
            style={iconBtnStyle}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Filter input */}
      <div
        className="px-2 py-1.5 border-b flex items-center gap-1.5"
        style={{
          borderColor: 'var(--moho-border)',
          backgroundColor: 'var(--moho-panel-alt)',
        }}
      >
        <Search className="w-3 h-3 shrink-0" style={{ color: 'var(--moho-text-muted)' }} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Name contains..."
          className="w-full text-[11px] bg-transparent outline-none"
          style={{ color: 'var(--moho-text)' }}
        />
      </div>

      {/* Hierarchical Layer List */}
      <div className="flex-1 overflow-y-auto moho-scroll divide-y divide-black/15">
        {treeRows.map(({ layer, depth, hasChildren }) => {
          const active = layer.id === selectedLayerId;
          return (
            <div
              key={layer.id}
              onClick={() => onSelectLayer(layer.id)}
              onDoubleClick={() => onOpenProperties(layer.id)}
              className="flex items-center gap-1 pr-2 py-1.5 text-[11px] cursor-pointer transition-colors"
              style={{
                paddingLeft: `${6 + depth * 12}px`,
                backgroundColor: active ? 'var(--moho-selection)' : 'transparent',
                color: active && theme === 'classic' ? '#0d262b' : 'var(--moho-text)',
              }}
            >
              {/* Visibility toggle */}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleVisibility(layer.id);
                }}
                title={layer.visible ? 'Hide layer' : 'Show layer'}
                className="p-0.5 rounded hover:bg-black/15 cursor-pointer shrink-0"
              >
                {layer.visible ? (
                  <Eye className="w-3.5 h-3.5 opacity-85" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 opacity-40" />
                )}
              </button>

              {/* Expand/collapse chevron */}
              {hasChildren ? (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleExpand(layer.id);
                  }}
                  className="p-0.5 cursor-pointer shrink-0"
                >
                  {layer.expanded !== false ? (
                    <ChevronDown className="w-3 h-3 opacity-80" />
                  ) : (
                    <ChevronRight className="w-3 h-3 opacity-80" />
                  )}
                </button>
              ) : (
                <span className="w-3 shrink-0" />
              )}

              {/* Layer type icon */}
              {layer.type === 'bone' ? (
                <Bone className="w-3.5 h-3.5 shrink-0 text-teal-400" />
              ) : layer.type === 'group' ? (
                <Folder className="w-3.5 h-3.5 shrink-0 text-amber-400" />
              ) : (
                <VectorSquare className="w-3.5 h-3.5 shrink-0 opacity-75" />
              )}

              <span className="truncate flex-1 font-medium">{layer.name}</span>

              {layer.vectorSettings.noisyOutlines && layer.type === 'vector' && (
                <span
                  className="text-[9px] font-mono-tabular opacity-65 shrink-0"
                  title="Noisy outlines enabled"
                >
                  FX
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer reorder actions */}
      <div
        className="flex items-center justify-between px-2 py-1 border-t text-[10px]"
        style={{
          borderColor: 'var(--moho-border)',
          backgroundColor: 'var(--moho-panel-alt)',
          color: 'var(--moho-text-muted)',
        }}
      >
        <span className="tabular-nums">{layers.length} layers</span>
        <div className="flex items-center gap-1">
          <button
            title="Move Layer Up"
            disabled={!selectedLayerId}
            onClick={() => selectedLayerId && onMoveLayer(selectedLayerId, 'up')}
            className="p-1 rounded hover:bg-white/10 disabled:opacity-35 cursor-pointer"
          >
            <MoveUp className="w-3 h-3" />
          </button>
          <button
            title="Move Layer Down"
            disabled={!selectedLayerId}
            onClick={() => selectedLayerId && onMoveLayer(selectedLayerId, 'down')}
            className="p-1 rounded hover:bg-white/10 disabled:opacity-35 cursor-pointer"
          >
            <MoveDown className="w-3 h-3" />
          </button>
        </div>
      </div>
    </div>
  );
};
