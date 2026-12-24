import React, {useEffect, useState} from 'react';
import {Lock, Phone, ShieldAlert, Volume2, VolumeX} from 'lucide-react';
import type {RegisteredDevice} from '../types/emergency';

interface FrozenPhoneOverlayProps {
  device: RegisteredDevice;
  isSirenPlaying: boolean;
  onToggleSiren: () => void;
  onUnlock: () => void;
}

export const FrozenPhoneOverlay: React.FC<FrozenPhoneOverlayProps> = ({
  device,
  isSirenPlaying,
  onToggleSiren,
  onUnlock,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const requiredPin = device.unlockPin || '321';

  // Lock page scrolling, block context menu / keyboard escape / back navigation while frozen
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    const prevTouchAction = document.body.style.touchAction;
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';

    // Best-effort fullscreen lock (browsers require user gesture when invoked remotely)
    try {
      const el = document.documentElement as HTMLElement & {
        requestFullscreen?: () => Promise<void>;
      };
      if (!document.fullscreenElement && typeof el.requestFullscreen === 'function') {
        void el.requestFullscreen().catch(() => {});
      }
    } catch {
      // ignore fullscreen errors
    }

    const blockContext = (e: Event) => e.preventDefault();
    const blockKeys = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'F5' || e.key === 'BrowserBack') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const trapPopState = () => {
      window.history.pushState({frozen: true}, '', window.location.href);
    };

    window.history.pushState({frozen: true}, '', window.location.href);
    document.addEventListener('contextmenu', blockContext, {capture: true});
    document.addEventListener('keydown', blockKeys, {capture: true});
    window.addEventListener('popstate', trapPopState);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.touchAction = prevTouchAction;
      document.removeEventListener('contextmenu', blockContext, {capture: true});
      document.removeEventListener('keydown', blockKeys, {capture: true});
      window.removeEventListener('popstate', trapPopState);
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
      }
    };
  }, []);

  const handleDigit = (d: string) => {
    setError(null);
    if (pinInput.length >= requiredPin.length) return;
    const next = pinInput + d;
    setPinInput(next);
    if (next === requiredPin) {
      setPinInput('');
      onUnlock();
    } else if (next.length >= requiredPin.length) {
      setError('Wrong PIN');
      navigator.vibrate?.([150, 80, 150]);
      window.setTimeout(() => setPinInput(''), 350);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-between overflow-hidden overscroll-none touch-none select-none bg-[#050806] px-6 py-10 text-center text-white"
      role="dialog"
      aria-modal="true"
      aria-label="Phone Frozen"
      onTouchMove={(e) => e.preventDefault()}
    >
      <div className="w-full max-w-sm space-y-3">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#E11D48] shadow-[0_0_40px_rgba(225,29,72,0.55)] animate-pulse">
          <Lock className="h-8 w-8 text-white" aria-hidden="true" />
        </div>
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-widest text-[#FCA5A5]">
          <ShieldAlert className="h-4 w-4" aria-hidden="true" />
          DEVICE FROZEN
        </div>
        <h2 className="text-2xl font-extrabold tracking-tight">{device.name}</h2>
        <p className="rounded-2xl bg-white/10 border border-white/15 p-4 text-sm leading-relaxed text-[#E9F5EC]">
          {device.lockMessage || 'This device is locked by its owner.'}
        </p>

        <div className="flex items-center justify-center gap-3 pt-2">
          {device.lockCallbackNumber && (
            <a
              href={`tel:${device.lockCallbackNumber}`}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[#22C55E] px-5 py-2.5 text-sm font-bold text-[#052E16]"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              Call Owner
            </a>
          )}
          <button
            type="button"
            onClick={onToggleSiren}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-white/15 px-4 py-2.5 text-sm font-bold text-white cursor-pointer"
          >
            {isSirenPlaying ? (
              <>
                <VolumeX className="h-4 w-4" aria-hidden="true" />
                Mute
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                Siren
              </>
            )}
          </button>
        </div>
      </div>

      {/* Silent PIN Pad — NO code displayed anywhere on screen */}
      <div className="mt-6 w-full max-w-xs space-y-4">
        <div className="text-xs font-bold uppercase tracking-wider text-[#A7B8AD]">
          Enter Unlock PIN
        </div>
        <div className="flex items-center justify-center gap-4">
          {Array.from({length: requiredPin.length}).map((_, idx) => (
            <span
              key={idx}
              className={`h-4 w-4 rounded-full border-2 transition ${
                idx < pinInput.length
                  ? 'border-[#4ADE80] bg-[#4ADE80] scale-110'
                  : 'border-white/40 bg-transparent'
              }`}
            />
          ))}
        </div>
        <div className="h-4 text-xs font-extrabold text-[#FCA5A5]">{error ?? ''}</div>

        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="flex h-14 items-center justify-center rounded-2xl bg-white/10 font-mono-tabular text-xl font-bold text-white active:bg-white/25 active:scale-95 cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPinInput('')}
            className="flex h-14 items-center justify-center rounded-2xl bg-white/5 text-xs font-bold text-[#A7B8AD] active:bg-white/15 cursor-pointer"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="flex h-14 items-center justify-center rounded-2xl bg-white/10 font-mono-tabular text-xl font-bold text-white active:bg-white/25 active:scale-95 cursor-pointer"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setPinInput((p) => p.slice(0, -1))}
            className="flex h-14 items-center justify-center rounded-2xl bg-white/5 text-xs font-bold text-[#A7B8AD] active:bg-white/15 cursor-pointer"
          >
            Back
          </button>
        </div>
      </div>
    </div>
  );
};
