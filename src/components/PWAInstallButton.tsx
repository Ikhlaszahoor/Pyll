import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="Install PUL app"
        className="h-8 px-3 rounded-full text-xs font-medium text-[#5A5670] hover:text-[#14141F] hover:bg-white/80 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Install PUL on iPhone or iPad"
          className="h-8 px-3 rounded-full text-xs font-medium text-[#5A5670] hover:text-[#14141F] hover:bg-white/80 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Install</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="w-full max-w-xs rounded-2xl bg-white p-5 shadow-xl border border-slate-200/80 space-y-3">
              <h3 className="text-sm font-semibold text-[#14141F]">
                Install PUL on iPhone / iPad
              </h3>
              <p className="text-xs text-[#5A5670] leading-relaxed">
                1. Tap the <strong>Share</strong> icon in Safari.<br />
                2. Choose <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-9 rounded-full bg-[#14141F] text-white text-xs font-medium cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
