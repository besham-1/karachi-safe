import React, {useEffect, useRef, useState} from 'react';
import {
  Building2,
  Car,
  Check,
  CheckCircle2,
  ChevronRight,
  CloudLightning,
  Copy,
  Droplets,
  Flame,
  FlaskConical,
  HeartPulse,
  MapPin,
  MessageSquare,
  Mountain,
  Phone,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Siren,
  UserX,
  Volume2,
  Waves,
  WifiOff,
  Wrench,
  X,
  ZapOff,
} from 'lucide-react';
import {
  EMERGENCY_CATEGORIES,
  KARACHI_HELPLINES,
  type EmergencyCategory,
  type EmergencyContact,
  type EmergencyEvent,
  type EmergencyModeId,
  type GpsPoint,
  type SirenSettings,
} from '../types/emergency';
import {formatShortTime, getOfflineAreaReference} from '../lib/formatters';
import {
  detectPlatform,
  getSmsPlatformRestrictionNote,
  getSmsStatusLabel,
  getSmsTargets,
} from '../lib/smsFallback';
import {sirenEngine} from '../lib/sirenEngine';

interface SosAlertGridViewProps {
  activeMode: EmergencyModeId;
  internetAvailable: boolean;
  cellularAvailable: boolean;
  lastKnownLocation: GpsPoint | null;
  selectedCategory: EmergencyCategory;
  onSelectCategory: (cat: EmergencyCategory) => void;
  activeSos: EmergencyEvent | null;
  onTriggerSos: (cat?: EmergencyCategory) => void;
  onResolveSos: () => void;
  onCaptureDeviceGps: () => void;
  onOpenSmsComposer: (event: EmergencyEvent) => void;
  onConfirmSmsSent: (eventId: string) => void;
  contacts: EmergencyContact[];
  sirenSettings: SirenSettings;
  isSirenPlaying: boolean;
  onToggleSiren: () => void;
  onUpdateSirenSettings: (settings: SirenSettings) => void;
}

const CATEGORY_ICON_MAP: Record<
  EmergencyCategory,
  {icon: typeof HeartPulse; tint: string; color: string}
> = {
  Medical: {icon: HeartPulse, tint: 'bg-[#EFF6FF]', color: 'text-[#2563EB]'},
  Police: {icon: Shield, tint: 'bg-[#EEF2FF]', color: 'text-[#4338CA]'},
  Fire: {icon: Flame, tint: 'bg-[#FFF7ED]', color: 'text-[#EA580C]'},
  Accident: {icon: Car, tint: 'bg-[#FEFCE8]', color: 'text-[#CA8A04]'},
  Robbery: {icon: Siren, tint: 'bg-[#FFF1F2]', color: 'text-[#E11D48]'},
  Kidnapping: {icon: UserX, tint: 'bg-[#F5F3FF]', color: 'text-[#7C3AED]'},
  'Gas Leak': {icon: Flame, tint: 'bg-[#FFF7ED]', color: 'text-[#C2410C]'},
  Flood: {icon: Waves, tint: 'bg-[#ECFEFF]', color: 'text-[#0891B2]'},
  Earthquake: {icon: Mountain, tint: 'bg-[#F5F5F4]', color: 'text-[#57534E]'},
  Harassment: {icon: ShieldAlert, tint: 'bg-[#FDF2F8]', color: 'text-[#DB2777]'},
  'Power out': {icon: ZapOff, tint: 'bg-[#FEFCE8]', color: 'text-[#A16207]'},
  Structural: {icon: Building2, tint: 'bg-[#FFFBEB]', color: 'text-[#B45309]'},
  Hazmat: {icon: FlaskConical, tint: 'bg-[#F0FDFA]', color: 'text-[#0F766E]'},
  Stranded: {icon: Wrench, tint: 'bg-[#F1F5F9]', color: 'text-[#475569]'},
  Weather: {icon: CloudLightning, tint: 'bg-[#F0F9FF]', color: 'text-[#0284C7]'},
  Cyber: {icon: Droplets, tint: 'bg-[#F3E8FF]', color: 'text-[#9333EA]'},
  'General SOS': {icon: ShieldAlert, tint: 'bg-[#FFF1F2]', color: 'text-[#E11D48]'},
};

