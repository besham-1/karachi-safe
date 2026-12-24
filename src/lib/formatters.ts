import type {EmergencyModeId} from '../types/emergency';

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleTimeString('en-PK', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleString('en-PK', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function formatRelativeTime(iso: string | null | undefined, nowMs = Date.now()): string {
  if (!iso) return 'No record';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  const diffSec = Math.max(0, Math.floor((nowMs - d.getTime()) / 1000));
  if (diffSec < 5) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface KarachiLandmark {
  name: string;
  lat: number;
  lng: number;
}

// Offline reference landmarks for readable parent context without external geocoding
export const KARACHI_LANDMARKS: KarachiLandmark[] = [
  {name: 'Clifton Block 5', lat: 24.8138, lng: 67.0299},
  {name: 'Saddar / Empress Market', lat: 24.8607, lng: 67.0289},
  {name: 'Shahrah-e-Faisal / Nursery', lat: 24.8615, lng: 67.0642},
  {name: 'DHA Phase 6', lat: 24.7937, lng: 67.0643},
  {name: 'Gulshan-e-Iqbal', lat: 24.9207, lng: 67.0931},
  {name: 'Nazimabad', lat: 24.918, lng: 67.0312},
  {name: 'PECHS Block 2', lat: 24.8719, lng: 67.0581},
  {name: 'Korangi Industrial Area', lat: 24.8355, lng: 67.1312},
  {name: 'Jinnah International Airport', lat: 24.9065, lng: 67.1608},
  {name: 'North Nazimabad', lat: 24.9372, lng: 67.0423},
];

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getOfflineAreaReference(lat: number, lng: number): string {
  let closest = KARACHI_LANDMARKS[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const lm of KARACHI_LANDMARKS) {
    const dist = haversineKm(lat, lng, lm.lat, lm.lng);
    if (dist < bestDist) {
      bestDist = dist;
      closest = lm;
    }
  }
  if (bestDist <= 6) {
    return `Near ${closest.name} (${bestDist.toFixed(1)} km)`;
  }
  return 'Outside central Karachi landmark radius';
}

export function getModeMeta(mode: EmergencyModeId): {
  shortName: string;
  title: string;
  summary: string;
  tone: 'emerald' | 'amber' | 'red' | 'blue';
} {
  switch (mode) {
    case 'MODE_A':
      return {
        shortName: 'Mode A',
        title: 'Internet ON',
        summary: 'Live GPS, Cloud SOS, family push notifications, and nearby helper alerts are active.',
        tone: 'emerald',
      };
    case 'MODE_B':
      return {
        shortName: 'Mode B',
        title: 'Internet OFF · Cellular Available',
        summary: 'Offline GPS recording, encrypted local storage, and SMS emergency fallback are active.',
        tone: 'amber',
      };
    case 'MODE_C':
      return {
        shortName: 'Mode C',
        title: 'Internet OFF · No Cellular Network',
        summary: 'Offline GPS recording if hardware allows, encrypted local queue, and direct emergency calling.',
        tone: 'red',
      };
    case 'MODE_D':
      return {
        shortName: 'Mode D',
        title: 'Internet Restored',
        summary: 'Uploading queued offline records, deduplicating SOS events, notifying family, and resuming live tracking.',
        tone: 'blue',
      };
  }
}

export function createClientId(prefix: string): string {
  const random =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${random}`;
}
