import React, { useState } from 'react';
import { RAINBOW_SWATCHES } from '../data/presets';
import type { ShapeKind, StyleState, UITheme } from '../types/moho';

interface StylePanelProps {
  styleState: StyleState;
  theme: UITheme;
  onChangeStyle: (patch: Partial<StyleState>) => void;
  onApplyToSelectedShape: () => void;
  onOpenVectorProperties: () => void;
}

export const StylePanel: React.FC<StylePanelProps> = ({
  styleState,
  theme,
  onChangeStyle,
  onApplyToSelectedShape,
  onOpenVectorProperties,
}) => {
  const [copied, setCopied] = useState<{ fill: string; stroke: string; strokeWidth: number } | null>(null);
  const [target, setTarget] = useState<'fill' | 'stroke'>('fill');

  const btnStyle: React.CSSProperties = {
    backgroundColor: 'var(--moho-surface)',
    borderColor: 'var(--moho-border-light)',
    color: 'var(--moho-text)',
  };

  return (
    <div
      className="flex flex-col border-b px-2.5 py-2 gap-2 no-select"
      style={{
        backgroundColor: 'var(--moho-panel)',
        borderColor: 'var(--moho-border)',
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold" style={{ color: 'var(--moho-text)' }}>
          Style
        </span>
        <button
          onClick={onOpenVectorProperties}
          className="text-[10px] font-medium px-1.5 py-0.5 rounded border cursor-pointer hover:opacity-90"
          style={{
            backgroundColor: 'var(--moho-accent-soft)',
            borderColor: 'var(--moho-accent)',
            color: theme === 'classic' ? '#0e2d31' : '#a8f8fa',
          }}
        >
          VectorFX
        </button>
      </div>

      {/* Fill & Stroke controls */}
      <div className="grid grid-cols-2 gap-2 text-[11px]">
        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={styleState.fillEnabled}
            onChange={(e) => onChangeStyle({ fillEnabled: e.target.checked })}
            className="accent-teal-400"
          />
          <span style={{ color: 'var(--moho-text)' }}>Fill</span>
          <input
            type="color"
            value={styleState.fill}
            onChange={(e) => {
              setTarget('fill');
              onChangeStyle({ fill: e.target.value, fillEnabled: true });
            }}
            onClick={() => setTarget('fill')}
            className="ml-auto w-7 h-5 rounded-sm border cursor-pointer p-0 bg-transparent"
            style={{
              borderColor: target === 'fill' ? 'var(--moho-accent)' : 'var(--moho-border-light)',
            }}
          />
        </label>

        <label className="flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={styleState.strokeEnabled}
            onChange={(e) => onChangeStyle({ strokeEnabled: e.target.checked })}
            className="accent-teal-400"
          />
          <span style={{ color: 'var(--moho-text)' }}>Stroke</span>
          <input
            type="color"
            value={styleState.stroke}
            onChange={(e) => {
              setTarget('stroke');
              onChangeStyle({ stroke: e.target.value, strokeEnabled: true });
            }}
            onClick={() => setTarget('stroke')}
            className="ml-auto w-7 h-5 rounded-sm border cursor-pointer p-0 bg-transparent"
            style={{
              borderColor: target === 'stroke' ? 'var(--moho-accent)' : 'var(--moho-border-light)',
            }}
          />
        </label>
      </div>

      {/* Stroke width & Draw shape preset */}
      <div className="flex items-center gap-2 text-[11px]">
        <span className="shrink-0" style={{ color: 'var(--moho-text-muted)' }}>
          Width
        </span>
        <input
          type="range"
          min={0.5}
          max={16}
          step={0.5}
          value={styleState.strokeWidth}
          onChange={(e) => onChangeStyle({ strokeWidth: Number(e.target.value) })}
          className="flex-1 accent-teal-400 h-1.5"
        />
        <span className="w-7 text-right font-mono-tabular text-[10px]" style={{ color: 'var(--moho-text)' }}>
          {styleState.strokeWidth}
        </span>
      </div>

      <div className="flex items-center gap-1 text-[10px]">
        {(['oval', 'rect', 'triangle', 'polygon'] as ShapeKind[]).map((kind) => {
          const active = styleState.drawShapeKind === kind;
          return (
            <button
              key={kind}
              onClick={() => onChangeStyle({ drawShapeKind: kind })}
              className="flex-1 py-1 rounded border capitalize cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: active ? 'var(--moho-accent-soft)' : 'var(--moho-input-bg)',
                borderColor: active ? 'var(--moho-accent)' : 'var(--moho-border)',
                color: active
                  ? theme === 'classic'
                    ? '#0e2d31'
                    : '#9ff4f7'
                  : 'var(--moho-text-muted)',
              }}
            >
              {kind === 'polygon' ? 'Hex' : kind}
            </button>
          );
        })}
      </div>

      {/* Rainbow Swatches matrix (matches Screenshot 2!) */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[10px]">
          <span style={{ color: 'var(--moho-text-muted)' }}>Swatches</span>
          <span style={{ color: 'var(--moho-text-muted)' }}>
            Target: {target === 'fill' ? 'Fill' : 'Stroke'}
          </span>
        </div>
        <div
          className="grid grid-cols-8 gap-[1px] p-[2px] rounded-sm border"
          style={{
            backgroundColor: 'var(--moho-panel-alt)',
            borderColor: 'var(--moho-border)',
          }}
        >
          {RAINBOW_SWATCHES.map((hex) => (
            <button
              key={hex}
              title={hex}
              onClick={() => {
                if (target === 'fill') {
                  onChangeStyle({ fill: hex, fillEnabled: true });
                } else {
                  onChangeStyle({ stroke: hex, strokeEnabled: true });
                }
              }}
              className="h-3.5 w-full cursor-pointer hover:scale-110 transition-transform"
              style={{
                backgroundColor: hex,
                outline:
                  (target === 'fill' ? styleState.fill : styleState.stroke).toLowerCase() ===
                  hex.toLowerCase()
                    ? '1.5px solid #ffffff'
                    : 'none',
              }}
            />
          ))}
        </div>
      </div>

      {/* Copy / Paste / Apply / Reset buttons matching Screenshot 2 */}
      <div className="grid grid-cols-4 gap-1">
        <button
          onClick={() =>
            setCopied({
              fill: styleState.fill,
              stroke: styleState.stroke,
              strokeWidth: styleState.strokeWidth,
            })
          }
          className={`py-1 text-[10px] font-medium rounded border cursor-pointer ${theme === 'classic' ? 'classic-bevel' : ''}`}
          style={btnStyle}
        >
          Copy
        </button>
        <button
          onClick={() => {
            if (copied) onChangeStyle({ ...copied });
          }}
          disabled={!copied}
          className={`py-1 text-[10px] font-medium rounded border cursor-pointer disabled:opacity-40 ${theme === 'classic' ? 'classic-bevel' : ''}`}
          style={btnStyle}
        >
          Paste
        </button>
        <button
          onClick={onApplyToSelectedShape}
          className={`py-1 text-[10px] font-medium rounded border cursor-pointer ${theme === 'classic' ? 'classic-bevel' : ''}`}
          style={btnStyle}
        >
          Apply
        </button>
        <button
          onClick={() =>
            onChangeStyle({
              fill: '#4ec4c8',
              fillEnabled: true,
              stroke: '#162024',
              strokeEnabled: true,
              strokeWidth: 3.5,
            })
          }
          className={`py-1 text-[10px] font-medium rounded border cursor-pointer ${theme === 'classic' ? 'classic-bevel' : ''}`}
          style={btnStyle}
        >
          Reset
        </button>
      </div>
    </div>
  );
};
