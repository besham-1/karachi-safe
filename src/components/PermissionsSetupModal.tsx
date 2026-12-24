import {Bell, Camera, CheckCircle2, MapPin, ShieldCheck, X, XCircle} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {sirenEngine} from '../lib/sirenEngine.ts';

export type PermState = 'granted' | 'denied' | 'prompt' | 'unsupported';

interface PermissionsSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLocationGranted: (lat: number, lng: number, accuracy: number) => void;
}

export function PermissionsSetupModal({
  isOpen,
  onClose,
  onLocationGranted,
}: PermissionsSetupModalProps) {
  const [locState, setLocState] = useState<PermState>('prompt');
  const [camState, setCamState] = useState<PermState>('prompt');
  const [notifState, setNotifState] = useState<PermState>('prompt');
  const [soundReady, setSoundReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState('');

  const checkExisting = useCallback(async () => {
    if (!('geolocation' in navigator)) {
      setLocState('unsupported');
    } else if (navigator.permissions?.query) {
      try {
        const res = await navigator.permissions.query({name: 'geolocation' as PermissionName});
        setLocState(res.state as PermState);
      } catch {
        // leave as prompt
      }
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setCamState('unsupported');
    } else if (navigator.permissions?.query) {
      try {
        const res = await navigator.permissions.query({name: 'camera' as PermissionName});
        setCamState(res.state as PermState);
      } catch {
        // leave as prompt
      }
    }

    if (typeof Notification === 'undefined') {
      setNotifState('unsupported');
    } else if (Notification.permission === 'granted') {
      setNotifState('granted');
    } else if (Notification.permission === 'denied') {
      setNotifState('denied');
    } else {
      setNotifState('prompt');
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setHint('');
      void checkExisting();
    }
  }, [isOpen, checkExisting]);

  if (!isOpen) return null;

  const requestLocation = (): Promise<boolean> =>
    new Promise((resolve) => {
      if (!('geolocation' in navigator)) {
        setLocState('unsupported');
        resolve(false);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setLocState('granted');
          onLocationGranted(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
          resolve(true);
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            setLocState('denied');
            setHint('Location blocked. Browser address bar mein Lock icon tap karke Location Allow karein.');
            resolve(false);
            return;
          }
          // Fallback to Wi-Fi / network location for indoor phones
          navigator.geolocation.getCurrentPosition(
            (pos2) => {
              setLocState('granted');
              onLocationGranted(pos2.coords.latitude, pos2.coords.longitude, pos2.coords.accuracy);
              resolve(true);
            },
            (err2) => {
              if (err2.code === err2.PERMISSION_DENIED) {
                setLocState('denied');
                setHint('Location blocked. Browser bar mein Lock icon tap karke Location Allow karein.');
              } else {
                setHint('Phone ki Location (GPS) ON karein aur dobara tap karein.');
              }
              resolve(false);
            },
            {enableHighAccuracy: false, timeout: 12000, maximumAge: 60000},
          );
        },
        {enableHighAccuracy: true, timeout: 10000, maximumAge: 15000},
      );
    });

  const requestCamera = async (): Promise<boolean> => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamState('unsupported');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({video: true, audio: false});
      stream.getTracks().forEach((t) => t.stop());
      setCamState('granted');
      return true;
    } catch {
      setCamState('denied');
      setHint('Camera permission denied. You can allow it anytime in browser settings.');
      return false;
    }
  };

  const requestNotificationsAndSound = async (): Promise<boolean> => {
    sirenEngine.unlock();
    setSoundReady(true);
    if (typeof Notification === 'undefined') {
      setNotifState('unsupported');
      return true;
    }
    try {
      const res = await Notification.requestPermission();
      setNotifState(res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'prompt');
      return res === 'granted';
    } catch {
      return false;
    }
  };

  const handleAllowAll = async () => {
    setBusy(true);
    setHint('');
    try {
      sirenEngine.unlock();
      setSoundReady(true);
      await requestLocation();
      await requestCamera();
      await requestNotificationsAndSound();
    } finally {
      setBusy(false);
    }
  };

  const allCoreGranted = locState === 'granted' && (camState === 'granted' || camState === 'unsupported');

  const statusBadge = (st: PermState, extraReady?: boolean) => {
    if (st === 'granted' || extraReady) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-extrabold text-[#15803D]">
          <CheckCircle2 className="h-3.5 w-3.5" /> Allowed
        </span>
      );
    }
    if (st === 'denied') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-extrabold text-[#B91C1C]">
          <XCircle className="h-3.5 w-3.5" /> Blocked
        </span>
      );
    }
    if (st === 'unsupported') {
      return (
        <span className="rounded-full bg-[#F1F5F3] px-2.5 py-1 text-[11px] font-bold text-[#647B70]">
          N/A
        </span>
      );
    }
    return (
      <span className="rounded-full bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-extrabold text-[#B45309]">
        Tap Allow
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B3D2E]/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Enable Safety Permissions"
    >
      <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-[#D4E6DC] p-6 space-y-5 shadow-2xl max-h-[92dvh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-[#EBFBF3] text-[#16A36A] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#0B3D2E]">Allow Safety Permissions</h2>
              <p className="text-xs text-[#546B60]">
                Live GPS, Camera aur Alarm ke liye permissions allow karein.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#647B70] hover:bg-[#F2F7F4] cursor-pointer"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2.5">
          {/* Location */}
          <button
            type="button"
            onClick={() => void requestLocation()}
            className="w-full rounded-2xl border border-[#DCEAE3] bg-[#F8FBFA] hover:border-[#16A36A] p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-[#EBFBF3] text-[#16A36A] flex items-center justify-center shrink-0">
                <MapPin className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#17221D]">Live GPS Location</div>
                <div className="text-[11px] text-[#546B60]">
                  Share live movement with your connected family
                </div>
              </div>
            </div>
            {statusBadge(locState)}
          </button>

          {/* Camera */}
          <button
            type="button"
            onClick={() => void requestCamera()}
            className="w-full rounded-2xl border border-[#DCEAE3] bg-[#F8FBFA] hover:border-[#16A36A] p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                <Camera className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#17221D]">Camera Access</div>
                <div className="text-[11px] text-[#546B60]">
                  Capture safety photos for family &amp; lost phone
                </div>
              </div>
            </div>
            {statusBadge(camState)}
          </button>

          {/* Notifications + Sound */}
          <button
            type="button"
            onClick={() => void requestNotificationsAndSound()}
            className="w-full rounded-2xl border border-[#DCEAE3] bg-[#F8FBFA] hover:border-[#16A36A] p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-[#FFF1F2] text-[#E53950] flex items-center justify-center shrink-0">
                <Bell className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#17221D]">Alarm Sound &amp; Alerts</div>
                <div className="text-[11px] text-[#546B60]">
                  Play loud siren immediately on family alarm
                </div>
              </div>
            </div>
            {statusBadge(notifState, soundReady && notifState !== 'denied')}
          </button>
        </div>

        {hint && (
          <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-xs font-medium text-[#92400E]">
            {hint}
          </div>
        )}

        <div className="space-y-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleAllowAll()}
            className="w-full min-h-[54px] rounded-2xl bg-[#16A36A] hover:bg-[#128958] text-white font-extrabold text-base cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Requesting Permissions...' : allCoreGranted ? 'Permissions Ready ✓' : 'Allow All & Start Live GPS'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-2xl bg-[#F2F7F4] hover:bg-[#E2ECE7] text-[#0B3D2E] font-bold text-sm cursor-pointer"
          >
            {allCoreGranted ? 'Open App' : 'Continue for Now'}
          </button>
        </div>

        <p className="text-[11px] text-[#647B70] leading-relaxed text-center">
          You can pause or stop live location sharing anytime from the Map tab. Browser apps require
          one tap to allow permissions; always-on background tracking requires the native Android/iOS build.
        </p>
      </div>
    </div>
  );
}
