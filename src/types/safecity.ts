export type SafeRole = 'parent' | 'child' | 'admin';

export interface SafeProfile {
  id: string;
  uid: string;
  role: SafeRole;
  fullName: string;
  email: string;
  phone: string;
  city: string;
  area: string;
  avatarUrl: string;
  isDemo: boolean;
  createdAt: string;
}

export interface SafeFamily {
  id: string;
  familyCode: string;
  parentProfileId: string;
  city: string;
  createdAt: string;
}

export interface FamilyMemberLocation {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  area: string;
  batteryPercent: number;
  isOnline: boolean;
  updatedAt: string;
}

export interface LocationTrailPoint {
  lat: number;
  lng: number;
  accuracyMeters: number;
  recordedAt: string;
}

export interface ConnectedFamilyMember {
  memberId: string;
  profileId: string;
  role: SafeRole;
  fullName: string;
  phone: string;
  area: string;
  isDemo: boolean;
  sharingEnabled: boolean;
  joinedAt: string;
  location: FamilyMemberLocation | null;
  hasActiveEmergency: boolean;
}

export interface ServerEmergencyRecord {
  id: string;
  idempotencyKey: string;
  familyId: string | null;
  triggeredByProfileId: string | null;
  triggeredByName: string;
  triggeredByRole: string;
  category: string;
  kind: string;
  status: 'active' | 'acknowledged' | 'responding' | 'resolved' | 'cancelled';
  isTestMode: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  area: string;
  batteryPercent: number | null;
  smsStatus: string;
  notes: string;
  acknowledgedByName: string | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export interface EmergencyNotificationRecord {
  id: string;
  emergencyId: string;
  familyId: string | null;
  recipientProfileId: string | null;
  recipientName: string;
  message: string;
  channel: string;
  read: boolean;
  createdAt: string;
}

export interface FamilyDashboardData {
  profile: SafeProfile;
  family: SafeFamily | null;
  members: ConnectedFamilyMember[];
  activeEmergencies: ServerEmergencyRecord[];
  recentEmergencies: ServerEmergencyRecord[];
  notifications: EmergencyNotificationRecord[];
}

export interface ServerDevice {
  id: string;
  ownerProfileId: string | null;
  familyId: string | null;
  name: string;
  ownerName: string;
  phone: string;
  os: 'android' | 'ios';
  imeiLast4: string;
  status: 'protected' | 'stolen' | 'locked' | 'frozen' | 'recovered';
  batteryPercent: number;
  latitude: number | null;
  longitude: number | null;
  area: string;
  lockMessage: string;
  lockCallbackNumber: string;
  unlockPin: string;
  lastSeenAt: string;
}

export interface ServerTheftCommand {
  id: string;
  idempotencyKey: string;
  deviceId: string;
  deviceName: string;
  action:
    | 'lock'
    | 'camera'
    | 'live_gps'
    | 'freeze'
    | 'siren'
    | 'unlock'
    | 'mark_stolen'
    | 'mark_recovered';
  status: string;
  detail: string;
  snapshotDataUrl: string;
  createdAt: string;
}

export type ServiceCategory =
  | 'hospital'
  | 'police'
  | 'ambulance'
  | 'fire'
  | 'pharmacy'
  | 'blood_bank';

export interface EmergencyServicePlace {
  id: string;
  name: string;
  category: ServiceCategory;
  area: string;
  address: string;
  phone: string;
  verified: boolean;
  latitude: number;
  longitude: number;
}

export interface IncidentReport {
  id: string;
  reporterProfileId: string | null;
  reporterName: string;
  isAnonymous: boolean;
  kind: 'accident' | 'crime';
  category: string;
  description: string;
  area: string;
  latitude: number | null;
  longitude: number | null;
  photoDataUrl: string;
  status: 'pending' | 'verified' | 'rejected' | 'resolved';
  isDemo: boolean;
  createdAt: string;
}

export interface BloodDonorRecord {
  id: string;
  profileId: string | null;
  fullName: string;
  bloodGroup: string;
  city: string;
  area: string;
  phone: string;
  available: boolean;
  lastDonationDate: string;
  isDemo: boolean;
  createdAt: string;
}

export interface ChatMessageRecord {
  id: string;
  familyId: string;
  emergencyId: string | null;
  senderProfileId: string | null;
  senderName: string;
  senderRole: string;
  content: string;
  createdAt: string;
}

export interface AdminOverviewData {
  counts: {
    users: number;
    parents: number;
    children: number;
    families: number;
    activeEmergencies: number;
    totalEmergencies: number;
    pendingIncidents: number;
    verifiedIncidents: number;
    resolvedIncidents: number;
    bloodDonors: number;
    devices: number;
  };
  emergencies: ServerEmergencyRecord[];
  incidents: IncidentReport[];
  logs: {
    id: string;
    actorName: string;
    actorRole: string;
    action: string;
    target: string;
    createdAt: string;
  }[];
}

export type AppScreen =
  | 'dashboard'
  | 'map'
  | 'sos'
  | 'theft'
  | 'report'
  | 'services'
  | 'women_safety'
  | 'blood_donors'
  | 'chat'
  | 'status'
  | 'history'
  | 'contacts'
  | 'admin'
  | 'settings';