export const SosAlertGridView: React.FC<SosAlertGridViewProps> = ({
  activeMode,
  internetAvailable,
  cellularAvailable,
  lastKnownLocation,
  selectedCategory,
  onSelectCategory,
  activeSos,
  onTriggerSos,
  onResolveSos,
  onCaptureDeviceGps,
  onOpenSmsComposer,
  onConfirmSmsSent,
  contacts,
  sirenSettings,
  isSirenPlaying,
  onToggleSiren,
  onUpdateSirenSettings,
}) => {
  const [countdown, setCountdown] = useState<number | null>(null);
  const [copiedSms, setCopiedSms] = useState(false);
  const [locationConfirmed, setLocationConfirmed] = useState(false);
  const timerRef = useRef<number | null>(null);

  const smsTargets = getSmsTargets(contacts);
  const platform = detectPlatform();

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
    };
  }, []);

  const cancelCountdown = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setCountdown(null);
  };

  const startSosCountdown = () => {
    if (countdown !== null) return;
    setCountdown(3);
    sirenEngine.playShortBeep(sirenSettings.volume);
    let current = 3;
    timerRef.current = window.setInterval(() => {
      current -= 1;
      if (current <= 0) {
        cancelCountdown();
        onTriggerSos(selectedCategory);
      } else {
        setCountdown(current);
        sirenEngine.playShortBeep(sirenSettings.volume);
      }
    }, 950);
  };

  const handleConfirmLocation = () => {
    onCaptureDeviceGps();
    setLocationConfirmed(true);
    window.setTimeout(() => setLocationConfirmed(false), 2500);
  };

  const handleCopySms = async () => {
    if (!activeSos?.smsMessage) return;
    try {
      await navigator.clipboard.writeText(activeSos.smsMessage);
      setCopiedSms(true);
      window.setTimeout(() => setCopiedSms(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      {/* LEFT MAIN COLUMN — Faithful Middle Reference Screen */}
      <section className="space-y-4 lg:col-span-7">
        {/* Location Confirmation Card */}
        <div className="rounded-[1.75rem] bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F1F4F2] text-[#0D1410]">
                <MapPin className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold text-[#0D1410]">
                  {lastKnownLocation
                    ? getOfflineAreaReference(lastKnownLocation.latitude, lastKnownLocation.longitude)
                    : 'Waiting for GPS location'}
                </h1>
                <p className="mt-0.5 font-mono-tabular text-xs text-[#5B675E]">
                  {lastKnownLocation
                    ? `${lastKnownLocation.latitude.toFixed(5)}, ${lastKnownLocation.longitude.toFixed(5)} · ±${Math.round(lastKnownLocation.accuracyMeters)}m · Karachi`
                    : 'Internet offline does not disable device GPS'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleConfirmLocation}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F3F5F4] text-[#0D1410] hover:bg-[#E5EAE7] cursor-pointer"
              aria-label="Refresh GPS location"
            >
              <MapPin className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleConfirmLocation}
            className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-[#E11D48] px-5 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#BE123C] cursor-pointer"
          >
            {locationConfirmed ? (
              <>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Location Updated
              </>
            ) : (
              'Confirm Location'
            )}
          </button>
        </div>

        {/* 4x4 SOS Category Icon Grid */}
        <div className="rounded-[1.75rem] bg-[#F4F5F6] p-4 shadow-sm border border-[#E2E5E7]">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {EMERGENCY_CATEGORIES.map((cat) => {
              const entry = CATEGORY_ICON_MAP[cat] ?? CATEGORY_ICON_MAP['General SOS'];
              const Icon = entry.icon;
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onSelectCategory(cat)}
                  className={`flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-2xl p-3 text-center transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#E11D48] text-white shadow-md scale-[1.02]'
                      : 'bg-white text-[#1C2420] hover:bg-[#FAFBFB]'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                      isSelected ? 'bg-white/20 text-white' : `${entry.tint} ${entry.color}`
                    }`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="text-xs font-semibold leading-tight">{cat}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dual-Tone Bottom Countdown SOS Bar — Exact Reference Signature */}
        {!activeSos ? (
          <div className="countdown-slider-bar relative flex min-h-[64px] items-center justify-between rounded-full p-2 shadow-md">
            <button
              type="button"
              onClick={cancelCountdown}
              className="inline-flex min-h-[46px] items-center gap-1.5 rounded-full px-4 text-xs font-bold text-white cursor-pointer whitespace-nowrap sm:text-sm"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Cancel
            </button>

            <button
              type="button"
              onClick={countdown !== null ? cancelCountdown : startSosCountdown}
              className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-white bg-[#E11D48] font-mono-tabular text-xl font-extrabold text-white shadow-lg transition-transform active:scale-95 cursor-pointer"
              aria-label={countdown !== null ? `Countdown ${countdown}` : 'Start 3 second SOS countdown'}
            >
              {countdown ?? 3}
            </button>

            <button
              type="button"
              onClick={startSosCountdown}
              className="inline-flex min-h-[46px] items-center gap-1 rounded-full px-4 text-xs font-bold text-white cursor-pointer whitespace-nowrap sm:text-sm"
            >
              {countdown !== null ? `Sending in ${countdown}...` : 'Send SOS'}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="rounded-[1.75rem] border border-[#E11D48] bg-[#FFF1F2] p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="h-6 w-6 text-[#E11D48]" aria-hidden="true" />
                <div>
                  <div className="text-base font-extrabold text-[#881337]">
                    Active SOS · {activeSos.category}
                  </div>
                  <div className="text-xs text-[#9F1239]">
                    Triggered {formatShortTime(activeSos.createdAt)} ·{' '}
                    {activeSos.syncStatus === 'synced' ? 'Synced to cloud' : 'Encrypted local queue'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onResolveSos}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#0D1410] px-4 py-2 text-xs font-bold text-white hover:bg-[#1E2B22] cursor-pointer whitespace-nowrap"
              >
                <ShieldCheck className="h-4 w-4 text-[#4ADE80]" aria-hidden="true" />
                I am safe
              </button>
            </div>

            <div className="mt-4 rounded-2xl bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0D1410]">
                  SMS Status: {getSmsStatusLabel(activeSos.smsStatus)}
                </span>
                <button
                  type="button"
                  onClick={handleCopySms}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#E11D48] hover:underline cursor-pointer"
                >
                  {copiedSms ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedSms ? 'Copied' : 'Copy SMS'}
                </button>
              </div>
              <pre className="mt-2 whitespace-pre-wrap font-mono-tabular text-[11px] leading-relaxed text-[#253029]">
                {activeSos.smsMessage}
              </pre>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {cellularAvailable ? (
                <button
                  type="button"
                  onClick={() => onOpenSmsComposer(activeSos)}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-[#E11D48] px-4 text-xs font-bold text-white hover:bg-[#BE123C] cursor-pointer whitespace-nowrap"
                >
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                  Open SMS Composer ({smsTargets.length})
                </button>
              ) : (
                <div className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-full bg-white px-4 text-xs font-bold text-[#9F1239]">
                  <WifiOff className="h-4 w-4" aria-hidden="true" />
                  No cellular signal — dial emergency helpline
                </div>
              )}
              {activeSos.smsStatus === 'composer_opened_awaiting_user' && (
                <button
                  type="button"
                  onClick={() => onConfirmSmsSent(activeSos.id)}
                  className="min-h-[46px] rounded-full border border-[#E11D48] bg-white px-4 text-xs font-bold text-[#E11D48] cursor-pointer"
                >
                  Confirm Sent
                </button>
              )}
            </div>
            <p className="mt-2 text-[11px] text-[#881337]">
              {getSmsPlatformRestrictionNote(platform)}
            </p>
          </div>
        )}
      </section>

      {/* RIGHT COLUMN — Alert Volume + Offline Dispatch Info + Karachi Direct Dial */}
      <aside className="space-y-4 lg:col-span-5">
        {/* Alert Volume & Auto-Siren */}
        <div className="rounded-[1.75rem] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Volume2 className="h-4.5 w-4.5 text-[#E11D48]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#0D1410]">SOS Alert Volume</h2>
            </div>
            <span className="font-mono-tabular text-sm font-bold text-[#0D1410]">
              {sirenSettings.volume}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={sirenSettings.volume}
            onChange={(e) =>
              onUpdateSirenSettings({...sirenSettings, volume: Number(e.target.value)})
            }
            aria-label="SOS alert siren volume"
            className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-[#E5EAE6] accent-[#E11D48]"
          />
          <div className="mt-3 flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#36423A] cursor-pointer">
              <input
                type="checkbox"
                checked={sirenSettings.autoPlayOnSos}
                onChange={(e) =>
                  onUpdateSirenSettings({
                    ...sirenSettings,
                    autoPlayOnSos: e.target.checked,
                  })
                }
                className="accent-[#E11D48]"
              />
              Auto-sound siren on SOS
            </label>
            <button
              type="button"
              onClick={onToggleSiren}
              className={`min-h-[36px] rounded-full px-4 text-xs font-bold text-white cursor-pointer ${
                isSirenPlaying ? 'bg-[#0D1410]' : 'bg-[#E11D48]'
              }`}
            >
              {isSirenPlaying ? 'Stop' : 'Test'}
            </button>
          </div>
        </div>

        {/* Mode Notice */}
        <div className="rounded-[1.75rem] bg-white p-5 shadow-sm">
          <h2 className="text-sm font-bold text-[#0D1410]">
            Active Dispatch Mode · {activeMode.replace('_', ' ')}
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-[#4F5C53]">
            {internetAvailable
              ? 'Internet ON: Sends Cloud SOS, live GPS sharing, family push alerts, and nearby helper notifications.'
              : cellularAvailable
                ? 'Internet OFF (Cellular ON): Records encrypted GPS locally and prepares pre-filled native SMS to verified contacts.'
                : 'No Internet & No Cellular: Saves encrypted SOS locally and highlights direct emergency calling below.'}
          </p>
        </div>

        {/* Direct Emergency Calling */}
        <div className="rounded-[1.75rem] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[#0D1410]">Direct Emergency Calling</h2>
            <Phone className="h-4 w-4 text-[#E11D48]" aria-hidden="true" />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {KARACHI_HELPLINES.map((line) => (
              <a
                key={line.id}
                href={`tel:${line.number}`}
                className="flex min-h-[54px] flex-col justify-center rounded-2xl bg-[#FFF1F2] px-3.5 py-2 transition-colors hover:bg-[#FFE4E6]"
              >
                <span className="font-mono-tabular text-sm font-extrabold text-[#E11D48]">
                  {line.number}
                </span>
                <span className="truncate text-[11px] font-semibold text-[#3C2229]">
                  {line.label}
                </span>
              </a>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
};
