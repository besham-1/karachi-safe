import {auth} from './firebase.ts';
import type {
  ConnectedFamilyMember,
  EmergencyServicePlace,
  LocationTrailPoint,
  SafeFamily,
  SafeProfile,
  ServerDevice,
  ServerEmergencyRecord,
  ServerTheftCommand,
} from '../types/safecity.ts';

const SESSION_UID_KEY = 'karachi_safe_session_uid_v2';

export function getSavedSessionUid(): string | null {
  try {
    return localStorage.getItem(SESSION_UID_KEY);
  } catch {
    return null;
  }
}

export function setSavedSessionUid(uid: string | null): void {
  try {
    if (uid) {
      localStorage.setItem(SESSION_UID_KEY, uid);
    } else {
      localStorage.removeItem(SESSION_UID_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export interface SimpleFamilyState {
  profile: SafeProfile;
  family: SafeFamily | null;
  members: ConnectedFamilyMember[];
  trails: Record<string, LocationTrailPoint[]>;
  services: EmergencyServicePlace[];
  activeAlarms: ServerEmergencyRecord[];
  recentAlarms: ServerEmergencyRecord[];
  devices: ServerDevice[];
  snapshots: ServerTheftCommand[];
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  try {
    await auth.authStateReady();
    if (auth.currentUser) {
      const token = await auth.currentUser.getIdToken();
      headers.set('Authorization', `Bearer ${token}`);
    }
  } catch {
    // Offline or not using Google Sign-In
  }

  const savedUid = getSavedSessionUid();
  if (savedUid && !headers.has('Authorization')) {
    headers.set('x-user-uid', savedUid);
  }

  const res = await fetch(path, {...options, headers});
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as {error?: string})?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const safeApi = {
  getMe: () => apiRequest<{profile: SafeProfile | null; family: SafeFamily | null}>('/api/me'),

  registerParent: (fullName: string) =>
    apiRequest<{profile: SafeProfile; family: SafeFamily}>('/api/auth/register-parent', {
      method: 'POST',
      body: JSON.stringify({fullName}),
    }),

  registerChild: (fullName: string, familyCode: string) =>
    apiRequest<{profile: SafeProfile; family: SafeFamily}>('/api/auth/register-child', {
      method: 'POST',
      body: JSON.stringify({fullName, familyCode}),
    }),

  getState: () => apiRequest<SimpleFamilyState>('/api/family/state'),

  ringFamilyAlarm: (payload: {
    category?: string;
    latitude?: number | null;
    longitude?: number | null;
    batteryPercent?: number | null;
  }) =>
    apiRequest<{ok: boolean; alarm: ServerEmergencyRecord; notifiedCount: number}>(
      '/api/family/alarm',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  stopFamilyAlarm: (alarmId?: string) =>
    apiRequest<{ok: boolean}>('/api/family/alarm/stop', {
      method: 'POST',
      body: JSON.stringify({alarmId}),
    }),

  updateMyLocation: (payload: {
    latitude: number;
    longitude: number;
    accuracyMeters?: number;
    batteryPercent?: number;
    isOnline?: boolean;
  }) =>
    apiRequest<{ok: boolean; trailRecorded?: boolean}>('/api/family/location', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  setSharingEnabled: (enabled: boolean) =>
    apiRequest<{ok: boolean; sharingEnabled: boolean}>('/api/family/sharing', {
      method: 'POST',
      body: JSON.stringify({enabled}),
    }),

  removeMember: (profileId: string) =>
    apiRequest<{ok: boolean}>(`/api/family/members/${encodeURIComponent(profileId)}`, {
      method: 'DELETE',
    }),

  addDevice: (payload: {name: string; ownerName?: string; phone?: string}) =>
    apiRequest<{ok: boolean; device: ServerDevice}>('/api/devices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteDevice: (id: string) =>
    apiRequest<{ok: boolean}>(`/api/devices/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  sendDeviceAction: (payload: {
    deviceId: string;
    deviceName: string;
    action: ServerTheftCommand['action'];
    detail?: string;
    snapshotDataUrl?: string;
    latitude?: number | null;
    longitude?: number | null;
  }) =>
    apiRequest<{ok: boolean; command: ServerTheftCommand; device?: ServerDevice}>(
      '/api/theft/command',
      {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey: `cmd-${payload.deviceId}-${payload.action}-${Date.now()}`,
          ...payload,
        }),
      },
    ),

  uploadCameraSnapshot: (payload: {
    deviceId?: string;
    snapshotDataUrl: string;
    facing: 'user' | 'environment';
    latitude?: number | null;
    longitude?: number | null;
  }) =>
    apiRequest<{ok: boolean; snapshot: ServerTheftCommand}>('/api/camera/snapshot', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getServices: () => apiRequest<{services: EmergencyServicePlace[]}>('/api/services'),
};
