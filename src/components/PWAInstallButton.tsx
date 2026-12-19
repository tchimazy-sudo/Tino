import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className="flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
        style={{
          backgroundColor: 'var(--moho-accent)',
          color: 'var(--moho-accent-text)',
        }}
      >
        <Download className="w-3 h-3" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowGuide(true)}
          className="flex items-center gap-1 px-2 py-0.5 rounded-[3px] border text-[10px] font-medium cursor-pointer whitespace-nowrap shrink-0"
          style={{
            borderColor: 'var(--moho-border-light)',
            color: 'var(--moho-text)',
          }}
        >
          Install
        </button>
        {showGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
            <div
              className="w-full max-w-xs rounded border p-4 shadow-xl"
              style={{
                backgroundColor: 'var(--moho-surface)',
                borderColor: 'var(--moho-border-light)',
                color: 'var(--moho-text)',
              }}
            >
              <h3 className="text-sm font-semibold">Install Moho Studio</h3>
              <p className="mt-2 text-xs leading-relaxed" style={{ color: 'var(--moho-text-muted)' }}>
                1. Tap Share in Safari.<br />
                2. Tap Add to Home Screen for full-screen studio mode.
              </p>
              <button
                onClick={() => setShowGuide(false)}
                className="mt-3 w-full py-1.5 rounded text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--moho-accent)',
                  color: 'var(--moho-accent-text)',
                }}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-2 left-2 z-50 px-2.5 py-1 rounded text-[11px] font-medium shadow-md"
      style={{
        backgroundColor: '#b45309',
        color: '#ffffff',
      }}
    >
      Offline mode · Projects save locally
    </div>
  );
};
