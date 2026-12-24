export type EmergencyModeId = 'MODE_A' | 'MODE_B' | 'MODE_C' | 'MODE_D';

export type NetworkSimulation = 'AUTO' | 'MODE_A' | 'MODE_B' | 'MODE_C';

export type EmergencyCategory =
  | 'Medical'
  | 'Police'
  | 'Fire'
  | 'Accident'
  | 'Robbery'
  | 'Kidnapping'
  | 'Gas Leak'
  | 'Flood'
  | 'Earthquake'
  | 'Harassment'
  | 'Power out'
  | 'Structural'
  | 'Hazmat'
  | 'Stranded'
  | 'Weather'
  | 'Cyber'
  | 'General SOS';

export type GpsSource = 'device_gps' | 'fallback_reference' | 'manual_pin';

export type SmsDeliveryStatus =
  | 'not_required'
  | 'composer_ready'
  | 'composer_opened_awaiting_user'
  | 'sent_unconfirmed'
  | 'carrier_unavailable'
  | 'failed';

export type SyncStatus = 'pending_upload' | 'syncing' | 'synced' | 'deduplicated';

export type BatteryAlertTier = 'none' | 'warning_20' | 'critical_10' | 'emergency_5';

export interface GpsPoint {
  id: string;
  eventId?: string;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  timestamp: string;
  source: GpsSource;
  speedMps?: number | null;
  headingDeg?: number | null;
  syncStatus: SyncStatus;
  recordedOffline: boolean;
}

export interface EmergencyContact {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  verified: boolean;
  isPrimary: boolean;
  notifyBySms: boolean;
}

export interface EmergencyEvent {
  id: string;
  idempotencyKey: string;
  senderName: string;
  category: EmergencyCategory;
  kind: 'sos' | 'battery_emergency' | 'battery_critical' | 'battery_warning' | 'checkin';
  status: 'active' | 'resolved';
  createdAt: string;
  resolvedAt?: string;
  modeAtTrigger: EmergencyModeId;
  location: GpsPoint | null;
  smsStatus: SmsDeliveryStatus;
  smsMessage: string;
  smsRecipients: string[];
  smsStatusNote?: string;
  syncStatus: SyncStatus;
  cloudSyncedAt?: string;
  familyNotifiedAt?: string;
  nearbyHelpersAlerted: boolean;
  batteryLevelPercent: number | null;
  notes?: string;
  deduplicatedCount?: number;
}

export interface BatterySettings {
  alert20Enabled: boolean;
  alert10Enabled: boolean;
  alert5Enabled: boolean;
}

export type SirenPreset = 'siren' | 'pulse' | 'chime';

export interface SirenSettings {
  volume: number; // 0 - 100
  preset: SirenPreset;
  autoPlayOnSos: boolean;
  autoPlayOnFreeze: boolean;
  vibrateEnabled: boolean;
}

export interface UserProfile {
  fullName: string;
  city: string;
  bloodGroup?: string;
  liveSharingAuthorized: boolean;
}

export type TheftDeviceStatus = 'protected' | 'stolen' | 'locked' | 'frozen' | 'recovered';

export type TheftCommandAction =
  | 'lock'
  | 'camera'
  | 'live_gps'
  | 'freeze'
  | 'siren'
  | 'unlock'
  | 'mark_stolen'
  | 'mark_recovered';

export interface CameraEvidence {
  id: string;
  deviceId: string;
  capturedAt: string;
  facing: 'user' | 'environment';
  dataUrl: string;
  latitude?: number;
  longitude?: number;
  note: string;
}

export interface RegisteredDevice {
  id: string;
  name: string;
  ownerName: string;
  phone: string;
  os: 'android' | 'ios';
  imeiLast4: string;
  isThisDevice: boolean;
  status: TheftDeviceStatus;
  batteryPercent: number;
  lastSeenAt: string;
  lastKnownLocation: GpsPoint | null;
  lockMessage: string;
  lockCallbackNumber: string;
  unlockPin: string;
  cameraSnapshots: CameraEvidence[];
}

export interface TheftCommand {
  id: string;
  idempotencyKey: string;
  deviceId: string;
  deviceName: string;
  action: TheftCommandAction;
  status: 'queued_offline' | 'executed_local' | 'sent_to_server' | 'failed';
  createdAt: string;
  detail: string;
}

export interface FamilyNotificationReceipt {
  id: string;
  eventId: string;
  idempotencyKey: string;
  recipientName: string;
  recipientPhone: string;
  channel: 'push' | 'cloud_sync' | 'nearby_helper';
  status: 'delivered' | 'queued';
  createdAt: string;
  messagePreview: string;
}

export interface SyncBatchRequest {
  events: EmergencyEvent[];
  points: GpsPoint[];
  contacts: EmergencyContact[];
  theftCommands?: TheftCommand[];
  clientTimestamp: string;
}

export interface SyncBatchResponse {
  ok: boolean;
  serverTime: string;
  acceptedEventIds: string[];
  deduplicatedEventIds: string[];
  acceptedPointIds: string[];
  deduplicatedPointIds: string[];
  acceptedTheftCommandIds?: string[];
  dispatchedNotifications: FamilyNotificationReceipt[];
  totalServerEvents: number;
  totalServerPoints: number;
}

export interface ServerStateSnapshot {
  serverTime: string;
  events: EmergencyEvent[];
  points: GpsPoint[];
  notifications: FamilyNotificationReceipt[];
  theftCommands?: TheftCommand[];
  totalEvents: number;
  totalPoints: number;
}

export interface EncryptedVaultStats {
  algorithm: string;
  keyStorage: string;
  recordCount: number;
  ciphertextBytes: number;
  lastEncryptedWriteAt: string | null;
  sampleCipherPreview: string;
}

export interface EmergencyHelpline {
  id: string;
  label: string;
  number: string;
  description: string;
}

export const KARACHI_HELPLINES: EmergencyHelpline[] = [
  {
    id: 'madadgar',
    label: 'Police Madadgar',
    number: '15',
    description: 'Sindh Police rapid emergency response',
  },
  {
    id: 'rescue',
    label: 'Rescue 1122',
    number: '1122',
    description: 'Medical, fire, and disaster rescue',
  },
  {
    id: 'edhi',
    label: 'Edhi Ambulance',
    number: '115',
    description: '24/7 ambulance & emergency relief',
  },
  {
    id: 'chhipa',
    label: 'Chhipa Helpline',
    number: '1020',
    description: 'Emergency ambulance service Karachi',
  },
  {
    id: 'cplc',
    label: 'CPLC Karachi',
    number: '1102',
    description: 'Citizens-Police Liaison Committee',
  },
  {
    id: 'child',
    label: 'Child Protection',
    number: '1121',
    description: 'Sindh Child Protection Authority',
  },
];

export const EMERGENCY_CATEGORIES: EmergencyCategory[] = [
  'Medical',
  'Police',
  'Fire',
  'Accident',
  'Robbery',
  'Kidnapping',
  'Gas Leak',
  'Flood',
  'Earthquake',
  'Harassment',
  'Power out',
  'Structural',
  'Hazmat',
  'Stranded',
  'Weather',
  'Cyber',
];
