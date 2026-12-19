import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasStage, type CanvasStageHandle } from './components/CanvasStage';
import { ExportModal } from './components/ExportModal';
import { LayerPropertiesModal } from './components/LayerPropertiesModal';
import { LayersPanel } from './components/LayersPanel';
import { OfflineIndicator } from './components/PWAInstallButton';
import { StylePanel } from './components/StylePanel';
import { TimelinePanel } from './components/TimelinePanel';
import { ToolDock } from './components/ToolDock';
import { TopMenuBar } from './components/TopMenuBar';
import {
  createBlankProject,
  createClassicProject,
  createDragonProject,
  DEFAULT_CYCLING,
  DEFAULT_VECTOR_SETTINGS,
} from './data/presets';
import type {
  Bone,
  CyclingSettings,
  Layer,
  ProjectData,
  SceneId,
  StyleState,
  ToolId,
  UITheme,
  Vec2,
  VectorSettings,
  VectorShape,
} from './types/moho';
import { evaluateBonePose } from './utils/bones';

const STORAGE_KEY = 'moho-studio-state-v1';

function buildPreset(scene: SceneId): ProjectData {
  if (scene === 'classic') return createClassicProject();
  if (scene === 'blank') return createBlankProject();
  return createDragonProject();
}

export default function App() {
  const [sceneId, setSceneId] = useState<SceneId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.sceneId) return parsed.sceneId as SceneId;
      }
    } catch {
      // ignore storage errors
    }
    return 'dragon';
  });

  const [theme, setTheme] = useState<UITheme>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.theme === 'classic' || parsed.theme === 'dark') return parsed.theme;
      }
    } catch {
      // ignore
    }
    return 'dark';
  });

  const [project, setProject] = useState<ProjectData>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.project?.layers && parsed.project?.bones) {
          return parsed.project as ProjectData;
        }
      }
    } catch {
      // ignore
    }
    return createDragonProject();
  });

  const [history, setHistory] = useState<ProjectData[]>([]);
  const [future, setFuture] = useState<ProjectData[]>([]);

  const [activeTool, setActiveTool] = useState<ToolId>('manipulate-bone');
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    () => project.layers.find((l) => l.type === 'vector')?.id ?? project.layers[0]?.id ?? null
  );
  const [selectedBoneId, setSelectedBoneId] = useState<string | null>(
    () => project.bones[project.bones.length - 1]?.id ?? null
  );
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);

  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [showBones, setShowBones] = useState(true);
  const [showGrid, setShowGrid] = useState(false);
  const [gridSize, setGridSize] = useState(32);
  const [onionSkin, setOnionSkin] = useState(false);
  const [selectedLayerOnly, setSelectedLayerOnly] = useState(false);

  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [rightPanelOpen, setRightPanelOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  const [propertiesOpen, setPropertiesOpen] = useState(false);
  const [propertiesTab, setPropertiesTab] = useState<'general' | 'cycling' | 'vectors'>('vectors');
  const [exportOpen, setExportOpen] = useState(false);
  const [statusHint, setStatusHint] = useState(
    'Manipulate a group of bones (using inverse kinematics)'
  );

  const [styleState, setStyleState] = useState<StyleState>({
    fill: '#1e9a7b',
    fillEnabled: true,
    stroke: '#155c50',
    strokeEnabled: true,
    strokeWidth: 3.5,
    drawShapeKind: 'oval',
    autoWeld: true,
  });

  const stageRef = useRef<CanvasStageHandle>(null);

  // Sync dark class & Android status bar theme-color
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#1e2024' : '#d4d4d4');
  }, [theme]);

  // Track screen width for Android portrait vs landscape layout
  useEffect(() => {
    const onResize = () => {
      const compact = window.innerWidth < 768;
      setIsCompact(compact);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Persist project + UI theme locally
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ sceneId, theme, project }));
    } catch {
      // ignore quota errors
    }
  }, [sceneId, theme, project]);

  // Smooth animation playback loop
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let lastTime = performance.now();
    const frameInterval = 1000 / Math.max(1, project.fps);
    let acc = 0;

    const tick = (now: number) => {
      const dt = now - lastTime;
      lastTime = now;
      acc += dt;
      if (acc >= frameInterval) {
        const steps = Math.floor(acc / frameInterval);
        acc -= steps * frameInterval;
        setCurrentFrame((prev) => {
          const next = prev + steps;
          if (next > project.totalFrames) {
            if (loop) return 0;
            setIsPlaying(false);
            return project.totalFrames;
          }
          return next;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, project.fps, project.totalFrames, loop]);

  const commitProject = useCallback(
    (updater: (prev: ProjectData) => ProjectData, pushHistory = true) => {
      setProject((prev) => {
        if (pushHistory) {
          setHistory((h) => [...h.slice(-29), prev]);
          setFuture([]);
        }
        return updater(prev);
      });
    },
    []
  );

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (!h.length) return h;
      const prev = h[h.length - 1];
      setFuture((f) => [project, ...f.slice(0, 29)]);
      setProject(prev);
      return h.slice(0, -1);
    });
  }, [project]);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (!f.length) return f;
      const next = f[0];
      setHistory((h) => [...h.slice(-29), project]);
      setProject(next);
      return f.slice(1);
    });
  }, [project]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.code === 'ArrowRight') {
        setCurrentFrame((f) => Math.min(project.totalFrames, f + 1));
      } else if (e.code === 'ArrowLeft') {
        setCurrentFrame((f) => Math.max(0, f - 1));
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [project.totalFrames, handleUndo, handleRedo]);

  const selectedLayer = useMemo(
    () => project.layers.find((l) => l.id === selectedLayerId) ?? project.layers[0],
    [project.layers, selectedLayerId]
  );

  const handleSelectScene = (scene: SceneId) => {
    setIsPlaying(false);
    const next = buildPreset(scene);
    setSceneId(scene);
    setProject(next);
    setHistory([]);
    setFuture([]);
    setCurrentFrame(0);
    setSelectedLayerId(next.layers.find((l) => l.type === 'vector')?.id ?? next.layers[0]?.id ?? null);
    setSelectedBoneId(next.bones[next.bones.length - 1]?.id ?? null);
    setSelectedShapeId(null);
    if (scene === 'classic') {
      setTheme('classic');
      setStatusHint('Classic Forest scene loaded · Try Layer Properties > Vectors');
    } else if (scene === 'dragon') {
      setTheme('dark');
      setStatusHint('Dragon Rig loaded · Drag bones with IK or press Play');
    } else {
      setStatusHint('Blank scene created · Pick Draw Shape or Freehand to sketch');
    }
    requestAnimationFrame(() => stageRef.current?.resetView());
  };

  const handleUpdateBonePose = useCallback(
    (angles: Record<string, number>, rootOffsets: Record<string, Vec2>, commit: boolean) => {
      commitProject((prev) => {
        const idx = prev.boneKeyframes.findIndex((k) => k.frame === currentFrame);
        const nextKfs = [...prev.boneKeyframes];
        const entry = {
          frame: currentFrame,
          angles: { ...angles },
          rootOffsets: { ...rootOffsets },
        };
        if (idx >= 0) nextKfs[idx] = entry;
        else nextKfs.push(entry);
        nextKfs.sort((a, b) => a.frame - b.frame);
        return { ...prev, boneKeyframes: nextKfs };
      }, commit);
    },
    [commitProject, currentFrame]
  );

  const handleUpdateBoneStrength = useCallback(
    (boneId: string, strength: number) => {
      commitProject(
        (prev) => ({
          ...prev,
          bones: prev.bones.map((b) => (b.id === boneId ? { ...b, strength } : b)),
        }),
        false
      );
    },
    [commitProject]
  );

  const handleAddBone = useCallback(
    (bone: Bone) => {
      commitProject((prev) => ({
        ...prev,
        bones: [...prev.bones, bone],
      }));
    },
    [commitProject]
  );

  const handleUpdatePoint = useCallback(
    (layerId: string, shapeId: string, pointId: string, pos: Vec2, commit: boolean) => {
      commitProject(
        (prev) => ({
          ...prev,
          layers: prev.layers.map((l) =>
            l.id !== layerId
              ? l
              : {
                  ...l,
                  shapes: l.shapes.map((s) =>
                    s.id !== shapeId
                      ? s
                      : {
                          ...s,
                          points: s.points.map((p) =>
                            p.id === pointId ? { ...p, x: pos.x, y: pos.y } : p
                          ),
                        }
                  ),
                }
          ),
        }),
        commit
      );
    },
    [commitProject]
  );

  const handleAddShape = useCallback(
    (layerId: string, shape: VectorShape) => {
      commitProject((prev) => ({
        ...prev,
        layers: prev.layers.map((l) =>
          l.id === layerId ? { ...l, shapes: [...l.shapes, shape] } : l
        ),
      }));
    },
    [commitProject]
  );

  const handleUpdateShape = useCallback(
    (layerId: string, shapeId: string, updater: (s: VectorShape) => VectorShape) => {
      commitProject((prev) => ({
        ...prev,
        layers: prev.layers.map((l) =>
          l.id !== layerId
            ? l
            : { ...l, shapes: l.shapes.map((s) => (s.id === shapeId ? updater(s) : s)) }
        ),
      }));
    },
    [commitProject]
  );

  const handleDeleteShape = useCallback(
    (layerId: string, shapeId: string) => {
      commitProject((prev) => ({
        ...prev,
        layers: prev.layers.map((l) =>
          l.id !== layerId ? l : { ...l, shapes: l.shapes.filter((s) => s.id !== shapeId) }
        ),
      }));
      if (selectedShapeId === shapeId) setSelectedShapeId(null);
    },
    [commitProject, selectedShapeId]
  );

  const handleUpdateLayerTransform = useCallback(
    (layerId: string, patch: Partial<Pick<Layer, 'tx' | 'ty' | 'scale' | 'rotation'>>) => {
      commitProject(
        (prev) => ({
          ...prev,
          layers: prev.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
        }),
        false
      );
    },
    [commitProject]
  );

  const handleAddLayer = (type: 'vector' | 'bone') => {
    const newId = `lay_${Date.now()}`;
    const boneParent =
      type === 'vector' ? project.layers.find((l) => l.type === 'bone')?.id ?? null : null;
    const newLayer: Layer = {
      id: newId,
      name:
        type === 'bone'
          ? `Bone Rig ${project.layers.filter((l) => l.type === 'bone').length + 1}`
          : `Vector ${project.layers.filter((l) => l.type === 'vector').length + 1}`,
      type,
      parentId: boneParent,
      visible: true,
      expanded: true,
      opacity: 1,
      tx: 0,
      ty: 0,
      scale: 1,
      rotation: 0,
      shapes: [],
      vectorSettings: { ...DEFAULT_VECTOR_SETTINGS },
      cycling: { ...DEFAULT_CYCLING },
    };
    commitProject((prev) => ({
      ...prev,
      layers: [newLayer, ...prev.layers],
    }));
    setSelectedLayerId(newId);
    setStatusHint(`Added ${newLayer.name}`);
  };

  const handleDuplicateLayer = (id: string) => {
    const src = project.layers.find((l) => l.id === id);
    if (!src) return;
    const copyId = `lay_${Date.now()}`;
    const copy: Layer = {
      ...src,
      id: copyId,
      name: `${src.name} Copy`,
      shapes: src.shapes.map((s, si) => ({
        ...s,
        id: `${s.id}_c${si}_${Date.now()}`,
        points: s.points.map((p) => ({ ...p })),
      })),
      vectorSettings: { ...src.vectorSettings },
      cycling: { ...src.cycling },
    };
    commitProject((prev) => {
      const idx = prev.layers.findIndex((l) => l.id === id);
      const next = [...prev.layers];
      next.splice(idx, 0, copy);
      return { ...prev, layers: next };
    });
    setSelectedLayerId(copyId);
  };

  const handleDeleteLayer = (id: string) => {
    if (project.layers.length <= 1) return;
    commitProject((prev) => ({
      ...prev,
      layers: prev.layers.filter((l) => l.id !== id && l.parentId !== id),
    }));
    setSelectedLayerId(project.layers.find((l) => l.id !== id)?.id ?? null);
  };

  const handleMoveLayer = (id: string, dir: 'up' | 'down') => {
    commitProject((prev) => {
      const idx = prev.layers.findIndex((l) => l.id === id);
      if (idx < 0) return prev;
      const target = dir === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.layers.length) return prev;
      const next = [...prev.layers];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...prev, layers: next };
    });
  };

  const handleApplyLayerProperties = (patch: {
    name: string;
    opacity: number;
    visible: boolean;
    vectorSettings: VectorSettings;
    cycling: CyclingSettings;
  }) => {
    if (!selectedLayer) return;
    commitProject((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (l.id === selectedLayer.id ? { ...l, ...patch } : l)),
    }));
    setPropertiesOpen(false);
    setStatusHint(`Updated properties for ${patch.name}`);
  };

  const handleApplyStyleToSelectedShape = () => {
    if (!selectedLayer || !selectedShapeId) {
      setStatusHint('Select a shape with Select Shape or tap it with Paint Bucket');
      return;
    }
    handleUpdateShape(selectedLayer.id, selectedShapeId, (s) => ({
      ...s,
      fill: styleState.fill,
      fillGradientEnd: undefined,
      fillEnabled: styleState.fillEnabled,
      stroke: styleState.stroke,
      strokeEnabled: styleState.strokeEnabled,
      strokeWidth: styleState.strokeWidth,
    }));
    setStatusHint('Applied active style to selected shape');
  };

  const handleAddKeyframe = () => {
    const pose = evaluateBonePose(currentFrame, project.bones, project.boneKeyframes);
    handleUpdateBonePose(pose.angles, pose.rootOffsets, true);
    setStatusHint(`Added keyframe at frame ${currentFrame}`);
  };

  const handleDeleteKeyframe = () => {
    commitProject((prev) => ({
      ...prev,
      boneKeyframes: prev.boneKeyframes.filter((k) => k.frame !== currentFrame),
    }));
    setStatusHint(`Removed keyframe at frame ${currentFrame}`);
  };

  const handleResetPose = () => {
    const zero: Record<string, number> = {};
    project.bones.forEach((b) => {
      zero[b.id] = 0;
    });
    handleUpdateBonePose(zero, {}, true);
    setStatusHint('Reset all bones to rest pose');
  };

  const handleExportPNG = () => {
    const url = stageRef.current?.exportPNG();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/\.moho$/i, '')}_f${currentFrame}.png`;
    a.click();
  };

  const handleRecordWebM = async (onProgress: (pct: number) => void) => {
    const canvas = stageRef.current?.getCanvas();
    if (!canvas || typeof MediaRecorder === 'undefined') {
      throw new Error('MediaRecorder unavailable');
    }
    setIsPlaying(false);
    const stream = canvas.captureStream(project.fps);
    const recorder = new MediaRecorder(stream, {
      mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm',
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const done = new Promise<void>((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${project.name.replace(/\.moho$/i, '')}.webm`;
        a.click();
        URL.revokeObjectURL(url);
        resolve();
      };
    });

    recorder.start();
    const total = Math.min(project.totalFrames, 72);
    const delayMs = 1000 / Math.max(12, project.fps);
    for (let f = 0; f <= total; f++) {
      setCurrentFrame(f);
      onProgress(Math.round((f / total) * 100));
      await new Promise((r) => setTimeout(r, delayMs));
    }
    recorder.stop();
    await done;
  };

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{
        backgroundColor: 'var(--moho-bg)',
        color: 'var(--moho-text)',
      }}
    >
      {/* Top Moho Menu & Tool Options Bar */}
      <TopMenuBar
        projectName={project.name}
        sceneId={sceneId}
        theme={theme}
        activeTool={activeTool}
        showBones={showBones}
        showGrid={showGrid}
        gridSize={gridSize}
        canUndo={history.length > 0}
        canRedo={future.length > 0}
        rightPanelOpen={rightPanelOpen}
        onSelectScene={handleSelectScene}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'classic' : 'dark'))}
        onToggleBones={() => setShowBones((b) => !b)}
        onToggleGrid={() => setShowGrid((g) => !g)}
        onChangeGridSize={setGridSize}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenProperties={() => {
          setPropertiesTab('vectors');
          setPropertiesOpen(true);
        }}
        onOpenExport={() => setExportOpen(true)}
        onSelectTool={(t) => {
          setActiveTool(t);
          setStatusHint(`Selected tool: ${t.replace(/-/g, ' ')}`);
        }}
        onAddVectorLayer={() => handleAddLayer('vector')}
        onAddBoneLayer={() => handleAddLayer('bone')}
        onResetPose={handleResetPose}
        onToggleRightPanel={() => setRightPanelOpen((o) => !o)}
      />

      {/* Main Studio Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Vertical Tool Dock (Landscape / Tablet / Desktop) */}
        {!isCompact && (
          <ToolDock
            activeTool={activeTool}
            theme={theme}
            onSelectTool={(t) => {
              setActiveTool(t);
              setStatusHint(
                t === 'manipulate-bone'
                  ? 'Manipulate a group of bones (using inverse kinematics)'
                  : t === 'freehand'
                    ? 'Drag on the canvas to draw freehand vector strokes'
                    : t === 'draw-shape'
                      ? 'Drag on the canvas to create a vector shape'
                      : `Active tool: ${t.replace(/-/g, ' ')}`
              );
            }}
          />
        )}

        {/* Center Canvas Viewport */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
          <CanvasStage
            ref={stageRef}
            project={project}
            theme={theme}
            activeTool={activeTool}
            selectedLayerId={selectedLayerId}
            selectedBoneId={selectedBoneId}
            selectedShapeId={selectedShapeId}
            currentFrame={currentFrame}
            showBones={showBones}
            showGrid={showGrid}
            gridSize={gridSize}
            onionSkin={onionSkin}
            styleState={styleState}
            onSelectBone={setSelectedBoneId}
            onSelectShape={(sid, lid) => {
              setSelectedShapeId(sid);
              if (lid) setSelectedLayerId(lid);
            }}
            onUpdateBonePose={handleUpdateBonePose}
            onUpdateBoneStrength={handleUpdateBoneStrength}
            onAddBone={handleAddBone}
            onUpdatePoint={handleUpdatePoint}
            onAddShape={handleAddShape}
            onUpdateShape={handleUpdateShape}
            onDeleteShape={handleDeleteShape}
            onPickStyle={(fill, stroke, strokeWidth) =>
              setStyleState((s) => ({ ...s, fill, stroke, strokeWidth }))
            }
            onUpdateLayerTransform={handleUpdateLayerTransform}
            onStatusHint={setStatusHint}
          />
        </main>

        {/* Right Style + Layers Sidebar (Docked on landscape/tablet, overlay drawer on narrow portrait) */}
        {rightPanelOpen && (
          <aside
            className={`${
              isCompact
                ? 'absolute right-0 top-0 bottom-0 w-[236px] shadow-2xl z-30 animate-panel-in'
                : 'w-[228px] shrink-0'
            } flex flex-col border-l overflow-hidden`}
            style={{
              backgroundColor: 'var(--moho-panel)',
              borderColor: 'var(--moho-border)',
            }}
          >
            <StylePanel
              styleState={styleState}
              theme={theme}
              onChangeStyle={(patch) => setStyleState((s) => ({ ...s, ...patch }))}
              onApplyToSelectedShape={handleApplyStyleToSelectedShape}
              onOpenVectorProperties={() => {
                setPropertiesTab('vectors');
                setPropertiesOpen(true);
              }}
            />
            <LayersPanel
              layers={project.layers}
              selectedLayerId={selectedLayerId}
              theme={theme}
              onSelectLayer={setSelectedLayerId}
              onToggleVisibility={(id) =>
                commitProject((prev) => ({
                  ...prev,
                  layers: prev.layers.map((l) =>
                    l.id === id ? { ...l, visible: !l.visible } : l
                  ),
                }))
              }
              onToggleExpand={(id) =>
                commitProject((prev) => ({
                  ...prev,
                  layers: prev.layers.map((l) =>
                    l.id === id ? { ...l, expanded: l.expanded === false ? true : false } : l
                  ),
                }))
              }
              onAddLayer={handleAddLayer}
              onDuplicateLayer={handleDuplicateLayer}
              onDeleteLayer={handleDeleteLayer}
              onMoveLayer={handleMoveLayer}
              onOpenProperties={(id) => {
                setSelectedLayerId(id);
                setPropertiesTab('vectors');
                setPropertiesOpen(true);
              }}
            />
          </aside>
        )}
      </div>

      {/* Horizontal Touch Tool Dock for Narrow Portrait Android Phones */}
      {isCompact && (
        <ToolDock
          activeTool={activeTool}
          theme={theme}
          onSelectTool={(t) => {
            setActiveTool(t);
            setStatusHint(`Active tool: ${t.replace(/-/g, ' ')}`);
          }}
          horizontal
        />
      )}

      {/* Bottom Timeline Panel */}
      <TimelinePanel
        theme={theme}
        currentFrame={currentFrame}
        totalFrames={project.totalFrames}
        fps={project.fps}
        isPlaying={isPlaying}
        loop={loop}
        onionSkin={onionSkin}
        selectedLayerOnly={selectedLayerOnly}
        selectedLayer={selectedLayer}
        boneKeyframes={project.boneKeyframes}
        onSetFrame={(f) => {
          setIsPlaying(false);
          setCurrentFrame(f);
        }}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        onStop={() => {
          setIsPlaying(false);
          setCurrentFrame(0);
        }}
        onToggleLoop={() => setLoop((l) => !l)}
        onToggleOnion={() => setOnionSkin((o) => !o)}
        onToggleSelectedOnly={() => setSelectedLayerOnly((s) => !s)}
        onSetFps={(fps) => commitProject((prev) => ({ ...prev, fps }))}
        onAddKeyframe={handleAddKeyframe}
        onDeleteKeyframe={handleDeleteKeyframe}
      />

      {/* Quiet bottom status hint matching Moho Screenshot 1 */}
      <div
        className="hidden sm:flex items-center justify-between px-2.5 h-5 border-t text-[10px] shrink-0 pb-safe"
        style={{
          backgroundColor: 'var(--moho-panel)',
          borderColor: 'var(--moho-border)',
          color: 'var(--moho-text-muted)',
        }}
      >
        <span className="truncate font-medium" style={{ color: 'var(--moho-text)' }}>
          {statusHint}
        </span>
        <span className="font-mono-tabular whitespace-nowrap pl-2">
          {project.width}×{project.height} · {project.bones.length} bones
        </span>
      </div>

      {/* Layer Properties Modal (matches Screenshot 1!) */}
      {propertiesOpen && selectedLayer && (
        <LayerPropertiesModal
          layer={selectedLayer}
          theme={theme}
          initialTab={propertiesTab}
          onApply={handleApplyLayerProperties}
          onClose={() => setPropertiesOpen(false)}
        />
      )}

      {/* Export PNG / WebM / JSON Modal */}
      {exportOpen && (
        <ExportModal
          project={project}
          theme={theme}
          onExportPNG={handleExportPNG}
          onRecordWebM={handleRecordWebM}
          onImportProject={(data) => {
            setProject(data);
            setSelectedLayerId(data.layers[0]?.id ?? null);
            setSelectedBoneId(data.bones[0]?.id ?? null);
            setCurrentFrame(0);
            setStatusHint(`Imported ${data.name}`);
          }}
          onClose={() => setExportOpen(false)}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
