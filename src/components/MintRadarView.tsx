import React, {useRef, useState} from 'react';
import {
  Battery,
  BatteryCharging,
  BatteryWarning,
  CheckCircle2,
  ChevronRight,
  ChevronsDown,
  Lock,
  Mic,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  AlertTriangle,
} from 'lucide-react';
import {
  type BatteryAlertTier,
  type BatterySettings,
  type EmergencyModeId,
  type EncryptedVaultStats,
  type GpsPoint,
  type NetworkSimulation,
  type SirenPreset,
  type SirenSettings,
} from '../types/emergency';
import {
  KARACHI_LANDMARKS,
  formatBytes,
  formatShortTime,
  getModeMeta,
  getOfflineAreaReference,
} from '../lib/formatters';
import {PWAInstallButton} from './PWAInstallButton';

interface MintRadarViewProps {
  activeMode: EmergencyModeId;
  networkSimulation: NetworkSimulation;
  onSelectNetworkSimulation: (sim: NetworkSimulation) => void;
  internetAvailable: boolean;
  cellularAvailable: boolean;
  gpsAvailable: boolean;
  lastKnownLocation: GpsPoint | null;
  points: GpsPoint[];
  onCaptureDeviceGps: () => void;
  onSelectLandmark: (name: string, lat: number, lng: number) => void;
  onHoldSosComplete: () => void;
  onCheckIn: () => void;
  onOpenAlertGrid: () => void;
  onOpenTheftView: () => void;
  onOpenStatusView: () => void;
  sirenSettings: SirenSettings;
  isSirenPlaying: boolean;
  onUpdateSirenSettings: (settings: SirenSettings) => void;
  onToggleSiren: () => void;
  batteryLevel: number;
  batteryCharging: boolean;
  batterySupported: boolean;
  batterySimulated: boolean;
  batterySettings: BatterySettings;
  batteryAlertTier: BatteryAlertTier;
  onUpdateBatterySettings: (settings: BatterySettings) => void;
  onSetSimulatedBattery: (level: number | null) => void;
  verifiedContactsCount: number;
  pendingTotalCount: number;
  stolenDevicesCount: number;
  vaultStats: EncryptedVaultStats;
  recoveryBanner: string | null;
  onDismissRecoveryBanner: () => void;
  activeSosExists: boolean;
}

