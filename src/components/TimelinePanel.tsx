import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Diamond,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
} from 'lucide-react';
import type { BonePoseKeyframe, Layer, UITheme } from '../types/moho';

interface TimelinePanelProps {
  theme: UITheme;
  currentFrame: number;
  totalFrames: number;
  fps: number;
  isPlaying: boolean;
  loop: boolean;
  onionSkin: boolean;
  selectedLayerOnly: boolean;
  selectedLayer: Layer | undefined;
  boneKeyframes: BonePoseKeyframe[];
  onSetFrame: (frame: number) => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onToggleLoop: () => void;
  onToggleOnion: () => void;
  onToggleSelectedOnly: () => void;
  onSetFps: (fps: number) => void;
  onAddKeyframe: () => void;
  onDeleteKeyframe: () => void;
}

export const TimelinePanel: React.FC<TimelinePanelProps> = ({
  theme,
  currentFrame,
  totalFrames,
  fps,
  isPlaying,
  loop,
  onionSkin,
  selectedLayerOnly,
  selectedLayer,
  boneKeyframes,
  onSetFrame,
  onTogglePlay,
  onStop,
  onToggleLoop,
  onToggleOnion,
  onToggleSelectedOnly,
  onSetFps,
  onAddKeyframe,
  onDeleteKeyframe,
}) => {
  const [pxPerFrame, setPxPerFrame] = useState(11);
  const trackRef = useRef<HTMLDivElement>(null);
  const scrubbingRef = useRef(false);

  const keyFramesSet = new Set(boneKeyframes.map((k) => k.frame));
  const hasKeyAtCurrent = keyFramesSet.has(currentFrame);

  const updateFrameFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left + el.scrollLeft;
    const f = Math.max(0, Math.min(totalFrames, Math.round(relX / pxPerFrame)));
    onSetFrame(f);
  };

  const trackWidth = Math.max(600, (totalFrames + 8) * pxPerFrame);
  const rulerTicks: number[] = [];
  const step = pxPerFrame < 9 ? 12 : 6;
  for (let f = 0; f <= totalFrames; f += step) rulerTicks.push(f);

  const ctrlBtnClass = `h-6 w-6 flex items-center justify-center rounded-[3px] border cursor-pointer transition-colors shrink-0 ${
    theme === 'classic' ? 'classic-bevel' : ''
  }`;
  const ctrlBtnStyle: React.CSSProperties = {
    backgroundColor: 'var(--moho-surface)',
    borderColor: 'var(--moho-border)',
    color: 'var(--moho-text)',
  };

  const channels = selectedLayerOnly && selectedLayer
    ? [
        { id: 'angle', label: `${selectedLayer.name} · Angle`, active: true },
        { id: 'pos', label: `${selectedLayer.name} · Pos`, active: false },
      ]
    : [
        { id: 'bone_angle', label: 'Bone Angle', active: true },
        { id: 'bone_ik', label: 'IK Pose', active: true },
        { id: 'layer_tx', label: selectedLayer?.name ?? 'Active Layer', active: false },
      ];

  return (
    <section
      className="flex flex-col border-t shrink-0 no-select"
      style={{
        backgroundColor: 'var(--moho-timeline-bg)',
        borderColor: 'var(--moho-border)',
      }}
    >
      {/* Timeline header / transport bar matching Screenshot 1 & 2 */}
      <div
        className="flex items-center gap-1.5 px-2 py-1 border-b overflow-x-auto moho-scroll"
        style={{
          backgroundColor: 'var(--moho-panel)',
          borderColor: 'var(--moho-border)',
        }}
      >
        <div className="flex items-center gap-1 shrink-0">
          <button
            title="First Frame"
            onClick={() => onSetFrame(0)}
            className={ctrlBtnClass}
            style={ctrlBtnStyle}
          >
            <SkipBack className="w-3 h-3" />
          </button>
          <button
            title="Previous Frame"
            onClick={() => onSetFrame(Math.max(0, currentFrame - 1))}
            className={ctrlBtnClass}
            style={ctrlBtnStyle}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            title="Stop"
            onClick={onStop}
            className={ctrlBtnClass}
            style={ctrlBtnStyle}
          >
            <Square className="w-2.5 h-2.5 fill-current" />
          </button>
          <button
            title={isPlaying ? 'Pause' : 'Play'}
            onClick={onTogglePlay}
            className={ctrlBtnClass}
            style={{
              ...ctrlBtnStyle,
              backgroundColor: isPlaying ? 'var(--moho-accent-soft)' : 'var(--moho-surface)',
              borderColor: isPlaying ? 'var(--moho-accent)' : 'var(--moho-border)',
              color: isPlaying && theme === 'dark' ? '#9ff4f7' : 'var(--moho-text)',
            }}
          >
            {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
          </button>
          <button
            title="Next Frame"
            onClick={() => onSetFrame(Math.min(totalFrames, currentFrame + 1))}
            className={ctrlBtnClass}
            style={ctrlBtnStyle}
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            title="Last Frame"
            onClick={() => onSetFrame(totalFrames)}
            className={ctrlBtnClass}
            style={ctrlBtnStyle}
          >
            <SkipForward className="w-3 h-3" />
          </button>
          <button
            title="Loop Playback"
            onClick={onToggleLoop}
            className={ctrlBtnClass}
            style={{
              ...ctrlBtnStyle,
              backgroundColor: loop ? 'var(--moho-accent-soft)' : 'var(--moho-surface)',
              borderColor: loop ? 'var(--moho-accent)' : 'var(--moho-border)',
            }}
          >
            <Repeat className="w-3 h-3" />
          </button>
        </div>

        {/* Frame readout */}
        <div className="flex items-center gap-1 ml-1 shrink-0 text-[11px]">
          <span style={{ color: 'var(--moho-text-muted)' }}>Frame</span>
          <input
            type="number"
            min={0}
            max={totalFrames}
            value={currentFrame}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (!Number.isNaN(v)) onSetFrame(Math.max(0, Math.min(totalFrames, Math.round(v))));
            }}
            className="w-12 px-1.5 py-0.5 text-[11px] font-mono-tabular rounded-[2px] border text-center outline-none"
            style={{
              backgroundColor: 'var(--moho-input-bg)',
              borderColor: 'var(--moho-border)',
              color: 'var(--moho-text)',
            }}
          />
          <span className="font-mono-tabular text-[10px]" style={{ color: 'var(--moho-text-muted)' }}>
            / {totalFrames}
          </span>
        </div>

        {/* FPS */}
        <select
          value={fps}
          onChange={(e) => onSetFps(Number(e.target.value))}
          title="Frames per second"
          className="text-[10px] font-mono-tabular px-1 py-0.5 rounded-[2px] border outline-none shrink-0"
          style={{
            backgroundColor: 'var(--moho-input-bg)',
            borderColor: 'var(--moho-border)',
            color: 'var(--moho-text)',
          }}
        >
          <option value={12}>12 fps</option>
          <option value={24}>24 fps</option>
          <option value={30}>30 fps</option>
        </select>

        {/* Checkboxes matching Screenshot 1 */}
        <label className="flex items-center gap-1 text-[10px] ml-1 shrink-0 cursor-pointer whitespace-nowrap">
          <input
            type="checkbox"
            checked={onionSkin}
            onChange={onToggleOnion}
            className="accent-teal-400"
          />
          <span style={{ color: 'var(--moho-text)' }}>Rel. onions</span>
        </label>

        <label className="hidden sm:flex items-center gap-1 text-[10px] shrink-0 cursor-pointer whitespace-nowrap">
          <input
            type="checkbox"
            checked={selectedLayerOnly}
            onChange={onToggleSelectedOnly}
            className="accent-teal-400"
          />
          <span style={{ color: 'var(--moho-text)' }}>Sel. layer only</span>
        </label>

        {/* Keyframe & zoom controls */}
        <div className="flex items-center gap-1 ml-auto shrink-0">
          <button
            onClick={onAddKeyframe}
            className={`px-2 py-0.5 text-[10px] font-medium rounded-[3px] border flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              theme === 'classic' ? 'classic-bevel' : ''
            }`}
            style={{
              backgroundColor: 'var(--moho-accent-soft)',
              borderColor: 'var(--moho-accent)',
              color: theme === 'classic' ? '#0d2b2e' : '#9ff4f7',
            }}
          >
            <Diamond className="w-2.5 h-2.5 fill-current" />
            Key
          </button>
          <button
            onClick={onDeleteKeyframe}
            disabled={!hasKeyAtCurrent || boneKeyframes.length <= 1}
            title="Delete keyframe at current frame"
            className="p-1 rounded-[3px] border disabled:opacity-35 cursor-pointer"
            style={ctrlBtnStyle}
          >
            <Trash2 className="w-3 h-3" />
          </button>
          <div className="hidden md:flex items-center gap-0.5 ml-1">
            <button
              onClick={() => setPxPerFrame((p) => Math.max(6, p - 2))}
              className="px-1.5 py-0.5 text-[10px] border rounded-[2px] cursor-pointer"
              style={ctrlBtnStyle}
            >
              -
            </button>
            <button
              onClick={() => setPxPerFrame((p) => Math.min(22, p + 2))}
              className="px-1.5 py-0.5 text-[10px] border rounded-[2px] cursor-pointer"
              style={ctrlBtnStyle}
            >
              +
            </button>
          </div>
        </div>
      </div>

      {/* Track Labels + Scrubbable Ruler & Channels */}
      <div className="flex h-[96px] min-h-[96px] overflow-hidden">
        {/* Left channel labels */}
        <div
          className="w-[104px] sm:w-[126px] shrink-0 border-r flex flex-col"
          style={{
            backgroundColor: 'var(--moho-panel)',
            borderColor: 'var(--moho-border)',
          }}
        >
          <div
            className="h-[24px] px-2 flex items-center text-[10px] font-semibold border-b shrink-0"
            style={{
              backgroundColor: 'var(--moho-ruler-bg)',
              borderColor: 'var(--moho-border)',
              color: 'var(--moho-text-muted)',
            }}
          >
            Channels
          </div>
          <div className="flex-1 flex flex-col justify-around py-0.5">
            {channels.map((ch) => (
              <div
                key={ch.id}
                className="px-2 text-[10px] truncate leading-none"
                style={{ color: 'var(--moho-text-muted)' }}
              >
                {ch.label}
              </div>
            ))}
          </div>
        </div>

        {/* Scrollable ruler + keyframe grid */}
        <div
          ref={trackRef}
          className="flex-1 overflow-x-auto overflow-y-hidden moho-scroll relative touch-pan-x"
          style={{ backgroundColor: 'var(--moho-timeline-bg)' }}
        >
          <div
            className="relative h-full"
            style={{ width: `${trackWidth}px` }}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              scrubbingRef.current = true;
              updateFrameFromClientX(e.clientX);
            }}
            onPointerMove={(e) => {
              if (!scrubbingRef.current) return;
              updateFrameFromClientX(e.clientX);
            }}
            onPointerUp={() => {
              scrubbingRef.current = false;
            }}
            onPointerCancel={() => {
              scrubbingRef.current = false;
            }}
          >
            {/* Frame ruler */}
            <div
              className="h-[24px] relative border-b"
              style={{
                backgroundColor: 'var(--moho-ruler-bg)',
                borderColor: 'var(--moho-border)',
              }}
            >
              {rulerTicks.map((f) => (
                <div
                  key={f}
                  className="absolute top-0 bottom-0 flex flex-col justify-between"
                  style={{ left: `${f * pxPerFrame}px` }}
                >
                  <span
                    className="text-[9px] font-mono-tabular pl-1 leading-tight"
                    style={{ color: 'var(--moho-text-muted)' }}
                  >
                    {f}
                  </span>
                  <div
                    className="w-px h-1.5"
                    style={{ backgroundColor: 'var(--moho-border-light)' }}
                  />
                </div>
              ))}
            </div>

            {/* Channel rows & grid lines */}
            <div className="relative flex flex-col justify-around h-[72px] py-0.5">
              {/* Vertical tick grid */}
              {rulerTicks.map((f) => (
                <div
                  key={`g-${f}`}
                  className="absolute top-0 bottom-0 w-px pointer-events-none"
                  style={{
                    left: `${f * pxPerFrame}px`,
                    backgroundColor:
                      theme === 'classic' ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)',
                  }}
                />
              ))}

              {channels.map((ch) => (
                <div
                  key={ch.id}
                  className="relative h-5 flex items-center"
                  style={{
                    borderBottom:
                      theme === 'classic'
                        ? '1px solid rgba(47,125,134,0.22)'
                        : '1px solid rgba(255,255,255,0.05)',
                  }}
                >
                  {ch.active &&
                    boneKeyframes.map((kf) => {
                      const isCur = kf.frame === currentFrame;
                      return (
                        <button
                          key={`${ch.id}-${kf.frame}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSetFrame(kf.frame);
                          }}
                          title={`Keyframe at frame ${kf.frame}`}
                          className="absolute -translate-x-1/2 w-2.5 h-2.5 rotate-45 cursor-pointer transition-transform hover:scale-125"
                          style={{
                            left: `${kf.frame * pxPerFrame}px`,
                            backgroundColor: isCur
                              ? theme === 'classic'
                                ? '#e03131'
                                : '#ff6b9d'
                              : theme === 'classic'
                                ? '#457b9d'
                                : '#5ce1e6',
                            border: '1px solid rgba(0,0,0,0.4)',
                          }}
                        />
                      );
                    })}
                </div>
              ))}
            </div>

            {/* Playhead scrubber */}
            <div
              className="absolute top-0 bottom-0 w-[2px] pointer-events-none z-10"
              style={{
                left: `${currentFrame * pxPerFrame}px`,
                backgroundColor: 'var(--moho-playhead)',
              }}
            >
              <div
                className="w-2.5 h-2.5 -ml-[4px] rounded-b-sm"
                style={{ backgroundColor: 'var(--moho-playhead)' }}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
