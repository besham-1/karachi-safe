import React, {useState} from 'react';
import {Download} from 'lucide-react';
import {usePWAInstall} from '../lib/usePWAInstall';
import {MobileInstallModal} from './MobileInstallModal';

export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, install} = usePWAInstall();
  const [showModal, setShowModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isInstallable) {
            void install();
          } else {
            setShowModal(true);
          }
        }}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#15803D] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="h-3.5 w-3.5" aria-hidden="true" />
        Get App
      </button>

      <MobileInstallModal isOpen={showModal} onClose={() => setShowModal(false)} />
    </>
  );
};