export const MintRadarView: React.FC<MintRadarViewProps> = ({
  activeMode,
  networkSimulation,
  onSelectNetworkSimulation,
  internetAvailable,
  cellularAvailable,
  gpsAvailable,
  lastKnownLocation,
  points,
  onCaptureDeviceGps,
  onSelectLandmark,
  onHoldSosComplete,
  onCheckIn,
  onOpenAlertGrid,
  onOpenTheftView,
  onOpenStatusView,
  sirenSettings,
  isSirenPlaying,
  onUpdateSirenSettings,
  onToggleSiren,
  batteryLevel,
  batteryCharging,
  batterySupported,
  batterySimulated,
  batterySettings,
  batteryAlertTier,
  onUpdateBatterySettings,
  onSetSimulatedBattery,
  verifiedContactsCount,
  pendingTotalCount,
  stolenDevicesCount,
  vaultStats,
  recoveryBanner,
  onDismissRecoveryBanner,
  activeSosExists,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showModeFilter, setShowModeFilter] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const holdTimerRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);
  const holdCompletedRef = useRef(false);

  const modeMeta = getModeMeta(activeMode);

  // Honest readiness index computed from actual protection state
  const readinessScore = Math.min(
    100,
    (gpsAvailable ? 30 : 0) +
      (verifiedContactsCount > 0 ? 25 : 0) +
      (vaultStats.ciphertextBytes > 0 ? 20 : 10) +
      (batteryLevel > 15 ? 15 : 5) +
      (internetAvailable ? 10 : cellularAvailable ? 6 : 2),
  );

  const currentAreaLabel = lastKnownLocation
    ? getOfflineAreaReference(lastKnownLocation.latitude, lastKnownLocation.longitude)
        .replace(/^Near\s+/, '')
        .replace(/\s+\([^)]+\)$/, '')
    : 'Karachi SAFE';

  const filteredLandmarks = KARACHI_LANDMARKS.filter((lm) =>
    lm.name.toLowerCase().includes(searchQuery.trim().toLowerCase()),
  );

  const beginHold = () => {
    holdCompletedRef.current = false;
    if (holdTimerRef.current !== null) return;
    holdStartRef.current = performance.now();
    holdTimerRef.current = window.setInterval(() => {
      const elapsed = performance.now() - holdStartRef.current;
      const pct = Math.min(100, Math.round((elapsed / 1200) * 100));
      setHoldProgress(pct);
      if (pct >= 100) {
        holdCompletedRef.current = true;
        stopHold();
        onHoldSosComplete();
      }
    }, 30);
  };

  const stopHold = () => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldProgress(0);
  };

  const toggleOfflineSlide = () => {
    if (activeMode === 'MODE_B' || activeMode === 'MODE_C') {
      onSelectNetworkSimulation('AUTO');
    } else {
      onSelectNetworkSimulation('MODE_B');
    }
  };

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (holdProgress / 100) * ringCircumference;

  const coordDisplay = lastKnownLocation
    ? `${Math.abs(lastKnownLocation.latitude).toFixed(4)}° ${lastKnownLocation.latitude >= 0 ? 'N' : 'S'}  ${Math.abs(lastKnownLocation.longitude).toFixed(4)}° ${lastKnownLocation.longitude >= 0 ? 'E' : 'W'}`
    : '24.8607° N  67.0289° E · Tap radar to pin';

  const presetOptions: {id: SirenPreset; label: string}[] = [
    {id: 'siren', label: 'Siren'},
    {id: 'pulse', label: 'Pulse'},
    {id: 'chime', label: 'Chime'},
  ];

  const simModes: {id: NetworkSimulation; label: string}[] = [
    {id: 'AUTO', label: 'Auto'},
    {id: 'MODE_A', label: 'Mode A'},
    {id: 'MODE_B', label: 'Mode B'},
    {id: 'MODE_C', label: 'Mode C'},
  ];

  return (
    <div className="space-y-5">
      {recoveryBanner && (
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3 text-xs font-semibold text-[#14532D] shadow-sm border border-[#BBDFC4]"
          role="status"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
            <span>{recoveryBanner}</span>
          </div>
          <button
            type="button"
            onClick={onDismissRecoveryBanner}
            className="text-[#15803D] underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* DOMINANT MINT RADAR CARD — Mirrors Reference Screens 1 & 3 */}
        <section className="mint-radar-canvas relative flex flex-col items-center justify-between overflow-hidden rounded-[2rem] px-5 py-6 text-center shadow-sm sm:px-8 sm:py-8 lg:col-span-7">
          {/* Top Slide Control + Install Mobile App Button */}
          <div className="flex w-full flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={toggleOfflineSlide}
              className="inline-flex min-h-[48px] w-full max-w-[260px] items-center justify-between rounded-full bg-white/65 p-1.5 pr-5 text-sm font-semibold text-[#0D1410] backdrop-blur-md transition-colors hover:bg-white/85 cursor-pointer"
              title="Switch between live auto mode and offline SMS protection mode"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0D1410] text-white shrink-0">
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="flex-1 text-center text-xs font-semibold tracking-tight sm:text-sm">
                {internetAvailable ? 'Slide for Offline Mode' : 'Offline Mode · Tap Online'}
              </span>
            </button>
            <PWAInstallButton />
          </div>

          {/* Location Heading & Safety Index */}
          <div className="mt-5 space-y-1">
            <h1 className="text-3xl font-extrabold tracking-tight text-[#0D1410] sm:text-4xl [text-wrap:balance]">
              {currentAreaLabel}
            </h1>
            <p className="text-xs font-semibold text-[#1B3A26] sm:text-sm">
              Safety Index {readinessScore}% · {modeMeta.shortName} ·{' '}
              {internetAvailable ? 'Online' : cellularAvailable ? 'SMS Only' : 'No Signal'}
            </p>
          </div>

          {/* Search Destination Bar */}
          <div className="relative mt-5 w-full max-w-md">
            <div className="flex min-h-[48px] items-center gap-2 rounded-full bg-white/85 px-4 shadow-sm backdrop-blur-md">
              <Search className="h-4 w-4 shrink-0 text-[#47554B]" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Where are you going today?"
                className="w-full bg-transparent text-sm text-[#0D1410] placeholder:text-[#5B6B60] focus:outline-none"
                aria-label="Search Karachi location"
              />
              <button
                type="button"
                onClick={() => setShowModeFilter((v) => !v)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#0D1410] hover:bg-[#E7F6EC] cursor-pointer shrink-0"
                aria-label="Toggle offline mode filter"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            </div>

            {searchQuery.trim().length > 0 && (
              <div className="absolute right-0 left-0 z-20 mt-2 max-h-52 overflow-y-auto rounded-2xl border border-[#CFEAD7] bg-white p-1.5 text-left shadow-lg">
                {filteredLandmarks.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-[#556057]">No matching Karachi area</div>
                ) : (
                  filteredLandmarks.map((lm) => (
                    <button
                      key={lm.name}
                      type="button"
                      onClick={() => {
                        onSelectLandmark(lm.name, lm.lat, lm.lng);
                        setSearchQuery('');
                      }}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold text-[#0D1410] hover:bg-[#ECFBF1] cursor-pointer"
                    >
                      <span>{lm.name}</span>
                      <span className="font-mono-tabular text-[11px] text-[#4B5E51]">
                        {lm.lat.toFixed(4)}, {lm.lng.toFixed(4)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}

            {showModeFilter && (
              <div className="mt-2 inline-flex flex-wrap items-center justify-center gap-1 rounded-full bg-white/85 p-1 shadow-sm">
                {simModes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectNetworkSimulation(m.id)}
                    className={`min-h-[32px] rounded-full px-3 text-xs font-semibold transition-colors cursor-pointer ${
                      networkSimulation === m.id
                        ? 'bg-[#0D1410] text-white'
                        : 'text-[#2D3E33] hover:bg-[#E7F6EC]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* LIVE ROTATING EMERALD RADAR */}
          <div className="relative my-6 flex h-[270px] w-[270px] items-center justify-center sm:h-[310px] sm:w-[310px]">
            <svg viewBox="0 0 320 320" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <defs>
                <radialGradient id="radar-glow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.6" />
                  <stop offset="55%" stopColor="#6EE79D" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#34D373" stopOpacity="0.1" />
                </radialGradient>
                <linearGradient id="radar-sweep-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#16A34A" stopOpacity="0" />
                  <stop offset="100%" stopColor="#16A34A" stopOpacity="0.48" />
                </linearGradient>
              </defs>

              <circle cx="160" cy="160" r="150" fill="url(#radar-glow)" />
              <circle cx="160" cy="160" r="122" fill="none" stroke="#16A34A" strokeOpacity="0.2" strokeWidth="1" />
              <circle cx="160" cy="160" r="92" fill="none" stroke="#16A34A" strokeOpacity="0.25" strokeWidth="1" />
              <circle cx="160" cy="160" r="62" fill="none" stroke="#16A34A" strokeOpacity="0.32" strokeWidth="1" />

              {/* Subtle offline topographic line hints */}
              <path d="M55 180 Q 115 110 185 150 T 275 115" fill="none" stroke="#15803D" strokeOpacity="0.16" strokeWidth="1.5" />
              <path d="M70 225 Q 145 190 210 210 T 265 170" fill="none" stroke="#15803D" strokeOpacity="0.14" strokeWidth="1.2" />

              {/* Crosshairs */}
              <line x1="160" y1="15" x2="160" y2="305" stroke="#16A34A" strokeOpacity="0.12" strokeWidth="1" />
              <line x1="15" y1="160" x2="305" y2="160" stroke="#16A34A" strokeOpacity="0.12" strokeWidth="1" />

              {/* Sweeping emerald cone */}
              <g className="animate-radar-sweep">
                <path
                  d="M160 160 L160 16 A144 144 0 0 1 286 92 Z"
                  fill="url(#radar-sweep-grad)"
                />
                <line
                  x1="160"
                  y1="160"
                  x2="286"
                  y2="92"
                  stroke="#16A34A"
                  strokeOpacity="0.65"
                  strokeWidth="2"
                />
              </g>

              {/* Recent GPS points plotted inside radar */}
              {points.slice(-6).map((pt, i) => {
                const angle = ((pt.latitude * 1000 + pt.longitude * 1000 + i * 63) % 360) * (Math.PI / 180);
                const radius = 58 + ((i * 19) % 52);
                const px = 160 + Math.cos(angle) * radius;
                const py = 160 + Math.sin(angle) * radius;
                return (
                  <circle
                    key={pt.id}
                    cx={px}
                    cy={py}
                    r="4.5"
                    fill={pt.syncStatus === 'pending_upload' ? '#D97706' : '#15803D'}
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                );
              })}
            </svg>

            {/* Center Tactile Hold-For-SOS Button */}
            <button
              type="button"
              onPointerDown={beginHold}
              onPointerUp={stopHold}
              onPointerLeave={stopHold}
              onPointerCancel={stopHold}
              onClick={() => {
                if (holdCompletedRef.current) {
                  holdCompletedRef.current = false;
                  return;
                }
                onCaptureDeviceGps();
              }}
              className="relative z-10 flex h-24 w-24 items-center justify-center rounded-full bg-white shadow-xl transition-transform active:scale-95 cursor-pointer"
              aria-label="Hold 1.2 seconds for SOS or tap to capture GPS fix"
            >
              <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke={activeSosExists ? '#FECACA' : '#DCFCE7'}
                  strokeWidth="5"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke={activeSosExists ? '#DC2626' : '#E11D48'}
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              {activeSosExists ? (
                <ShieldAlert className="h-9 w-9 text-[#DC2626]" aria-hidden="true" />
              ) : (
                <Mic className="h-8 w-8 text-[#0D1410]" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Numeric Accuracy / Battery Readout mirroring screen 3 */}
          <div className="mb-3 flex items-baseline justify-center gap-4">
            <div>
              <div className="font-mono-tabular text-3xl font-extrabold tracking-tight text-[#0D1410]">
                {lastKnownLocation ? `±${Math.round(lastKnownLocation.accuracyMeters)}` : '--'}
                <span className="ml-0.5 text-sm font-bold text-[#1B3A26]">m</span>
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#264D34]">
                GPS accuracy
              </div>
            </div>
            <div className="h-8 w-px bg-[#0D1410]/15" aria-hidden="true" />
            <div>
              <div className="font-mono-tabular text-3xl font-extrabold tracking-tight text-[#0D1410]">
                {Math.round(batteryLevel)}
                <span className="ml-0.5 text-sm font-bold text-[#1B3A26]">%</span>
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#264D34]">
                Power left
              </div>
            </div>
          </div>

          {/* HOLD FOR SOS + CHECK IN + Down chevron */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onOpenAlertGrid}
              className="block w-full text-sm font-extrabold tracking-[0.08em] text-[#0D1410] hover:text-[#B91C1C] cursor-pointer"
            >
              {activeSosExists ? 'SOS ACTIVE — TAP TO MANAGE' : 'HOLD FOR SOS'}
            </button>
            <button
              type="button"
              onClick={onCheckIn}
              className="text-xs font-bold tracking-[0.08em] text-[#173623] hover:text-[#0D1410] cursor-pointer"
            >
              CHECK IN
            </button>
            <div className="pt-1">
              <button
                type="button"
                onClick={onOpenAlertGrid}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#0D1410] hover:bg-white/50 cursor-pointer"
                aria-label="Open SOS Alert categories"
              >
                <ChevronsDown className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Live Coordinate Readout */}
          <div className="mt-2 font-mono-tabular text-[11px] font-medium text-[#1D4029]">
            {coordDisplay}
          </div>
        </section>

        {/* RIGHT UTILITY COLUMN — Siren Volume, Theft Shortcut, Offline Modes, Battery */}
        <aside className="flex flex-col justify-between gap-4 lg:col-span-5">
          {/* Anti-Theft Quick Launch Card */}
          <div className="rounded-[1.75rem] bg-white p-5 shadow-sm border border-[#E2E6E3]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0D1410]">
                  Stolen Phone Protection (Theft)
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#526056]">
                  Select which mobile device was stolen to trigger Lock Phone, Camera Capture, Live GPS, or Freeze Phone.
                </p>
              </div>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FFF1F2] text-[#E11D48]">
                <Smartphone className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFF2F0] pt-3.5">
              <span className="text-xs font-semibold text-[#3B483F]">
                {stolenDevicesCount > 0
                  ? `${stolenDevicesCount} device reported stolen`
                  : 'All registered devices protected'}
              </span>
              <button
                type="button"
                onClick={onOpenTheftView}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#0D1410] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#1F2D24] cursor-pointer whitespace-nowrap"
              >
                Open Theft Panel
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* SOS Alert Volume & Siren Mixer */}
          <div className="rounded-[1.75rem] bg-white p-5 shadow-sm border border-[#E2E6E3]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {sirenSettings.volume === 0 ? (
                  <VolumeX className="h-4.5 w-4.5 text-[#7A867D]" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4.5 w-4.5 text-[#E11D48]" aria-hidden="true" />
                )}
                <h2 className="text-base font-bold text-[#0D1410]">
                  SOS Alert Volume & Siren
                </h2>
              </div>
              <span className="font-mono-tabular text-sm font-bold text-[#0D1410]">
                {sirenSettings.volume}%
              </span>
            </div>

            <div className="mt-3">
              <input
                type="range"
                min={0}
                max={100}
                value={sirenSettings.volume}
                onChange={(e) =>
                  onUpdateSirenSettings({
                    ...sirenSettings,
                    volume: Number(e.target.value),
                  })
                }
                aria-label="SOS alert siren volume"
                className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[#E5EAE6] accent-[#E11D48]"
              />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1 rounded-full bg-[#F1F4F2] p-1">
                {presetOptions.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      onUpdateSirenSettings({...sirenSettings, preset: p.id})
                    }
                    className={`min-h-[30px] rounded-full px-3 text-xs font-semibold cursor-pointer ${
                      sirenSettings.preset === p.id
                        ? 'bg-white text-[#0D1410] shadow-sm'
                        : 'text-[#526056] hover:text-[#0D1410]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onToggleSiren}
                className={`min-h-[38px] rounded-full px-4 py-1.5 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap ${
                  isSirenPlaying
                    ? 'bg-[#0D1410] hover:bg-[#1F2D24]'
                    : 'bg-[#E11D48] hover:bg-[#BE123C]'
                }`}
              >
                {isSirenPlaying ? 'Stop Siren' : 'Test Siren'}
              </button>
            </div>
          </div>

          {/* Battery Emergency Protection Card */}
          <div className="rounded-[1.75rem] bg-white p-5 shadow-sm border border-[#E2E6E3]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0D1410]">
                  Battery Warning Protection
                </h2>
                <p className="mt-0.5 text-xs text-[#526056]">
                  {batterySimulated
                    ? 'Simulated test power level'
                    : batterySupported
                      ? 'Live device Battery Status API'
                      : 'Test thresholds manually below'}
                </p>
              </div>
              {batteryCharging ? (
                <BatteryCharging className="h-5 w-5 text-[#16A34A]" aria-hidden="true" />
              ) : batteryLevel <= 10 ? (
                <BatteryWarning className="h-5 w-5 text-[#E11D48]" aria-hidden="true" />
              ) : (
                <Battery className="h-5 w-5 text-[#0D1410]" aria-hidden="true" />
              )}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {[100, 20, 10, 5].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => onSetSimulatedBattery(pct === 100 ? null : pct)}
                    className={`min-h-[32px] rounded-full px-3 font-mono-tabular text-xs font-bold cursor-pointer ${
                      Math.round(batteryLevel) === pct && batterySimulated
                        ? 'bg-[#0D1410] text-white'
                        : 'bg-[#F1F4F2] text-[#28332C] hover:bg-[#E2E8E4]'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
              <span
                className={`text-xs font-bold ${
                  batteryAlertTier === 'emergency_5'
                    ? 'text-[#E11D48]'
                    : batteryAlertTier !== 'none'
                      ? 'text-[#B45309]'
                      : 'text-[#16A34A]'
                }`}
              >
                {batteryAlertTier === 'emergency_5'
                  ? '5% Emergency'
                  : batteryAlertTier === 'critical_10'
                    ? '10% Critical'
                    : batteryAlertTier === 'warning_20'
                      ? '20% Warning'
                      : 'Healthy'}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#3B483F]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={batterySettings.alert20Enabled}
                  onChange={(e) =>
                    onUpdateBatterySettings({...batterySettings, alert20Enabled: e.target.checked})
                  }
                  className="accent-[#16A34A]"
                />
                20%
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={batterySettings.alert10Enabled}
                  onChange={(e) =>
                    onUpdateBatterySettings({...batterySettings, alert10Enabled: e.target.checked})
                  }
                  className="accent-[#D97706]"
                />
                10%
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={batterySettings.alert5Enabled}
                  onChange={(e) =>
                    onUpdateBatterySettings({...batterySettings, alert5Enabled: e.target.checked})
                  }
                  className="accent-[#E11D48]"
                />
                5% Critical
              </label>
            </div>
            <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-snug text-[#5B675E]">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-[#B45309]" aria-hidden="true" />
              Saves last GPS before power loss; never transmits after device shuts down.
            </p>
          </div>

          {/* Connectivity & Vault Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.5rem] bg-white px-5 py-4 shadow-sm border border-[#E2E6E3]">
            <div className="flex items-center gap-3">
              {internetAvailable ? (
                <Wifi className="h-4.5 w-4.5 text-[#16A34A]" aria-hidden="true" />
              ) : (
                <WifiOff className="h-4.5 w-4.5 text-[#B45309]" aria-hidden="true" />
              )}
              <div className="text-xs">
                <div className="font-bold text-[#0D1410]">
                  {pendingTotalCount > 0
                    ? `${pendingTotalCount} queued offline`
                    : 'Vault synced'}
                  {' · '}
                  <Lock className="inline h-3 w-3 text-[#16A34A]" aria-hidden="true" />{' '}
                  {formatBytes(vaultStats.ciphertextBytes)}
                </div>
                <div className="text-[#556159]">
                  Last fix: {lastKnownLocation ? formatShortTime(lastKnownLocation.timestamp) : 'Waiting'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenStatusView}
                className="min-h-[36px] rounded-full bg-[#EFF3F0] px-3.5 text-xs font-bold text-[#0D1410] hover:bg-[#E1E8E3] cursor-pointer whitespace-nowrap"
              >
                Status
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
