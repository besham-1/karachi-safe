import type {
  BatterySettings,
  EmergencyContact,
  EmergencyEvent,
  EncryptedVaultStats,
  GpsPoint,
  RegisteredDevice,
  SirenSettings,
  TheftCommand,
  UserProfile,
} from '../types/emergency';

const DB_NAME = 'karachi_safe_encrypted_vault';
const DB_VERSION = 1;
const STORE_KEYS = 'crypto_keys';
const STORE_RECORDS = 'encrypted_records';
const MASTER_KEY_ID = 'safe_aes_gcm_256_master';

interface EncryptedEnvelope {
  key: string;
  iv: string;
  ciphertext: string;
  byteLength: number;
  updatedAt: string;
  algorithm: 'AES-GCM-256';
}

export interface SafeVaultData {
  profile: UserProfile;
  contacts: EmergencyContact[];
  events: EmergencyEvent[];
  points: GpsPoint[];
  batterySettings: BatterySettings;
  sirenSettings: SirenSettings;
  devices: RegisteredDevice[];
  theftCommands: TheftCommand[];
  lastServerSyncAt: string | null;
  lastServerReachableAt: string | null;
}

export const DEFAULT_PROFILE: UserProfile = {
  fullName: 'Ali Ahmed',
  city: 'Karachi',
  bloodGroup: 'O+',
  liveSharingAuthorized: false,
};

export const DEFAULT_CONTACTS: EmergencyContact[] = [
  {
    id: 'contact-parent-1',
    name: 'Tariq Ahmed (Father)',
    relationship: 'Parent',
    phone: '+923002345678',
    verified: true,
    isPrimary: true,
    notifyBySms: true,
  },
  {
    id: 'contact-parent-2',
    name: 'Sana Tariq (Mother)',
    relationship: 'Parent',
    phone: '+923218765432',
    verified: true,
    isPrimary: false,
    notifyBySms: true,
  },
];

export const DEFAULT_BATTERY_SETTINGS: BatterySettings = {
  alert20Enabled: true,
  alert10Enabled: true,
  alert5Enabled: true,
};

export const DEFAULT_SIREN_SETTINGS: SirenSettings = {
  volume: 85,
  preset: 'siren',
  autoPlayOnSos: true,
  autoPlayOnFreeze: true,
  vibrateEnabled: true,
};

export const DEFAULT_DEVICES: RegisteredDevice[] = [
  {
    id: 'dev-ali-pixel',
    name: "Ali's Phone (This Device)",
    ownerName: 'Ali Ahmed',
    phone: '+923009876543',
    os: 'android',
    imeiLast4: '4821',
    isThisDevice: true,
    status: 'protected',
    batteryPercent: 84,
    lastSeenAt: new Date().toISOString(),
    lastKnownLocation: {
      id: 'init-loc-ali',
      latitude: 24.8138,
      longitude: 67.0299,
      accuracyMeters: 12,
      timestamp: new Date().toISOString(),
      source: 'fallback_reference',
      syncStatus: 'synced',
      recordedOffline: false,
    },
    lockMessage: 'This phone is reported lost via Karachi SAFE. Please call owner immediately.',
    lockCallbackNumber: '+923002345678',
    unlockPin: '1234',
    cameraSnapshots: [],
  },
  {
    id: 'dev-sana-iphone',
    name: "Sana's iPhone 15",
    ownerName: 'Sana Tariq',
    phone: '+923218765432',
    os: 'ios',
    imeiLast4: '7719',
    isThisDevice: false,
    status: 'protected',
    batteryPercent: 68,
    lastSeenAt: new Date(Date.now() - 1000 * 60 * 6).toISOString(),
    lastKnownLocation: {
      id: 'init-loc-sana',
      latitude: 24.8615,
      longitude: 67.0642,
      accuracyMeters: 18,
      timestamp: new Date(Date.now() - 1000 * 60 * 6).toISOString(),
      source: 'fallback_reference',
      syncStatus: 'synced',
      recordedOffline: false,
    },
    lockMessage: 'Lost phone — please call Tariq Ahmed immediately to return.',
    lockCallbackNumber: '+923002345678',
    unlockPin: '1234',
    cameraSnapshots: [],
  },
  {
    id: 'dev-tariq-galaxy',
    name: "Tariq's Galaxy A55",
    ownerName: 'Tariq Ahmed',
    phone: '+923002345678',
    os: 'android',
    imeiLast4: '3304',
    isThisDevice: false,
    status: 'protected',
    batteryPercent: 52,
    lastSeenAt: new Date(Date.now() - 1000 * 60 * 14).toISOString(),
    lastKnownLocation: {
      id: 'init-loc-tariq',
      latitude: 24.9207,
      longitude: 67.0931,
      accuracyMeters: 22,
      timestamp: new Date(Date.now() - 1000 * 60 * 14).toISOString(),
      source: 'fallback_reference',
      syncStatus: 'synced',
      recordedOffline: false,
    },
    lockMessage: 'Karachi SAFE Lost Mode active. Return to owner.',
    lockCallbackNumber: '+923218765432',
    unlockPin: '1234',
    cameraSnapshots: [],
  },
];

