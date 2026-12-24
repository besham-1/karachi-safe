import React from 'react';
import {
  Battery,
  Clock,
  CloudUpload,
  ExternalLink,
  MapPin,
  MessageSquare,
  RefreshCw,
  Satellite,
  Server,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  BatteryAlertTier,
  EmergencyEvent,
  EmergencyModeId,
  GpsPoint,
  SmsDeliveryStatus,
} from '../types/emergency';
import {
  formatDateTime,
  formatRelativeTime,
  getModeMeta,
  getOfflineAreaReference,
} from '../lib/formatters';
import {buildGoogleMapsLink, getSmsStatusLabel} from '../lib/smsFallback';
import {KarachiRoutePlot} from './KarachiRoutePlot';

interface ParentStatusViewProps {
  senderName: string;
  activeMode: EmergencyModeId;
  internetAvailable: boolean;
  cellularAvailable: boolean;
  gpsAvailable: boolean;
  lastKnownLocation: GpsPoint | null;
  points: GpsPoint[];
  lastServerConnectionAt: string | null;
  pendingEventsCount: number;
  pendingPointsCount: number;
  latestSmsStatus: SmsDeliveryStatus;
  latestEvent: EmergencyEvent | null;
  batteryLevel: number;
  batteryAlertTier: BatteryAlertTier;
  isSyncing: boolean;
  onSyncNow: () => void;
  onRefreshProbe: () => void;
  onOpenProtectionTab: () => void;
}

