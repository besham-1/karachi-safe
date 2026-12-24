import {
  AlertTriangle,
  Bell,
  Camera,
  Copy,
  Download,
  ExternalLink,
  Home,
  LogOut,
  Map as MapIcon,
  MapPin,
  Phone,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {FrozenPhoneOverlay} from './components/FrozenPhoneOverlay.tsx';
import {LiveFamilyGoogleMap} from './components/LiveFamilyGoogleMap.tsx';
import {MobileInstallModal} from './components/MobileInstallModal.tsx';
import {PermissionsSetupModal} from './components/PermissionsSetupModal.tsx';
import {SimpleCameraView} from './components/SimpleCameraView.tsx';
import {SimpleDevicesView} from './components/SimpleDevicesView.tsx';
import {WelcomeAuthView} from './components/WelcomeAuthView.tsx';
import {
  safeApi,
  setSavedSessionUid,
  type SimpleFamilyState,
} from './lib/apiClient.ts';
import {logOutFirebase} from './lib/firebase.ts';
import {sirenEngine} from './lib/sirenEngine.ts';
import type {RegisteredDevice} from './types/emergency.ts';
import type {SafeFamily, SafeProfile, ServerDevice} from './types/safecity.ts';

type SimpleTab = 'home' | 'map' | 'alarm' | 'devices' | 'camera';

const PERM_SEEN_KEY = 'karachi_safe_perm_prompted_v1';

export default function App() {
  const [checking, setChecking] = useState(true);
  const [profile, setProfile] = useState<SafeProfile | null>(null);
  const [family, setFamily] = useState<SafeFamily | null>(null);
  const [state, setState] = useState<SimpleFamilyState | null>(null);
  const [tab, setTab] = useState<SimpleTab>('home');

  const [coords, setCoords] = useState<{lat: number; lng: number} | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'active' | 'waiting' | 'denied' | 'paused'>('waiting');
  const [mySharingEnabled, setMySharingEnabled] = useState(true);
  const [battery, setBattery] = useState<number>(85);
  const [volume, setVolume] = useState<number>(100);
  const [sirenRinging, setSirenRinging] = useState(false);
  const [ringingForAlarmId, setRingingForAlarmId] = useState<string | null>(null);
  const [focusProfileId, setFocusProfileId] = useState<string | null>(null);

  const [copiedCode, setCopiedCode] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [permsOpen, setPermsOpen] = useState(false);
  const [frozenDev, setFrozenDev] = useState<RegisteredDevice | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busyAlarm, setBusyAlarm] = useState(false);
  const [gmpQuotaError, setGmpQuotaError] = useState(false);

  const lastAlarmIdRef = useRef<string | null>(null);
  const batteryRef = useRef<number>(85);
  const sharingRef = useRef<boolean>(true);
  const lastLocPushRef = useRef<number>(0);

  batteryRef.current = battery;
  sharingRef.current = mySharingEnabled;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((p) => (p === msg ? null : p)), 3000);
  }, []);

  // Listen for Google Maps demo-key quota/auth errors dispatched by src/main.tsx
  useEffect(() => {
    const onQuota = () => setGmpQuotaError(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  // Unlock browser Web Audio on first user interaction so incoming alarms ring loudly
  useEffect(() => {
    const unlockAudio = () => {
      sirenEngine.unlock();
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('pointerdown', unlockAudio, {passive: true});
    window.addEventListener('keydown', unlockAudio, {passive: true});
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Load saved session on open
  useEffect(() => {
    let mounted = true;
    safeApi
      .getMe()
      .then((res) => {
        if (!mounted) return;
        if (res.profile) {
          setProfile(res.profile);
          setFamily(res.family);
          try {
            if (!localStorage.getItem(PERM_SEEN_KEY)) {
              setPermsOpen(true);
            }
          } catch {
            // ignore storage errors
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setChecking(false);
      });
    return () => {
      mounted = false;
      sirenEngine.stop();
    };
  }, []);

  // Battery monitoring (kept in ref so GPS watcher never restarts on battery ticks)
  useEffect(() => {
    const nav = navigator as Navigator & {
      getBattery?: () => Promise<{level: number; addEventListener: (t: string, cb: () => void) => void}>;
    };
    if (!nav.getBattery) return;
    nav
      .getBattery()
      .then((b) => {
        setBattery(Math.round(b.level * 100));
        b.addEventListener('levelchange', () => setBattery(Math.round(b.level * 100)));
      })
      .catch(() => {});
  }, []);

  const pushLocationFix = useCallback(
    (lat: number, lng: number, accuracy: number, force = false) => {
      setCoords({lat, lng});
      if (!sharingRef.current) {
        setGpsStatus('paused');
        return;
      }
      setGpsStatus('active');
      const now = Date.now();
      if (!force && now - lastLocPushRef.current < 3000) return;
      lastLocPushRef.current = now;
      void safeApi
        .updateMyLocation({
          latitude: lat,
          longitude: lng,
          accuracyMeters: accuracy,
          batteryPercent: batteryRef.current,
          isOnline: navigator.onLine,
        })
        .catch(() => {});
    },
    [],
  );

  const requestImmediateGps = useCallback(() => {
    if (!sharingRef.current || !('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        pushLocationFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, true);
        showToast('Live GPS updated!');
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('denied');
          setPermsOpen(true);
        } else {
          // Retry with standard network/Wi-Fi location if high accuracy times out indoors
          navigator.geolocation.getCurrentPosition(
            (pos2) => {
              pushLocationFix(pos2.coords.latitude, pos2.coords.longitude, pos2.coords.accuracy, true);
              showToast('Live GPS updated!');
            },
            (err2) => {
              if (err2.code === err2.PERMISSION_DENIED) {
                setGpsStatus('denied');
              } else {
                showToast('Phone Location (GPS) ON karein aur dobara try karein.');
              }
            },
            {enableHighAccuracy: false, maximumAge: 60000, timeout: 12000},
          );
        }
      },
      {enableHighAccuracy: true, maximumAge: 15000, timeout: 10000},
    );
  }, [pushLocationFix, showToast]);

  // Continuous live GPS watcher with automatic standard-accuracy fallback for indoor phones
  useEffect(() => {
    if (!profile) return;
    if (!mySharingEnabled) {
      setGpsStatus('paused');
      return;
    }
    if (!('geolocation' in navigator)) {
      setGpsStatus('denied');
      return;
    }

    let fallbackWatchId: number | null = null;

    // 1. Fast immediate fix (works indoors via Wi-Fi / cell tower in ~1s)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        pushLocationFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy, true);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) setGpsStatus('denied');
      },
      {enableHighAccuracy: false, maximumAge: 60000, timeout: 8000},
    );

    // 2. High-accuracy continuous tracking
    const primaryWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        pushLocationFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus('denied');
          return;
        }
        // Fallback watcher if high-accuracy GPS times out / unavailable indoors
        if (fallbackWatchId === null) {
          fallbackWatchId = navigator.geolocation.watchPosition(
            (pos) => {
              pushLocationFix(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
            },
            () => {},
            {enableHighAccuracy: false, maximumAge: 20000, timeout: 20000},
          );
        }
      },
      {enableHighAccuracy: true, maximumAge: 10000, timeout: 15000},
    );

    return () => {
      navigator.geolocation.clearWatch(primaryWatchId);
      if (fallbackWatchId !== null) navigator.geolocation.clearWatch(fallbackWatchId);
    };
  }, [profile, mySharingEnabled, pushLocationFix]);

  const refreshState = useCallback(async () => {
    if (!profile) return;
    try {
      const data = await safeApi.getState();
      setState(data);
      if (data.family) setFamily(data.family);

      const me = data.members.find((m) => m.profileId === profile.id);
      if (me && me.sharingEnabled !== sharingRef.current) {
        setMySharingEnabled(me.sharingEnabled);
      }

      // Remote Freeze sync: automatically freeze THIS phone if its device is marked 'frozen' in DB
      const myFrozenDevice = data.devices.find(
        (d) => d.ownerProfileId === profile.id && d.status === 'frozen',
      );
      if (myFrozenDevice) {
        setFrozenDev((prev) => {
          if (prev?.id === myFrozenDevice.id) return prev;
          sirenEngine.start({volume, preset: 'siren', vibrate: true});
          setSirenRinging(true);
          return {
            id: myFrozenDevice.id,
            name: myFrozenDevice.name,
            ownerName: myFrozenDevice.ownerName,
            phone: myFrozenDevice.phone,
            os: myFrozenDevice.os,
            imeiLast4: myFrozenDevice.imeiLast4,
            isThisDevice: true,
            status: 'frozen',
            batteryPercent: myFrozenDevice.batteryPercent,
            lastSeenAt: myFrozenDevice.lastSeenAt,
            lastKnownLocation: null,
            lockMessage: myFrozenDevice.lockMessage,
            lockCallbackNumber: myFrozenDevice.lockCallbackNumber,
            unlockPin: myFrozenDevice.unlockPin || '321',
            cameraSnapshots: [],
          };
        });
      } else {
        setFrozenDev((prev) => {
          if (!prev) return null;
          sirenEngine.stop();
          setSirenRinging(false);
          return null;
        });
      }

      const active = data.activeAlarms[0] ?? null;
      if (active) {
        if (lastAlarmIdRef.current !== active.id) {
          lastAlarmIdRef.current = active.id;
          setRingingForAlarmId(active.id);
          const started = sirenEngine.start({
            volume,
            preset: 'siren',
            vibrate: true,
          });
          setSirenRinging(started);
          navigator.vibrate?.([500, 200, 500, 200, 500]);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification('Karachi SAFE — ALARM RINGING!', {
                body: `${active.triggeredByName} needs help right now.`,
              });
            } catch {
              // ignore notification error in restricted webviews
            }
          }
        }
      } else if (lastAlarmIdRef.current) {
        lastAlarmIdRef.current = null;
        setRingingForAlarmId(null);
        sirenEngine.stop();
        setSirenRinging(false);
      }
    } catch {
      // ignore temporary network hiccup
    }
  }, [profile, volume]);

  // Poll every 2 seconds for instant alarm broadcast + inDrive-style live family map updates
  useEffect(() => {
    if (!profile) return;
    void refreshState();
    const timer = window.setInterval(() => {
      if (navigator.onLine) void refreshState();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [profile, refreshState]);

  const handleToggleMySharing = async (enabled: boolean) => {
    setMySharingEnabled(enabled);
    sharingRef.current = enabled;
    setGpsStatus(enabled ? 'waiting' : 'paused');
    try {
      await safeApi.setSharingEnabled(enabled);
      showToast(enabled ? 'Live GPS sharing resumed.' : 'Live GPS sharing paused.');
      void refreshState();
    } catch {
      showToast('Could not update sharing setting.');
    }
  };

  const handleRingAllPhones = async () => {
    sirenEngine.unlock();
    setBusyAlarm(true);
    try {
      const res = await safeApi.ringFamilyAlarm({
        category: 'Emergency Alarm',
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        batteryPercent: battery,
      });
      lastAlarmIdRef.current = res.alarm.id;
      setRingingForAlarmId(res.alarm.id);
      const started = sirenEngine.start({volume, preset: 'siren', vibrate: true});
      setSirenRinging(started);
      showToast(`Alarm ringing on ${res.notifiedCount} connected phone(s)!`);
      void refreshState();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not ring alarm.');
    } finally {
      setBusyAlarm(false);
    }
  };

  const handleStopAllPhones = async () => {
    sirenEngine.stop();
    setSirenRinging(false);
    const id = ringingForAlarmId;
    lastAlarmIdRef.current = null;
    setRingingForAlarmId(null);
    try {
      await safeApi.stopFamilyAlarm(id ?? undefined);
      showToast('Alarm stopped on all phones.');
      void refreshState();
    } catch {
      // already silenced locally
    }
  };

  const handleTestSiren = () => {
    sirenEngine.unlock();
    if (sirenRinging) {
      sirenEngine.stop();
      setSirenRinging(false);
    } else {
      const ok = sirenEngine.start({volume, preset: 'siren', vibrate: true});
      setSirenRinging(ok);
    }
  };

  const handleCopyCode = async () => {
    if (!family) return;
    await navigator.clipboard.writeText(family.familyCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
    showToast('Family Code copied!');
  };

  const handleShareCode = async () => {
    if (!family) return;
    const text = `Join my family on Karachi SAFE!\nFamily Code: ${family.familyCode}`;
    if (navigator.share) {
      await navigator.share({title: 'Karachi SAFE Code', text}).catch(() => {});
    } else {
      await handleCopyCode();
    }
  };

  const handleLocateOnMap = (targetProfileId: string | null) => {
    setFocusProfileId(targetProfileId);
    setTab('map');
  };

  const handleOpenFreeze = (dev: ServerDevice) => {
    setFrozenDev({
      id: dev.id,
      name: dev.name,
      ownerName: dev.ownerName,
      phone: dev.phone,
      os: dev.os,
      imeiLast4: dev.imeiLast4,
      isThisDevice: true,
      status: 'frozen',
      batteryPercent: dev.batteryPercent,
      lastSeenAt: dev.lastSeenAt,
      lastKnownLocation:
        dev.latitude !== null && dev.longitude !== null
          ? {
              id: dev.id,
              latitude: dev.latitude,
              longitude: dev.longitude,
              accuracyMeters: 15,
              timestamp: dev.lastSeenAt,
              source: 'device_gps',
              syncStatus: 'synced',
              recordedOffline: false,
            }
          : null,
      lockMessage: dev.lockMessage,
      lockCallbackNumber: dev.lockCallbackNumber,
      unlockPin: dev.unlockPin || '321',
      cameraSnapshots: [],
    });
    sirenEngine.start({volume, preset: 'siren', vibrate: true});
    setSirenRinging(true);
  };

  const handleSignOut = async () => {
    sirenEngine.stop();
    setSirenRinging(false);
    setSavedSessionUid(null);
    await logOutFirebase().catch(() => {});
    setProfile(null);
    setFamily(null);
    setState(null);
    setCoords(null);
    setGpsStatus('waiting');
    lastAlarmIdRef.current = null;
    setRingingForAlarmId(null);
    setTab('home');
  };

  const closePermissionsModal = () => {
    setPermsOpen(false);
    try {
      localStorage.setItem(PERM_SEEN_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  if (checking) {
    return (
      <div className="min-h-dvh bg-[#F2F7F4] flex items-center justify-center text-sm font-bold text-[#0B3D2E]">
        Loading...
      </div>
    );
  }

  if (!profile) {
    return (
      <WelcomeAuthView
        onConnected={(p, f) => {
          setProfile(p);
          setFamily(f);
          setTab('home');
          setPermsOpen(true);
        }}
      />
    );
  }

  const activeAlarm = state?.activeAlarms[0] ?? null;
  const members = state?.members ?? [];
  const trails = state?.trails ?? {};
  const services = state?.services ?? [];
  const devices = state?.devices ?? [];
  const snapshots = state?.snapshots ?? [];

  return (
    <div className="min-h-dvh bg-[#F2F7F4] text-[#17221D]">
      {/* Case A: Sticky Amber Banner when Demo Google Maps Quota is Exceeded */}
      {gmpQuotaError && (
        <div
          className="sticky top-0 z-50 w-full bg-[#FEF3C7] border-b border-[#F59E0B] px-4 py-2.5 text-xs font-bold text-[#92400E] flex flex-wrap items-center justify-center gap-2 text-center"
          role="alert"
        >
          <AlertTriangle className="h-4 w-4 text-[#D97706] shrink-0" />
          <span>
            Google Maps Demo API quota reached or restricted. Map tiles may not load.
          </span>
          <a
            href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
            target="_blank"
            rel="noreferrer"
            className="underline text-[#78350F] inline-flex items-center gap-0.5"
          >
            Fix quota <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}

      {/* Startup Permissions Setup Modal */}
      <PermissionsSetupModal
        isOpen={permsOpen}
        onClose={closePermissionsModal}
        onLocationGranted={(lat, lng, acc) => {
          pushLocationFix(lat, lng, acc, true);
          showToast('Live GPS started!');
        }}
      />

      {/* Frozen Phone Full-Screen PIN Overlay */}
      {frozenDev && (
        <FrozenPhoneOverlay
          device={frozenDev}
          isSirenPlaying={sirenRinging}
          onToggleSiren={handleTestSiren}
          onUnlock={() => {
            const devToUnlock = frozenDev;
            sirenEngine.stop();
            setSirenRinging(false);
            setFrozenDev(null);
            void safeApi
              .sendDeviceAction({
                deviceId: devToUnlock.id,
                deviceName: devToUnlock.name,
                action: 'unlock',
                detail: 'Unlocked with PIN',
              })
              .then(() => refreshState())
              .catch(() => {});
            showToast('Phone unlocked.');
          }}
        />
      )}

      {/* LIVE FULL-SCREEN BROADCAST ALARM — rings on Parent + ALL Children! */}
      {activeAlarm && (
        <div className="fixed inset-0 z-50 bg-gradient-to-b from-[#E53950] to-[#9F1239] text-white flex flex-col items-center justify-center p-6 text-center gap-6">
          <div className="h-24 w-24 rounded-full bg-white/20 flex items-center justify-center animate-pulse">
            <ShieldAlert className="h-14 w-14 text-white" />
          </div>
          <div className="space-y-2">
            <h1 className="text-4xl font-extrabold tracking-tight uppercase">ALARM RINGING!</h1>
            <p className="text-xl font-bold text-white/95">
              {activeAlarm.triggeredByName} needs help
            </p>
            <p className="text-sm text-white/80">
              Ringing on all connected family phones
            </p>
          </div>

          <div className="w-full max-w-sm space-y-3">
            {activeAlarm.latitude !== null && activeAlarm.longitude !== null && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${activeAlarm.latitude},${activeAlarm.longitude}`}
                target="_blank"
                rel="noreferrer"
                className="w-full min-h-[52px] rounded-2xl bg-white/20 hover:bg-white/30 text-white font-extrabold text-sm flex items-center justify-center gap-2"
              >
                <MapPin className="h-5 w-5" />
                Open Location in Maps
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
            <a
              href="tel:15"
              className="w-full min-h-[52px] rounded-2xl bg-[#16A36A] hover:bg-[#128958] text-white font-extrabold text-sm flex items-center justify-center gap-2"
            >
              <Phone className="h-5 w-5" />
              Call Police (15)
            </a>
            <button
              type="button"
              onClick={() => void handleStopAllPhones()}
              className="w-full min-h-[60px] rounded-2xl bg-white text-[#E53950] font-extrabold text-lg shadow-xl cursor-pointer"
            >
              STOP ALARM (All Phones)
            </button>
          </div>
        </div>
      )}

      <MobileInstallModal isOpen={installOpen} onClose={() => setInstallOpen(false)} />

      {toast && (
        <div className="fixed top-20 right-4 left-4 sm:left-auto z-40 rounded-2xl bg-[#0B3D2E] text-white px-4 py-3 text-sm font-bold text-center shadow-lg">
          {toast}
        </div>
      )}

      {/* Simple Clean Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#D4E6DC]">
        <div className="mx-auto max-w-3xl px-4 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/aistudio/Karachi_Safe_App_Icon_8fced072.png"
              alt="Karachi SAFE"
              className="h-9 w-9 rounded-xl object-contain bg-[#EBFBF3] p-0.5 shrink-0"
            />
            <div className="min-w-0 leading-tight">
              <div className="text-sm font-extrabold text-[#0B3D2E] truncate">
                {profile.fullName}
              </div>
              <div className="text-[11px] font-bold text-[#16A36A] capitalize">
                {profile.role} {family ? `• ${family.familyCode}` : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPermsOpen(true)}
              className={`rounded-xl border px-2.5 py-2 text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                gpsStatus === 'active'
                  ? 'bg-[#EBFBF3] border-[#A8F5CF] text-[#0B3D2E]'
                  : 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'
              }`}
              title="Permissions"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Permissions</span>
            </button>
            <button
              type="button"
              onClick={() => setInstallOpen(true)}
              className="rounded-xl bg-[#EBFBF3] border border-[#A8F5CF] px-2.5 py-2 text-xs font-bold text-[#0B3D2E] inline-flex items-center gap-1 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5 text-[#16A36A]" />
              <span className="hidden sm:inline">Install</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="rounded-xl border border-[#DCEAE3] px-2.5 py-2 text-xs font-bold text-[#4B5F55] cursor-pointer"
              title="Exit / Switch"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-3xl px-4 pt-5 pb-28 space-y-5">
        {tab === 'home' && (
          <>
            {/* Quick Live GPS Banner */}
            <button
              type="button"
              onClick={() => setTab('map')}
              className="w-full rounded-2xl bg-[#0B3D2E] text-white px-4 py-3 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[#0f4f3c] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`h-3 w-3 rounded-full shrink-0 ${
                    gpsStatus === 'active'
                      ? 'bg-[#4ADE80] animate-pulse'
                      : gpsStatus === 'denied'
                        ? 'bg-[#F87171]'
                        : 'bg-[#FBBF24]'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-sm font-extrabold truncate">
                    {gpsStatus === 'active'
                      ? 'Live GPS Active — Open Family Map'
                      : gpsStatus === 'paused'
                        ? 'GPS Sharing Paused — Tap to Manage'
                        : gpsStatus === 'denied'
                          ? 'Allow GPS to Start Live Tracking'
                          : 'Connecting Live Family GPS Map...'}
                  </div>
                  <div className="text-[11px] text-white/75">
                    {members.filter((m) => m.location).length} of {members.length || 1} phone(s)
                    sharing live movement
                  </div>
                </div>
              </div>
              <MapIcon className="h-5 w-5 text-[#4ADE80] shrink-0" />
            </button>

            {/* HUGE ONE-TAP BROADCAST ALARM BUTTON */}
            <div className="rounded-3xl bg-white border border-[#D4E6DC] p-7 text-center space-y-4 shadow-xs">
              <button
                type="button"
                disabled={busyAlarm}
                onClick={() => void handleRingAllPhones()}
                className="mx-auto h-44 w-44 rounded-full bg-gradient-to-br from-[#F43F5E] to-[#E53950] text-white shadow-[0_14px_38px_rgba(229,57,80,0.38)] hover:scale-[1.03] active:scale-[0.98] transition flex flex-col items-center justify-center ring-8 ring-[#FFE4E6] cursor-pointer disabled:opacity-70"
              >
                <Bell className="h-12 w-12 mb-1" />
                <span className="text-2xl font-extrabold leading-tight">ALARM</span>
                <span className="text-[11px] font-bold text-white/90 mt-0.5">
                  {busyAlarm ? 'Ringing...' : 'Ring All Phones'}
                </span>
              </button>
              <p className="text-xs font-medium text-[#546B60]">
                Ek tap se Parent aur saare connected Child phones par alarm baj jayega.
              </p>
            </div>

            {/* Family Code Card */}
            {family && (
              <div className="rounded-3xl bg-[#EBFBF3] border border-[#A8F5CF] p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-[#0B3D2E]">
                    Family Code
                  </div>
                  <div className="font-mono-tabular text-3xl font-extrabold text-[#0B3D2E] tracking-wider">
                    {family.familyCode}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="rounded-2xl bg-white border border-[#16A36A]/30 px-4 py-2.5 text-sm font-bold text-[#0B3D2E] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="h-4 w-4 text-[#16A36A]" />
                    {copiedCode ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShareCode()}
                    className="rounded-2xl bg-[#16A36A] text-white px-4 py-2.5 text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="h-4 w-4" />
                    Share
                  </button>
                </div>
              </div>
            )}

            {/* Connected Family Members */}
            <div className="rounded-3xl bg-white border border-[#D4E6DC] p-5 space-y-3">
              <h2 className="text-base font-extrabold text-[#0B3D2E]">
                Connected Family ({members.length})
              </h2>
              {members.length === 0 ? (
                <p className="text-sm text-[#546B60]">
                  Share the Family Code above with your children to connect them here.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {members.map((m) => (
                    <div
                      key={m.memberId}
                      className="rounded-2xl border border-[#DCEAE3] bg-[#F8FBFA] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="h-10 w-10 rounded-full bg-[#A8F5CF] text-[#0B3D2E] font-extrabold text-sm flex items-center justify-center shrink-0">
                          {m.fullName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-[#17221D] truncate">
                            {m.fullName}
                          </div>
                          <div className="text-xs text-[#546B60] capitalize">
                            {m.role} • {m.location?.batteryPercent ?? '--'}% battery
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLocateOnMap(m.profileId)}
                          className="rounded-xl bg-[#EBFBF3] border border-[#A8F5CF] px-2.5 py-2 text-xs font-bold text-[#0B3D2E] inline-flex items-center gap-1 cursor-pointer"
                          title="Track on Live Map"
                        >
                          <MapPin className="h-3.5 w-3.5 text-[#16A36A]" />
                          <span className="hidden sm:inline">Live</span>
                        </button>
                        {profile.role === 'parent' && m.role === 'child' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await safeApi.removeMember(m.profileId);
                              void refreshState();
                            }}
                            className="rounded-xl p-2 text-[#80968A] hover:text-[#E53950] cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 3 Simple Emergency Call Buttons */}
            <div className="grid grid-cols-3 gap-2.5">
              {[
                {label: 'Police', num: '15'},
                {label: 'Rescue', num: '1122'},
                {label: 'Edhi', num: '115'},
              ].map((h) => (
                <a
                  key={h.num}
                  href={`tel:${h.num}`}
                  className="rounded-2xl bg-white border border-[#D4E6DC] hover:border-[#16A36A] p-3.5 text-center space-y-0.5"
                >
                  <div className="text-lg font-extrabold text-[#16A36A] font-mono-tabular">
                    {h.num}
                  </div>
                  <div className="text-xs font-bold text-[#17221D]">{h.label}</div>
                </a>
              ))}
            </div>
          </>
        )}

        {tab === 'map' && (
          <LiveFamilyGoogleMap
            myProfileId={profile.id}
            members={members}
            trails={trails}
            services={services}
            focusProfileId={focusProfileId}
            onClearFocus={() => setFocusProfileId(null)}
            mySharingEnabled={mySharingEnabled}
            onToggleMySharing={(enabled) => void handleToggleMySharing(enabled)}
            gpsStatus={gpsStatus}
            onRefreshGps={requestImmediateGps}
            onOpenPermissions={() => setPermsOpen(true)}
          />
        )}

        {tab === 'alarm' && (
          <div className="rounded-3xl bg-white border border-[#D4E6DC] p-6 space-y-5">
            <div>
              <h2 className="text-xl font-extrabold text-[#0B3D2E]">Family Alarm</h2>
              <p className="text-xs text-[#546B60] mt-0.5">
                Set alarm volume and ring all connected Parent &amp; Child phones at once.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm font-bold">
                <span className="inline-flex items-center gap-1.5 text-[#0B3D2E]">
                  {volume > 0 ? (
                    <Volume2 className="h-5 w-5 text-[#16A36A]" />
                  ) : (
                    <VolumeX className="h-5 w-5 text-[#E53950]" />
                  )}
                  Alarm Volume
                </span>
                <span className="font-mono-tabular text-[#16A36A]">{volume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolume(v);
                  sirenEngine.setVolume(v, 'siren');
                }}
                className="w-full accent-[#16A36A] h-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => void handleRingAllPhones()}
                className="min-h-[58px] rounded-2xl bg-[#E53950] hover:bg-[#C8233A] text-white font-extrabold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Bell className="h-5 w-5" />
                Ring ALL Family Phones
              </button>
              <button
                type="button"
                onClick={handleTestSiren}
                className="min-h-[58px] rounded-2xl bg-[#EBFBF3] border border-[#16A36A] text-[#0B3D2E] font-extrabold text-base cursor-pointer"
              >
                {sirenRinging ? 'Stop Sound' : 'Test Sound on This Phone'}
              </button>
            </div>

            {state && state.recentAlarms.length > 0 && (
              <div className="pt-4 border-t border-[#E2ECE7] space-y-2">
                <h3 className="text-sm font-extrabold text-[#0B3D2E]">Recent Alarms</h3>
                {state.recentAlarms.slice(0, 6).map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl bg-[#F8FBFA] border border-[#DCEAE3] px-3.5 py-2.5 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-[#17221D]">{a.triggeredByName}</span>
                    <span className="font-mono-tabular text-[#546B60]">
                      {new Date(a.createdAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      • {a.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === 'devices' && (
          <SimpleDevicesView
            currentProfileId={profile.id}
            devices={devices}
            onRefresh={() => void refreshState()}
            onOpenCamera={() => setTab('camera')}
            onLocateDevice={(ownerId) => handleLocateOnMap(ownerId)}
            onFreezeScreen={handleOpenFreeze}
            onToast={showToast}
          />
        )}

        {tab === 'camera' && (
          <SimpleCameraView
            devices={devices}
            snapshots={snapshots}
            currentCoords={coords}
            onUploaded={() => void refreshState()}
          />
        )}
      </main>

      {/* Clean 5-Tab Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#D4E6DC] pb-safe">
        <div className="mx-auto max-w-3xl grid grid-cols-5 h-16">
          {[
            {id: 'home' as SimpleTab, label: 'Home', icon: Home},
            {id: 'map' as SimpleTab, label: 'Map', icon: MapIcon},
            {id: 'alarm' as SimpleTab, label: 'Alarm', icon: Bell},
            {id: 'devices' as SimpleTab, label: 'Devices', icon: Smartphone},
            {id: 'camera' as SimpleTab, label: 'Camera', icon: Camera},
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-extrabold cursor-pointer ${
                  active
                    ? item.id === 'alarm'
                      ? 'text-[#E53950]'
                      : 'text-[#16A36A]'
                    : 'text-[#647B70]'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