const VAULT_RECORD_KEY = 'safe_vault_snapshot';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHexPreview(bytes: Uint8Array, limit = 24): string {
  const slice = bytes.slice(0, limit);
  return Array.from(slice)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_KEYS)) {
        db.createObjectStore(STORE_KEYS, {keyPath: 'id'});
      }
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        db.createObjectStore(STORE_RECORDS, {keyPath: 'key'});
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
  });
}

async function getOrCreateMasterKey(db: IDBDatabase): Promise<CryptoKey> {
  const existing = await new Promise<CryptoKey | null>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYS, 'readonly');
    const store = tx.objectStore(STORE_KEYS);
    const req = store.get(MASTER_KEY_ID);
    req.onsuccess = () => resolve((req.result?.key as CryptoKey) ?? null);
    req.onerror = () => reject(req.error);
  });

  if (existing) {
    return existing;
  }

  const key = await crypto.subtle.generateKey(
    {name: 'AES-GCM', length: 256},
    false, // non-extractable hardware-bound browser key
    ['encrypt', 'decrypt'],
  );

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_KEYS, 'readwrite');
    const store = tx.objectStore(STORE_KEYS);
    const req = store.put({id: MASTER_KEY_ID, key, createdAt: new Date().toISOString()});
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });

  return key;
}

function hasWebCryptoAndIDB(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof indexedDB !== 'undefined' &&
    Boolean(window.crypto?.subtle)
  );
}

export function createInitialVaultData(): SafeVaultData {
  return {
    profile: {...DEFAULT_PROFILE},
    contacts: DEFAULT_CONTACTS.map((c) => ({...c})),
    events: [],
    points: [],
    batterySettings: {...DEFAULT_BATTERY_SETTINGS},
    sirenSettings: {...DEFAULT_SIREN_SETTINGS},
    devices: DEFAULT_DEVICES.map((d) => ({...d, cameraSnapshots: []})),
    theftCommands: [],
    lastServerSyncAt: null,
    lastServerReachableAt: null,
  };
}

