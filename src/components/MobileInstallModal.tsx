import React, {useState} from 'react';
import {
  Check,
  Copy,
  Download,
  Share2,
  Smartphone,
  Terminal,
  X,
} from 'lucide-react';
import {usePWAInstall} from '../lib/usePWAInstall';

interface MobileInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const APK_BUILD_COMMANDS = `npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
# In Android Studio: Build → Build APK(s)`;

const IOS_BUILD_COMMANDS = `npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/ios
npx cap add ios
npx cap sync ios
npx cap open ios
# In Xcode: Product → Archive / Run on iPhone`;

export const MobileInstallModal: React.FC<MobileInstallModalProps> = ({
  isOpen,
  onClose,
}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [tab, setTab] = useState<'instant' | 'apk'>('instant');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  if (!isOpen) return null;

  const appUrl =
    typeof window !== 'undefined'
      ? window.location.origin
      : 'https://ais-pre-jplk2xrlnejgdm7ozydurj-341243839746.asia-southeast1.run.app';

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Karachi SAFE',
          text: 'Open and install Karachi SAFE on your phone:',
          url: appUrl,
        });
      } catch {
        // User cancelled share
      }
    } else {
      await handleCopyUrl();
    }
  };

  const handleCopyCmd = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmd(label);
      window.setTimeout(() => setCopiedCmd(null), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-download-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] bg-white p-6 shadow-2xl sm:rounded-[2rem]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/Karachi_Safe_App_Icon_8fced072.png"
              alt="Karachi SAFE"
              className="h-12 w-12 rounded-2xl object-cover shadow-sm"
              referrerPolicy="no-referrer"
            />
            <div>
              <h2 id="mobile-download-title" className="text-lg font-extrabold text-[#0D1410]">
                Download Karachi SAFE
              </h2>
              <p className="text-xs text-[#526056]">
                Install on Android or iPhone, or build a native APK
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F1F4F2] text-[#0D1410] hover:bg-[#E2E8E4] cursor-pointer"
            aria-label="Close download guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="mt-5 grid grid-cols-2 gap-1 rounded-full bg-[#F1F4F2] p-1">
          <button
            type="button"
            onClick={() => setTab('instant')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full text-xs font-bold cursor-pointer ${
              tab === 'instant'
                ? 'bg-white text-[#0D1410] shadow-sm'
                : 'text-[#526056] hover:text-[#0D1410]'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
            Install Now (Free)
          </button>
          <button
            type="button"
            onClick={() => setTab('apk')}
            className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full text-xs font-bold cursor-pointer ${
              tab === 'apk'
                ? 'bg-white text-[#0D1410] shadow-sm'
                : 'text-[#526056] hover:text-[#0D1410]'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
            Build Android APK
          </button>
        </div>

        {tab === 'instant' ? (
          <div className="mt-5 space-y-4">
            {/* One-tap direct install when supported */}
            {isInstalled ? (
              <div className="rounded-2xl bg-[#ECFBF1] p-4 text-xs font-semibold text-[#14532D]">
                Karachi SAFE is already installed as a standalone app on this device.
              </div>
            ) : isInstallable ? (
              <button
                type="button"
                onClick={install}
                className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-[#16A34A] px-5 text-sm font-bold text-white shadow-sm hover:bg-[#15803D] cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Install App on This Device
              </button>
            ) : null}

            {/* Copy / Share link to open on phone */}
            <div className="rounded-2xl border border-[#E2E6E3] bg-[#F8FAF8] p-4">
              <div className="text-xs font-bold text-[#0D1410]">
                Step 1: Open this link on your mobile phone
              </div>
              <div className="mt-2 flex items-center gap-2">
                <div className="min-w-0 flex-1 truncate rounded-xl bg-white px-3 py-2 font-mono-tabular text-[11px] text-[#3B483F] border border-[#E2E6E3]">
                  {appUrl}
                </div>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#0D1410] px-3 text-xs font-bold text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedUrl ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-[#D4DCD5] bg-white text-[#0D1410] cursor-pointer shrink-0"
                  aria-label="Share link"
                >
                  <Share2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Android Instructions */}
            <div
              className={`rounded-2xl border p-4 ${
                !isIOS ? 'border-[#BBDFC4] bg-[#F2FBF5]' : 'border-[#E2E6E3] bg-white'
              }`}
            >
              <div className="text-sm font-bold text-[#0D1410]">
                Android Phone (Chrome)
              </div>
              <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#2F3B33]">
                <li>1. Open the link in <strong>Google Chrome</strong>.</li>
                <li>2. Tap the <strong>3 dots (⋮)</strong> menu in the top-right corner.</li>
                <li>3. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                <li>4. Confirm <strong>Install</strong> — Karachi SAFE appears on your phone like a real app and opens full-screen offline.</li>
              </ol>
            </div>

            {/* iPhone Instructions */}
            <div
              className={`rounded-2xl border p-4 ${
                isIOS ? 'border-[#BBDFC4] bg-[#F2FBF5]' : 'border-[#E2E6E3] bg-white'
              }`}
            >
              <div className="text-sm font-bold text-[#0D1410]">
                iPhone / iPad (Safari)
              </div>
              <ol className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#2F3B33]">
                <li>1. Open the link in <strong>Safari</strong>.</li>
                <li>2. Tap the <strong>Share</strong> icon (square with arrow pointing up).</li>
                <li>3. Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                <li>4. Tap <strong>Add</strong> — launches full-screen with your Karachi SAFE icon.</li>
              </ol>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-3.5 text-xs leading-relaxed text-[#78350F]">
              AI Studio hosts apps as installable web apps (PWA) and cannot compile signed <strong>.apk</strong> or <strong>.ipa</strong> files directly in the browser. A ready-to-use <strong>capacitor.config.ts</strong> is already added to this project so you can export the code and build a real Play Store / App Store binary.
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0D1410]">Android APK (via Capacitor)</span>
                <button
                  type="button"
                  onClick={() => handleCopyCmd('android', APK_BUILD_COMMANDS)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] cursor-pointer"
                >
                  {copiedCmd === 'android' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedCmd === 'android' ? 'Copied' : 'Copy commands'}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-2xl bg-[#0D1410] p-3.5 font-mono-tabular text-[11px] leading-relaxed text-[#DFFBE9]">
                {APK_BUILD_COMMANDS}
              </pre>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0D1410]">iOS App (via Xcode on Mac)</span>
                <button
                  type="button"
                  onClick={() => handleCopyCmd('ios', IOS_BUILD_COMMANDS)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] cursor-pointer"
                >
                  {copiedCmd === 'ios' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedCmd === 'ios' ? 'Copied' : 'Copy commands'}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-2xl bg-[#0D1410] p-3.5 font-mono-tabular text-[11px] leading-relaxed text-[#DFFBE9]">
                {IOS_BUILD_COMMANDS}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
