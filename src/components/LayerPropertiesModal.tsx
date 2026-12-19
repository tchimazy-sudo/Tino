import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { CyclingSettings, Layer, UITheme, VectorSettings } from '../types/moho';
import { subdivideAndDisplace } from '../utils/noise';

interface LayerPropertiesModalProps {
  layer: Layer;
  theme: UITheme;
  initialTab?: 'general' | 'cycling' | 'vectors';
  onApply: (patch: {
    name: string;
    opacity: number;
    visible: boolean;
    vectorSettings: VectorSettings;
    cycling: CyclingSettings;
  }) => void;
  onClose: () => void;
}

export const LayerPropertiesModal: React.FC<LayerPropertiesModalProps> = ({
  layer,
  theme,
  initialTab = 'vectors',
  onApply,
  onClose,
}) => {
  const [tab, setTab] = useState<'general' | 'cycling' | 'vectors'>(initialTab);
  const [name, setName] = useState(layer.name);
  const [opacity, setOpacity] = useState(Math.round(layer.opacity * 100));
  const [visible, setVisible] = useState(layer.visible);
  const [vs, setVs] = useState<VectorSettings>({ ...layer.vectorSettings });
  const [cyc, setCyc] = useState<CyclingSettings>({ ...layer.cycling });
  const previewRef = useRef<HTMLCanvasElement>(null);

  // Live Moho blue circle preview (directly echoing Screenshot 1!)
  useEffect(() => {
    if (tab !== 'vectors') return;
    let raf = 0;
    let tick = 0;

    const draw = () => {
      const canvas = previewRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const r = 56;
      const circlePts = Array.from({ length: 24 }, (_, i) => {
        const ang = (i / 24) * Math.PI * 2;
        return { x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r };
      });

      const displaced =
        vs.noisyOutlines || vs.noisyShapes
          ? subdivideAndDisplace(circlePts, true, vs, 7.2, tick, 0, false)
          : circlePts;

      const fillPoly = vs.noisyShapes ? displaced : circlePts;
      const strokePoly = vs.noisyOutlines ? displaced : circlePts;

      // Iconic blue vector circle from Moho Layer Properties
      ctx.beginPath();
      ctx.moveTo(fillPoly[0].x, fillPoly[0].y);
      for (let i = 1; i < fillPoly.length; i++) ctx.lineTo(fillPoly[i].x, fillPoly[i].y);
      ctx.closePath();
      ctx.fillStyle = '#5f94c6';
      ctx.fill();

      // Main outline
      ctx.beginPath();
      ctx.moveTo(strokePoly[0].x, strokePoly[0].y);
      for (let i = 1; i < strokePoly.length; i++) ctx.lineTo(strokePoly[i].x, strokePoly[i].y);
      ctx.closePath();
      ctx.strokeStyle = '#182430';
      ctx.lineWidth = vs.scaleCompensation ? 1.8 : 1.4;
      ctx.stroke();

      // Extra lines
      const extras = Math.min(5, Math.max(0, vs.extraLines));
      for (let e = 1; e <= extras; e++) {
        const ep = subdivideAndDisplace(circlePts, true, vs, 7.2, tick, e, true);
        ctx.beginPath();
        ctx.moveTo(ep[0].x, ep[0].y);
        for (let i = 1; i < ep.length; i++) ctx.lineTo(ep[i].x, ep[i].y);
        ctx.closePath();
        ctx.strokeStyle = 'rgba(24,36,48,0.65)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      if (vs.animatedNoise) {
        tick += 1;
        raf = window.setTimeout(() => {
          raf = requestAnimationFrame(draw);
        }, 90) as unknown as number;
      }
    };

    draw();
    return () => {
      clearTimeout(raf);
      cancelAnimationFrame(raf);
    };
  }, [tab, vs]);

  const inputStyle: React.CSSProperties = {
    backgroundColor: 'var(--moho-input-bg)',
    borderColor: 'var(--moho-border)',
    color: 'var(--moho-text)',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[440px] rounded-[4px] border shadow-2xl overflow-hidden animate-panel-in ${
          theme === 'classic' ? 'classic-bevel' : ''
        }`}
        style={{
          backgroundColor: 'var(--moho-panel)',
          borderColor: 'var(--moho-border-dark)',
          color: 'var(--moho-text)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title Bar */}
        <div
          className="flex items-center justify-between px-3 py-1.5 text-[12px] font-semibold"
          style={{
            background:
              theme === 'classic'
                ? 'linear-gradient(90deg, #1b2a78 0%, #4e62ad 100%)'
                : 'var(--moho-panel-alt)',
            color: '#f2f4f8',
          }}
        >
          <span>Layer Properties</span>
          <button
            onClick={onClose}
            aria-label="Close"
            className="p-0.5 rounded hover:bg-white/20 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Folder Tabs (General | Cycling | Vectors) */}
        <div
          className="flex items-end gap-1 px-3 pt-2.5 border-b"
          style={{ borderColor: 'var(--moho-border)' }}
        >
          {(['general', 'cycling', 'vectors'] as const).map((t) => {
            const active = tab === t;
            return (
              <button
                key={t}
                onClick={() => setTab(t)}
                className="px-3 py-1 text-[11px] font-medium capitalize rounded-t-[4px] border border-b-0 cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--moho-surface)' : 'var(--moho-panel-alt)',
                  borderColor: 'var(--moho-border)',
                  color: active ? 'var(--moho-text)' : 'var(--moho-text-muted)',
                  marginBottom: active ? '-1px' : '0px',
                }}
              >
                {t}
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="p-4" style={{ backgroundColor: 'var(--moho-surface)' }}>
          {tab === 'general' && (
            <div className="flex flex-col gap-3 text-[12px]">
              <label className="flex flex-col gap-1">
                <span className="font-medium">Layer Name</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="px-2 py-1.5 rounded-[2px] border outline-none text-[12px]"
                  style={inputStyle}
                />
              </label>

              <label className="flex items-center justify-between gap-3">
                <span className="font-medium">Opacity</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  className="flex-1 accent-teal-500"
                />
                <span className="w-10 text-right font-mono-tabular text-[11px]">{opacity}%</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={visible}
                  onChange={(e) => setVisible(e.target.checked)}
                  className="accent-teal-500"
                />
                <span>Visible in viewport and export</span>
              </label>

              <div
                className="text-[11px] pt-2 border-t"
                style={{
                  borderColor: 'var(--moho-border)',
                  color: 'var(--moho-text-muted)',
                }}
              >
                Type: <span className="capitalize font-medium">{layer.type}</span> · Shapes:{' '}
                <span className="font-mono-tabular">{layer.shapes.length}</span>
              </div>
            </div>
          )}

          {tab === 'cycling' && (
            <div className="flex flex-col gap-3 text-[12px]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cyc.enabled}
                  onChange={(e) => setCyc({ ...cyc, enabled: e.target.checked })}
                  className="accent-teal-500"
                />
                <span className="font-medium">Enable animation cycling</span>
              </label>

              <div className="flex flex-col gap-1">
                <span className="text-[11px]" style={{ color: 'var(--moho-text-muted)' }}>
                  Cycle mode
                </span>
                <select
                  value={cyc.mode}
                  onChange={(e) =>
                    setCyc({ ...cyc, mode: e.target.value as CyclingSettings['mode'] })
                  }
                  disabled={!cyc.enabled}
                  className="px-2 py-1.5 rounded-[2px] border outline-none text-[12px] disabled:opacity-50"
                  style={inputStyle}
                >
                  <option value="loop">Loop</option>
                  <option value="ping-pong">Ping-Pong</option>
                  <option value="once">Once</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px]" style={{ color: 'var(--moho-text-muted)' }}>
                    Start frame
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={cyc.endFrame}
                    value={cyc.startFrame}
                    disabled={!cyc.enabled}
                    onChange={(e) => setCyc({ ...cyc, startFrame: Number(e.target.value) || 0 })}
                    className="px-2 py-1 font-mono-tabular rounded-[2px] border disabled:opacity-50"
                    style={inputStyle}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px]" style={{ color: 'var(--moho-text-muted)' }}>
                    End frame
                  </span>
                  <input
                    type="number"
                    min={cyc.startFrame + 1}
                    max={240}
                    value={cyc.endFrame}
                    disabled={!cyc.enabled}
                    onChange={(e) => setCyc({ ...cyc, endFrame: Number(e.target.value) || 96 })}
                    className="px-2 py-1 font-mono-tabular rounded-[2px] border disabled:opacity-50"
                    style={inputStyle}
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'vectors' && (
            <fieldset
              className="border rounded-[2px] p-3"
              style={{ borderColor: 'var(--moho-border)' }}
            >
              <legend className="px-1.5 text-[11px] font-semibold">Vector Settings</legend>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_164px] gap-4 items-center">
                {/* Checkboxes & Numeric inputs matching Screenshot 1 */}
                <div className="flex flex-col gap-2 text-[11px]">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vs.scaleCompensation}
                      onChange={(e) => setVs({ ...vs, scaleCompensation: e.target.checked })}
                      className="accent-[#6b2436]"
                    />
                    <span>Scale compensation</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vs.noisyOutlines}
                      onChange={(e) => setVs({ ...vs, noisyOutlines: e.target.checked })}
                      className="accent-[#6b2436]"
                    />
                    <span>Noisy outlines</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vs.noisyShapes}
                      onChange={(e) => setVs({ ...vs, noisyShapes: e.target.checked })}
                      className="accent-[#6b2436]"
                    />
                    <span>Noisy shapes</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={vs.animatedNoise}
                      onChange={(e) => setVs({ ...vs, animatedNoise: e.target.checked })}
                      className="accent-[#6b2436]"
                    />
                    <span>Animated noise</span>
                  </label>

                  <div className="grid grid-cols-[1fr_56px] items-center gap-2 pt-1">
                    <span>Offset (pixels)</span>
                    <input
                      type="number"
                      min={0}
                      max={28}
                      value={vs.offsetPixels}
                      onChange={(e) =>
                        setVs({ ...vs, offsetPixels: Math.max(0, Math.min(28, Number(e.target.value) || 0)) })
                      }
                      className="px-1.5 py-0.5 font-mono-tabular text-[11px] rounded-[2px] border outline-none"
                      style={inputStyle}
                    />
                  </div>
                  <div className="grid grid-cols-[1fr_56px] items-center gap-2">
                    <span>Scale (pixels)</span>
                    <input
                      type="number"
                      min={6}
                      max={80}
                      value={vs.scalePixels}
                      onChange={(e) =>
                        setVs({ ...vs, scalePixels: Math.max(6, Math.min(80, Number(e.target.value) || 32)) })
                      }
                      className="px-1.5 py-0.5 font-mono-tabular text-[11px] rounded-[2px] border outline-none"
                      style={inputStyle}
                    />
                  </div>
                  <div className="grid grid-cols-[1fr_56px] items-center gap-2">
                    <span>Extra lines</span>
                    <input
                      type="number"
                      min={0}
                      max={5}
                      value={vs.extraLines}
                      onChange={(e) =>
                        setVs({ ...vs, extraLines: Math.max(0, Math.min(5, Number(e.target.value) || 0)) })
                      }
                      className="px-1.5 py-0.5 font-mono-tabular text-[11px] rounded-[2px] border outline-none"
                      style={inputStyle}
                    />
                  </div>
                </div>

                {/* Live Preview Box */}
                <div
                  className="border rounded-[2px] overflow-hidden flex items-center justify-center bg-white mx-auto"
                  style={{ borderColor: 'var(--moho-border)' }}
                >
                  <canvas ref={previewRef} width={160} height={160} className="block" />
                </div>
              </div>
            </fieldset>
          )}
        </div>

        {/* Footer OK / Cancel matching Screenshot 1 */}
        <div
          className="flex items-center justify-end gap-2 px-4 py-2.5 border-t"
          style={{
            backgroundColor: 'var(--moho-panel)',
            borderColor: 'var(--moho-border)',
          }}
        >
          <button
            onClick={() =>
              onApply({
                name: name.trim() || layer.name,
                opacity: Math.max(0, Math.min(1, opacity / 100)),
                visible,
                vectorSettings: vs,
                cycling: cyc,
              })
            }
            className={`min-w-[68px] px-3 py-1 text-[11px] font-semibold rounded-[3px] border cursor-pointer ${
              theme === 'classic' ? 'classic-bevel' : ''
            }`}
            style={{
              backgroundColor: theme === 'classic' ? 'var(--moho-surface)' : 'var(--moho-accent)',
              borderColor: theme === 'classic' ? '#141414' : 'var(--moho-accent)',
              color: theme === 'classic' ? '#141414' : '#0b181a',
            }}
          >
            OK
          </button>
          <button
            onClick={onClose}
            className={`min-w-[68px] px-3 py-1 text-[11px] font-medium rounded-[3px] border cursor-pointer ${
              theme === 'classic' ? 'classic-bevel' : ''
            }`}
            style={{
              backgroundColor: 'var(--moho-surface)',
              borderColor: 'var(--moho-border)',
              color: 'var(--moho-text)',
            }}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