export async function loadEncryptedVault(): Promise<{
  data: SafeVaultData;
  stats: EncryptedVaultStats;
}> {
  if (!hasWebCryptoAndIDB()) {
    return {
      data: createInitialVaultData(),
      stats: {
        algorithm: 'In-memory fallback (Web Crypto unavailable)',
        keyStorage: 'Session memory only',
        recordCount: 0,
        ciphertextBytes: 0,
        lastEncryptedWriteAt: null,
        sampleCipherPreview: 'Unavailable in this environment',
      },
    };
  }

  try {
    const db = await openDatabase();
    const key = await getOrCreateMasterKey(db);

    const envelope = await new Promise<EncryptedEnvelope | null>((resolve, reject) => {
      const tx = db.transaction(STORE_RECORDS, 'readonly');
      const store = tx.objectStore(STORE_RECORDS);
      const req = store.get(VAULT_RECORD_KEY);
      req.onsuccess = () => resolve((req.result as EncryptedEnvelope) ?? null);
      req.onerror = () => reject(req.error);
    });

    if (!envelope) {
      const initial = createInitialVaultData();
      const stats = await saveEncryptedVault(initial);
      db.close();
      return {data: initial, stats};
    }

    const iv = base64ToBytes(envelope.iv);
    const cipherBytes = base64ToBytes(envelope.ciphertext);
    const plainBuffer = await crypto.subtle.decrypt(
      {name: 'AES-GCM', iv: iv as BufferSource},
      key,
      cipherBytes as BufferSource,
    );
    const decoded = new TextDecoder().decode(plainBuffer);
    const parsed = JSON.parse(decoded) as Partial<SafeVaultData>;
    db.close();

    const data: SafeVaultData = {
      profile: {...DEFAULT_PROFILE, ...(parsed.profile ?? {})},
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : DEFAULT_CONTACTS,
      events: Array.isArray(parsed.events) ? parsed.events : [],
      points: Array.isArray(parsed.points) ? parsed.points : [],
      batterySettings: {...DEFAULT_BATTERY_SETTINGS, ...(parsed.batterySettings ?? {})},
      sirenSettings: {...DEFAULT_SIREN_SETTINGS, ...(parsed.sirenSettings ?? {})},
      devices: Array.isArray(parsed.devices) && parsed.devices.length > 0 ? parsed.devices : DEFAULT_DEVICES,
      theftCommands: Array.isArray(parsed.theftCommands) ? parsed.theftCommands : [],
      lastServerSyncAt: parsed.lastServerSyncAt ?? null,
      lastServerReachableAt: parsed.lastServerReachableAt ?? null,
    };

    return {
      data,
      stats: {
        algorithm: envelope.algorithm,
        keyStorage: 'Non-extractable CryptoKey in IndexedDB',
        recordCount: data.events.length + data.points.length + data.contacts.length,
        ciphertextBytes: envelope.byteLength,
        lastEncryptedWriteAt: envelope.updatedAt,
        sampleCipherPreview: bytesToHexPreview(cipherBytes, 20),
      },
    };
  } catch (err) {
    console.error('Failed to decrypt vault, initializing clean store:', err);
    const fallback = createInitialVaultData();
    return {
      data: fallback,
      stats: {
        algorithm: 'AES-GCM-256',
        keyStorage: 'Non-extractable CryptoKey in IndexedDB',
        recordCount: 0,
        ciphertextBytes: 0,
        lastEncryptedWriteAt: null,
        sampleCipherPreview: 'Initializing encrypted envelope',
      },
    };
  }
}

export async function saveEncryptedVault(data: SafeVaultData): Promise<EncryptedVaultStats> {
  if (!hasWebCryptoAndIDB()) {
    return {
      algorithm: 'In-memory fallback',
      keyStorage: 'Session memory only',
      recordCount: data.events.length + data.points.length + data.contacts.length,
      ciphertextBytes: 0,
      lastEncryptedWriteAt: new Date().toISOString(),
      sampleCipherPreview: 'Unavailable',
    };
  }

  const db = await openDatabase();
  const key = await getOrCreateMasterKey(db);

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const cipherBuffer = await crypto.subtle.encrypt(
    {name: 'AES-GCM', iv: iv as BufferSource},
    key,
    encoded as BufferSource,
  );
  const cipherBytes = new Uint8Array(cipherBuffer);
  const updatedAt = new Date().toISOString();

  const envelope: EncryptedEnvelope = {
    key: VAULT_RECORD_KEY,
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(cipherBytes),
    byteLength: cipherBytes.byteLength,
    updatedAt,
    algorithm: 'AES-GCM-256',
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readwrite');
    const store = tx.objectStore(STORE_RECORDS);
    const req = store.put(envelope);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });

  db.close();

  return {
    algorithm: envelope.algorithm,
    keyStorage: 'Non-extractable CryptoKey in IndexedDB',
    recordCount: data.events.length + data.points.length + data.contacts.length,
    ciphertextBytes: envelope.byteLength,
    lastEncryptedWriteAt: updatedAt,
    sampleCipherPreview: bytesToHexPreview(cipherBytes, 20),
  };
}

export async function wipeEncryptedVault(): Promise<void> {
  if (!hasWebCryptoAndIDB()) return;
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_RECORDS, 'readwrite');
    const req = tx.objectStore(STORE_RECORDS).clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
  db.close();
}
