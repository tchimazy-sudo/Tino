import React, { useState } from 'react';
import { Download, FileJson, Film, Image as ImageIcon, Upload, X } from 'lucide-react';
import type { ProjectData, UITheme } from '../types/moho';

interface ExportModalProps {
  project: ProjectData;
  theme: UITheme;
  onExportPNG: () => void;
  onRecordWebM: (onProgress: (pct: number) => void) => Promise<void>;
  onImportProject: (data: ProjectData) => void;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  project,
  theme,
  onExportPNG,
  onRecordWebM,
  onImportProject,
  onClose,
}) => {
  const [recording, setRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  const downloadJSON = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/\.moho$/i, '')}.moho.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage('Saved project file.');
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as ProjectData;
        if (parsed && Array.isArray(parsed.layers) && Array.isArray(parsed.bones)) {
          onImportProject(parsed);
          setMessage(`Imported ${parsed.name}`);
          onClose();
        } else {
          setMessage('Invalid project file.');
        }
      } catch {
        setMessage('Could not read JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const startWebM = async () => {
    setRecording(true);
    setProgress(0);
    setMessage('Recording timeline...');
    try {
      await onRecordWebM((pct) => setProgress(pct));
      setMessage('Video exported.');
    } catch {
      setMessage('Video export is not supported on this browser.');
    } finally {
      setRecording(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-[380px] rounded-[4px] border shadow-2xl overflow-hidden animate-panel-in ${
          theme === 'classic' ? 'classic-bevel' : ''
        }`}
        style={{
          backgroundColor: 'var(--moho-panel)',
          borderColor: 'var(--moho-border-dark)',
          color: 'var(--moho-text)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-3 py-2 text-[12px] font-semibold border-b"
          style={{
            backgroundColor: 'var(--moho-panel-alt)',
            borderColor: 'var(--moho-border)',
          }}
        >
          <span>Export &amp; Project Files</span>
          <button onClick={onClose} className="p-0.5 rounded hover:bg-white/15 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-2.5" style={{ backgroundColor: 'var(--moho-surface)' }}>
          <button
            onClick={() => {
              onExportPNG();
              setMessage('Exported current frame as PNG.');
            }}
            className="flex items-center gap-3 w-full px-3 py-2.5 rounded border text-left text-[12px] font-medium cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: 'var(--moho-panel)',
              borderColor: 'var(--moho-border-light)',
            }}
          >
            <ImageIcon className="w-4 h-4 text-teal-400 shrink-0" />
            <div className="min-w-0">
              <div>Export Current Frame (PNG)</div>
              <div className="text-[10px]" style={{ color: 'var(--moho-text-muted)' }}>
                {project.width} × {project.height}px transparent-free render
              </div>
            </div>
            <Download className="w-3.5 h-3.5 ml-auto opacity-70" />
          </button>

          <button
            onClick={startWebM}
            disabled={recording}
            className="flex items-center gap-3 w-full px-3 py-2.5 rounded border text-left text-[12px] font-medium cursor-pointer hover:opacity-90 disabled:opacity-60"
            style={{
              backgroundColor: 'var(--moho-panel)',
              borderColor: 'var(--moho-border-light)',
            }}
          >
            <Film className="w-4 h-4 text-pink-400 shrink-0" />
            <div className="min-w-0 flex-1">
              <div>{recording ? `Recording ${progress}%...` : 'Export Animation (WebM)'}</div>
              <div className="text-[10px]" style={{ color: 'var(--moho-text-muted)' }}>
                {project.totalFrames} frames at {project.fps} fps
              </div>
              {recording && (
                <div className="mt-1.5 h-1.5 w-full rounded bg-black/30 overflow-hidden">
                  <div
                    className="h-full bg-teal-400 transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              )}
            </div>
          </button>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              onClick={downloadJSON}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded border text-[11px] font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--moho-panel)',
                borderColor: 'var(--moho-border-light)',
              }}
            >
              <FileJson className="w-3.5 h-3.5 text-amber-400" />
              Save JSON
            </button>

            <label
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded border text-[11px] font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--moho-panel)',
                borderColor: 'var(--moho-border-light)',
              }}
            >
              <Upload className="w-3.5 h-3.5 text-sky-400" />
              Open JSON
              <input type="file" accept=".json" onChange={handleFileImport} className="hidden" />
            </label>
          </div>

          {message && (
            <div className="text-[11px] pt-1" style={{ color: 'var(--moho-accent)' }}>
              {message}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