export const ParentStatusView: React.FC<ParentStatusViewProps> = ({
  senderName,
  activeMode,
  internetAvailable,
  cellularAvailable,
  gpsAvailable,
  lastKnownLocation,
  points,
  lastServerConnectionAt,
  pendingEventsCount,
  pendingPointsCount,
  latestSmsStatus,
  latestEvent,
  batteryLevel,
  batteryAlertTier,
  isSyncing,
  onSyncNow,
  onRefreshProbe,
  onOpenProtectionTab,
}) => {
  const modeMeta = getModeMeta(activeMode);
  const totalPending = pendingEventsCount + pendingPointsCount;

  const statusRows = [
    {
      label: 'Internet Status',
      value: internetAvailable ? 'Internet Connected' : 'Internet Disconnected',
      detail: internetAvailable
        ? 'Cloud SOS, live GPS sharing, and push notifications are active.'
        : cellularAvailable
          ? 'Mobile internet is off. Cellular network remains available for SMS SOS.'
          : 'No internet and no cellular network detected. Operating in local queue mode.',
      icon: internetAvailable ? Wifi : WifiOff,
      tone: internetAvailable ? 'ok' : cellularAvailable ? 'warn' : 'alert',
    },
    {
      label: 'GPS Availability',
      value: gpsAvailable ? 'GPS Available' : 'GPS Unavailable',
      detail: gpsAvailable
        ? 'Satellite location works independently of mobile internet.'
        : 'Waiting for hardware GPS fix or location permission. Offline internet does not disable GPS.',
      icon: Satellite,
      tone: gpsAvailable ? 'ok' : 'warn',
    },
    {
      label: 'Last Known Location',
      value: lastKnownLocation
        ? `${lastKnownLocation.latitude.toFixed(6)}, ${lastKnownLocation.longitude.toFixed(6)}`
        : 'No GPS coordinates yet',
      detail: lastKnownLocation
        ? `${getOfflineAreaReference(lastKnownLocation.latitude, lastKnownLocation.longitude)} · Accuracy ±${Math.round(lastKnownLocation.accuracyMeters)} m`
        : 'Trigger an SOS, start sharing, or capture a GPS fix to record coordinates.',
      icon: MapPin,
      tone: lastKnownLocation ? 'ok' : 'neutral',
      mono: Boolean(lastKnownLocation),
      mapUrl: lastKnownLocation
        ? buildGoogleMapsLink(lastKnownLocation.latitude, lastKnownLocation.longitude)
        : undefined,
    },
    {
      label: 'Last GPS Update',
      value: lastKnownLocation ? formatDateTime(lastKnownLocation.timestamp) : 'No update recorded',
      detail: lastKnownLocation
        ? `${formatRelativeTime(lastKnownLocation.timestamp)} · Source: ${
            lastKnownLocation.source === 'device_gps'
              ? 'Device GPS hardware'
              : 'Test Karachi reference fix'
          }`
        : 'Timestamps appear strictly from verified local GPS fixes.',
      icon: Clock,
      tone: lastKnownLocation ? 'neutral' : 'neutral',
      mono: Boolean(lastKnownLocation),
    },
    {
      label: 'Last Successful Server Connection',
      value: lastServerConnectionAt ? formatDateTime(lastServerConnectionAt) : 'Not connected yet',
      detail: lastServerConnectionAt
        ? `${formatRelativeTime(lastServerConnectionAt)} · Verified via live /api/health probe or sync receipt.`
        : 'Waiting for first successful response from SAFE server.',
      icon: Server,
      tone: lastServerConnectionAt && internetAvailable ? 'ok' : 'warn',
      mono: Boolean(lastServerConnectionAt),
    },
    {
      label: 'Pending Emergency Upload',
      value:
        totalPending > 0
          ? `${pendingEventsCount} SOS · ${pendingPointsCount} GPS pending`
          : 'No pending uploads',
      detail:
        totalPending > 0
          ? 'Encrypted records will upload automatically when internet returns. Idempotency prevents duplicates.'
          : 'All locally encrypted emergency records are synchronized with the server.',
      icon: CloudUpload,
      tone: totalPending > 0 ? 'warn' : 'ok',
      mono: true,
    },
    {
      label: 'SMS Status',
      value: getSmsStatusLabel(latestSmsStatus),
      detail:
        latestEvent?.smsStatusNote ||
        'SAFE never marks an SMS as delivered unless confirmed. Browser/iOS open the native SMS composer.',
      icon: MessageSquare,
      tone:
        latestSmsStatus === 'carrier_unavailable' || latestSmsStatus === 'failed'
          ? 'alert'
          : latestSmsStatus === 'composer_ready' ||
              latestSmsStatus === 'composer_opened_awaiting_user'
            ? 'warn'
            : 'neutral',
    },
  ];

  const toneText = {
    ok: 'text-[#14532D]',
    warn: 'text-[#92400E]',
    alert: 'text-[#B91C1C]',
    neutral: 'text-[#111812]',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#DDE2DD] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B554D]">
            <span className="font-semibold text-[#111812]">{senderName}</span>
            <span aria-hidden="true">·</span>
            <span>{modeMeta.shortName}: {modeMeta.title}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">Battery {Math.round(batteryLevel)}%</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111812] sm:text-3xl [text-wrap:balance]">
            Parent Offline Status Screen
          </h1>
          <p className="max-w-2xl text-sm text-[#4B554D]">
            Real-time view of device connectivity, independent GPS availability, last recorded coordinates, pending uploads, and honest SMS delivery status.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onRefreshProbe}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#C8D1C9] bg-white px-4 py-2 text-xs font-semibold text-[#111812] transition-colors hover:bg-[#F2F4F2] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Check server connection
          </button>
          <button
            type="button"
            disabled={!internetAvailable || isSyncing}
            onClick={onSyncNow}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              internetAvailable
                ? 'bg-[#15803D] text-white hover:bg-[#166534] cursor-pointer'
                : 'bg-[#DCE2DD] text-[#556057] cursor-not-allowed'
            }`}
          >
            <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
            {isSyncing ? 'Uploading...' : 'Upload pending'}
          </button>
        </div>
      </div>

      {/* Primary Status Grid */}
      <div className="overflow-hidden rounded-2xl border border-[#DDE2DD] bg-white">
        <div className="grid grid-cols-1 divide-y divide-[#EAEFEA] md:grid-cols-2 md:divide-y-0">
          {statusRows.map((row, idx) => {
            const Icon = row.icon;
            const addTopBorder = idx >= 2 ? 'md:border-t md:border-[#EAEFEA]' : '';
            const addRightBorder = idx % 2 === 0 ? 'md:border-r md:border-[#EAEFEA]' : '';
            return (
              <div
                key={row.label}
                className={`flex items-start gap-3.5 p-5 ${addTopBorder} ${addRightBorder} ${
                  idx === statusRows.length - 1 && statusRows.length % 2 === 1
                    ? 'md:col-span-2 md:border-r-0'
                    : ''
                }`}
              >
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F2F5F2] text-[#28312A]">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-[#556057]">{row.label}</div>
                  <div
                    className={`mt-1 text-base font-bold break-words ${toneText[row.tone as keyof typeof toneText]} ${
                      row.mono ? 'font-mono-tabular' : ''
                    }`}
                  >
                    {row.value}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#4B554D]">{row.detail}</p>
                  {row.mapUrl && (
                    <a
                      href={row.mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline"
                    >
                      Open location in Google Maps
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Offline Karachi Route Plot & Battery Summary */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#DDE2DD] bg-white p-6 lg:col-span-8">
          <KarachiRoutePlot points={points} lastKnownLocation={lastKnownLocation} />
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-[#DDE2DD] bg-white p-6 lg:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#111812]">Device Power & Active Mode</h2>
              <Battery className="h-4 w-4 text-[#4B554D]" aria-hidden="true" />
            </div>
            <div className="mt-4 font-mono-tabular text-4xl font-bold text-[#111812]">
              {Math.round(batteryLevel)}%
            </div>
            <div
              className={`mt-1 text-xs font-semibold ${
                batteryAlertTier === 'emergency_5'
                  ? 'text-[#B91C1C]'
                  : batteryAlertTier === 'critical_10' || batteryAlertTier === 'warning_20'
                    ? 'text-[#92400E]'
                    : 'text-[#15803D]'
              }`}
            >
              {batteryAlertTier === 'emergency_5'
                ? '5% Emergency Battery Warning'
                : batteryAlertTier === 'critical_10'
                  ? '10% Critical Battery Warning'
                  : batteryAlertTier === 'warning_20'
                    ? '20% Battery Warning'
                    : 'Normal battery reserve'}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#4B554D]">
              When battery falls below enabled warning thresholds, SAFE saves the last available GPS coordinates locally and attempts transmission only while power and connectivity remain. It cannot transmit after shutdown.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenProtectionTab}
            className="mt-6 min-h-[44px] w-full rounded-lg border border-[#111812] bg-white px-4 py-2.5 text-xs font-semibold text-[#111812] transition-colors hover:bg-[#F2F4F2] cursor-pointer"
          >
            Open SOS & Mode Controls
          </button>
        </div>
      </div>
    </div>
  );
};
