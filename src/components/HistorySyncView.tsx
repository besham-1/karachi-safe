import React, {useState} from 'react';
import {
  CheckCircle2,
  CloudUpload,
  CopyCheck,
  ExternalLink,
  Lock,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type {
  EmergencyEvent,
  EncryptedVaultStats,
  FamilyNotificationReceipt,
  GpsPoint,
} from '../types/emergency';
import {formatBytes, formatDateTime, formatShortTime} from '../lib/formatters';
import {buildGoogleMapsLink, getSmsStatusLabel} from '../lib/smsFallback';

interface HistorySyncViewProps {
  events: EmergencyEvent[];
  points: GpsPoint[];
  serverNotifications: FamilyNotificationReceipt[];
  vaultStats: EncryptedVaultStats;
  internetAvailable: boolean;
  isSyncing: boolean;
  lastDedupeSummary: string | null;
  onSyncNow: () => void;
  onReplayLastSyncTest: () => void;
  onDeleteEvent: (event: EmergencyEvent) => void;
  onClearAllLocal: () => void;
}

export const HistorySyncView: React.FC<HistorySyncViewProps> = ({
  events,
  points,
  serverNotifications,
  vaultStats,
  internetAvailable,
  isSyncing,
  lastDedupeSummary,
  onSyncNow,
  onReplayLastSyncTest,
  onDeleteEvent,
  onClearAllLocal,
}) => {
  const [activeTab, setActiveTab] = useState<'events' | 'gps' | 'notifications'>('events');
  const [confirmClear, setConfirmClear] = useState(false);

  const pendingEvents = events.filter((e) => e.syncStatus !== 'synced').length;
  const pendingPoints = points.filter((p) => p.syncStatus !== 'synced').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-[#DDE2DD] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B554D]">
            <span className="font-mono-tabular">{events.length} events</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{points.length} GPS fixes</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {pendingEvents + pendingPoints} pending upload
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111812] sm:text-3xl [text-wrap:balance]">
            Emergency History & Sync Vault
          </h1>
          <p className="max-w-2xl text-sm text-[#4B554D]">
            Review locally encrypted SOS events, offline GPS logs, cloud sync status, and idempotency-protected family notifications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {events.length > 0 && internetAvailable && (
            <button
              type="button"
              disabled={isSyncing}
              onClick={onReplayLastSyncTest}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#C8D1C9] bg-white px-4 py-2 text-xs font-semibold text-[#111812] transition-colors hover:bg-[#F2F4F2] cursor-pointer whitespace-nowrap"
            >
              <CopyCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Test duplicate replay
            </button>
          )}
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
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} aria-hidden="true" />
            {isSyncing ? 'Syncing...' : 'Sync now'}
          </button>
        </div>
      </div>

      {lastDedupeSummary && (
        <div
          className="flex items-center gap-2.5 rounded-xl border border-[#BBDFC4] bg-[#F1F9F3] px-4 py-3 text-xs font-medium text-[#14532D]"
          role="status"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{lastDedupeSummary}</span>
        </div>
      )}

      {/* Segmented View Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-[#E9EDE9] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('events')}
            className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'events'
                ? 'bg-white text-[#111812] shadow-sm'
                : 'text-[#4B554D] hover:text-[#111812]'
            }`}
          >
            SOS & Battery Events ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('gps')}
            className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'gps'
                ? 'bg-white text-[#111812] shadow-sm'
                : 'text-[#4B554D] hover:text-[#111812]'
            }`}
          >
            GPS Log ({points.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'notifications'
                ? 'bg-white text-[#111812] shadow-sm'
                : 'text-[#4B554D] hover:text-[#111812]'
            }`}
          >
            Family Receipts ({serverNotifications.length})
          </button>
        </div>

        {(events.length > 0 || points.length > 0) && (
          <div className="flex items-center gap-2">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllLocal();
                    setConfirmClear(false);
                  }}
                  className="min-h-[36px] rounded-lg bg-[#B91C1C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#991B1B] cursor-pointer"
                >
                  Confirm wipe local vault
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="min-h-[36px] rounded-lg border border-[#C8D1C9] bg-white px-3 py-1.5 text-xs font-semibold text-[#364038] cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 px-2 text-xs font-semibold text-[#556057] hover:text-[#B91C1C] cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear local history
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Data Surface */}
      <div className="overflow-hidden rounded-2xl border border-[#DDE2DD] bg-white">
        {activeTab === 'events' && (
          events.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <CloudUpload className="mx-auto h-7 w-7 text-[#8C978E]" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-bold text-[#111812]">No emergency events recorded</h2>
              <p className="mt-1 text-xs text-[#4B554D]">
                Activate SOS or test a critical battery threshold (20%, 10%, 5%) to see encrypted offline storage and sync recovery in action.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#EAEFEA] bg-[#F8F9F8] text-[#556057]">
                    <th className="px-5 py-3 font-semibold">Event / Time</th>
                    <th className="px-4 py-3 font-semibold">Mode</th>
                    <th className="px-4 py-3 font-semibold">Last Location</th>
                    <th className="px-4 py-3 font-semibold">SMS Status</th>
                    <th className="px-4 py-3 font-semibold">Sync & Dedupe</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEFEA]">
                  {events.map((evt) => (
                    <tr key={evt.id} className="hover:bg-[#FAFBF9]">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-[#111812]">
                          {evt.category}{' '}
                          <span className="font-normal text-[#556057]">
                            · {evt.kind === 'sos' ? evt.status : evt.kind.replace('_', ' ')}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono-tabular text-[11px] text-[#556057]">
                          {formatDateTime(evt.createdAt)} · {evt.idempotencyKey}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-[#28312A]">
                        {evt.modeAtTrigger.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3.5 font-mono-tabular text-[#28312A]">
                        {evt.location ? (
                          <a
                            href={buildGoogleMapsLink(evt.location.latitude, evt.location.longitude)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#15803D] hover:underline"
                          >
                            {evt.location.latitude.toFixed(4)}, {evt.location.longitude.toFixed(4)}
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="text-[#6E7A70]">Unavailable</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-[#28312A]">
                        {getSmsStatusLabel(evt.smsStatus)}
                      </td>
                      <td className="px-4 py-3.5">
                        <div
                          className={`font-semibold ${
                            evt.syncStatus === 'synced' ? 'text-[#14532D]' : 'text-[#92400E]'
                          }`}
                        >
                          {evt.syncStatus === 'synced' ? 'Synced' : 'Pending upload'}
                        </div>
                        {(evt.deduplicatedCount ?? 0) > 0 && (
                          <div className="text-[11px] text-[#556057]">
                            {evt.deduplicatedCount} duplicate replay{evt.deduplicatedCount === 1 ? '' : 's'} blocked
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteEvent(evt)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#556057] hover:bg-[#FEE2E2] hover:text-[#B91C1C] cursor-pointer"
                          aria-label={`Delete ${evt.category} record`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {activeTab === 'gps' && (
          points.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-bold text-[#111812]">No GPS coordinates recorded</p>
              <p className="mt-1 text-xs text-[#4B554D]">
                Coordinates are saved locally during active emergencies or authorized live sharing.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#EAEFEA] bg-[#F8F9F8] text-[#556057]">
                    <th className="px-5 py-3 font-semibold">Timestamp</th>
                    <th className="px-4 py-3 font-semibold">Coordinates</th>
                    <th className="px-4 py-3 font-semibold">Accuracy</th>
                    <th className="px-4 py-3 font-semibold">Recorded</th>
                    <th className="px-4 py-3 font-semibold">Sync Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEFEA]">
                  {[...points]
                    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                    .map((pt) => (
                      <tr key={pt.id} className="hover:bg-[#FAFBF9]">
                        <td className="px-5 py-3 font-mono-tabular text-[#111812]">
                          {formatDateTime(pt.timestamp)}
                        </td>
                        <td className="px-4 py-3 font-mono-tabular">
                          <a
                            href={buildGoogleMapsLink(pt.latitude, pt.longitude)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#15803D] hover:underline"
                          >
                            {pt.latitude.toFixed(6)}, {pt.longitude.toFixed(6)}
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        </td>
                        <td className="px-4 py-3 font-mono-tabular text-[#28312A]">
                          ±{Math.round(pt.accuracyMeters)} m
                        </td>
                        <td className="px-4 py-3 text-[#4B554D]">
                          {pt.recordedOffline ? 'Offline' : 'Online'} ·{' '}
                          {pt.source === 'device_gps' ? 'Device GPS' : 'Test fix'}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold ${
                              pt.syncStatus === 'synced' ? 'text-[#14532D]' : 'text-[#92400E]'
                            }`}
                          >
                            {pt.syncStatus === 'synced' ? 'Synced' : 'Pending upload'}
                          </span>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {activeTab === 'notifications' && (
          serverNotifications.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-bold text-[#111812]">No family notification receipts yet</p>
              <p className="mt-1 text-xs text-[#4B554D]">
                When SOS events synchronize with the server, deduplicated notification receipts for verified family members appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#EAEFEA] bg-[#F8F9F8] text-[#556057]">
                    <th className="px-5 py-3 font-semibold">Recipient</th>
                    <th className="px-4 py-3 font-semibold">Channel</th>
                    <th className="px-4 py-3 font-semibold">Message</th>
                    <th className="px-4 py-3 font-semibold">Delivered At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEFEA]">
                  {serverNotifications.map((n) => (
                    <tr key={n.id} className="hover:bg-[#FAFBF9]">
                      <td className="px-5 py-3">
                        <div className="font-semibold text-[#111812]">{n.recipientName}</div>
                        <div className="font-mono-tabular text-[11px] text-[#556057]">
                          {n.recipientPhone}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-[#28312A]">
                        {n.channel === 'push'
                          ? 'Family push'
                          : n.channel === 'nearby_helper'
                            ? 'Nearby helper alert'
                            : 'Recovery cloud sync'}
                      </td>
                      <td className="px-4 py-3 text-[#364038]">{n.messagePreview}</td>
                      <td className="px-4 py-3 font-mono-tabular text-[#14532D]">
                        {formatShortTime(n.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* Encrypted Vault Inspector */}
      <div className="rounded-2xl border border-[#DDE2DD] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <h2 className="text-sm font-bold text-[#111812]">
              Encrypted Storage Verification (At Rest)
            </h2>
          </div>
          <span className="font-mono-tabular text-xs text-[#4B554D]">
            {vaultStats.algorithm} · {formatBytes(vaultStats.ciphertextBytes)}
          </span>
        </div>
        <p className="mt-2 text-xs text-[#4B554D]">
          All emergency coordinates, contacts, and queued SOS records are encrypted client-side with a non-extractable Web Crypto key before writing to IndexedDB. No plaintext coordinates are written to localStorage.
        </p>
        <div className="mt-3 rounded-lg bg-[#F3F5F3] px-3.5 py-2.5 font-mono-tabular text-[11px] text-[#364038] break-all">
          Ciphertext sample (hex): {vaultStats.sampleCipherPreview}…
        </div>
      </div>
    </div>
  );
};
