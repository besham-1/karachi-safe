import {
  boolean,
  doublePrecision,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(),
  role: text('role').notNull().default('parent'), // 'parent' | 'child' | 'admin'
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').default(''),
  city: text('city').notNull().default('Karachi'),
  area: text('area').default('Clifton'),
  avatarUrl: text('avatar_url').default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const families = pgTable('families', {
  id: uuid('id').defaultRandom().primaryKey(),
  familyCode: text('family_code').notNull().unique(),
  parentProfileId: uuid('parent_profile_id')
    .references(() => profiles.id, {onDelete: 'cascade'})
    .notNull(),
  city: text('city').notNull().default('Karachi'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const familyMembers = pgTable('family_members', {
  id: uuid('id').defaultRandom().primaryKey(),
  familyId: uuid('family_id')
    .references(() => families.id, {onDelete: 'cascade'})
    .notNull(),
  profileId: uuid('profile_id')
    .references(() => profiles.id, {onDelete: 'cascade'})
    .notNull(),
  role: text('role').notNull().default('child'), // 'parent' | 'child'
  status: text('status').notNull().default('connected'), // 'connected' | 'removed'
  sharingEnabled: boolean('sharing_enabled').notNull().default(true),
  joinedAt: timestamp('joined_at').defaultNow().notNull(),
});

export const emergencyContacts = pgTable('emergency_contacts', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id')
    .references(() => profiles.id, {onDelete: 'cascade'})
    .notNull(),
  name: text('name').notNull(),
  relationship: text('relationship').notNull().default('Family'),
  phone: text('phone').notNull(),
  verified: boolean('verified').notNull().default(true),
  isPrimary: boolean('is_primary').notNull().default(false),
  notifyBySms: boolean('notify_by_sms').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emergencies = pgTable('emergencies', {
  id: uuid('id').defaultRandom().primaryKey(),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  familyId: uuid('family_id').references(() => families.id, {onDelete: 'set null'}),
  triggeredByProfileId: uuid('triggered_by_profile_id').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  triggeredByName: text('triggered_by_name').notNull(),
  triggeredByRole: text('triggered_by_role').notNull().default('child'),
  category: text('category').notNull().default('General SOS'),
  kind: text('kind').notNull().default('sos'), // 'sos' | 'accident' | 'battery_emergency' | 'checkin'
  status: text('status').notNull().default('active'), // 'active' | 'acknowledged' | 'responding' | 'resolved' | 'cancelled'
  isTestMode: boolean('is_test_mode').notNull().default(false),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  accuracyMeters: integer('accuracy_meters'),
  area: text('area').default('Karachi'),
  batteryPercent: integer('battery_percent'),
  smsStatus: text('sms_status').default('not_required'),
  notes: text('notes').default(''),
  acknowledgedByName: text('acknowledged_by_name'),
  acknowledgedAt: timestamp('acknowledged_at'),
  resolvedAt: timestamp('resolved_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emergencyLocations = pgTable('emergency_locations', {
  id: uuid('id').defaultRandom().primaryKey(),
  clientPointId: text('client_point_id').notNull().unique(),
  emergencyId: uuid('emergency_id').references(() => emergencies.id, {onDelete: 'set null'}),
  profileId: uuid('profile_id').references(() => profiles.id, {onDelete: 'set null'}),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  accuracyMeters: integer('accuracy_meters').notNull().default(15),
  recordedOffline: boolean('recorded_offline').notNull().default(false),
  recordedAt: timestamp('recorded_at').defaultNow().notNull(),
});

export const familyLocations = pgTable('family_locations', {
  id: uuid('id').defaultRandom().primaryKey(),
  familyId: uuid('family_id')
    .references(() => families.id, {onDelete: 'cascade'})
    .notNull(),
  profileId: uuid('profile_id')
    .references(() => profiles.id, {onDelete: 'cascade'})
    .notNull()
    .unique(),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
  accuracyMeters: integer('accuracy_meters').notNull().default(15),
  area: text('area').default('Karachi'),
  batteryPercent: integer('battery_percent').default(80),
  isOnline: boolean('is_online').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const emergencyNotifications = pgTable('emergency_notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  emergencyId: uuid('emergency_id')
    .references(() => emergencies.id, {onDelete: 'cascade'})
    .notNull(),
  familyId: uuid('family_id').references(() => families.id, {onDelete: 'set null'}),
  recipientProfileId: uuid('recipient_profile_id').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  recipientName: text('recipient_name').notNull(),
  message: text('message').notNull(),
  channel: text('channel').notNull().default('family_alert'),
  read: boolean('read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const incidents = pgTable('incidents', {
  id: uuid('id').defaultRandom().primaryKey(),
  reporterProfileId: uuid('reporter_profile_id').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  reporterName: text('reporter_name').notNull().default('Anonymous Citizen'),
  isAnonymous: boolean('is_anonymous').notNull().default(false),
  kind: text('kind').notNull().default('accident'), // 'accident' | 'crime'
  category: text('category').notNull(),
  description: text('description').notNull(),
  area: text('area').notNull().default('Clifton'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  photoDataUrl: text('photo_data_url').default(''),
  status: text('status').notNull().default('pending'), // 'pending' | 'verified' | 'rejected' | 'resolved'
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emergencyServices = pgTable('emergency_services', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(), // 'hospital' | 'police' | 'ambulance' | 'fire' | 'pharmacy' | 'blood_bank'
  area: text('area').notNull(),
  address: text('address').notNull(),
  phone: text('phone').notNull(),
  verified: boolean('verified').notNull().default(true),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
});

export const bloodDonors = pgTable('blood_donors', {
  id: uuid('id').defaultRandom().primaryKey(),
  profileId: uuid('profile_id').references(() => profiles.id, {onDelete: 'set null'}),
  fullName: text('full_name').notNull(),
  bloodGroup: text('blood_group').notNull(),
  city: text('city').notNull().default('Karachi'),
  area: text('area').notNull().default('Gulshan-e-Iqbal'),
  phone: text('phone').notNull(),
  available: boolean('available').notNull().default(true),
  lastDonationDate: text('last_donation_date').default(''),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const messages = pgTable('messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  familyId: uuid('family_id')
    .references(() => families.id, {onDelete: 'cascade'})
    .notNull(),
  emergencyId: uuid('emergency_id').references(() => emergencies.id, {onDelete: 'set null'}),
  senderProfileId: uuid('sender_profile_id').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  senderName: text('sender_name').notNull(),
  senderRole: text('sender_role').notNull().default('parent'),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const devices = pgTable('devices', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerProfileId: uuid('owner_profile_id').references(() => profiles.id, {onDelete: 'set null'}),
  familyId: uuid('family_id').references(() => families.id, {onDelete: 'set null'}),
  name: text('name').notNull(),
  ownerName: text('owner_name').notNull(),
  phone: text('phone').notNull(),
  os: text('os').notNull().default('android'),
  imeiLast4: text('imei_last4').notNull().default('0000'),
  status: text('status').notNull().default('protected'), // 'protected' | 'stolen' | 'locked' | 'frozen' | 'recovered'
  batteryPercent: integer('battery_percent').notNull().default(80),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  area: text('area').default('Karachi'),
  lockMessage: text('lock_message').default(
    'This device is protected by Karachi SAFE. Please return to owner.',
  ),
  lockCallbackNumber: text('lock_callback_number').default(''),
  unlockPin: text('unlock_pin').notNull().default('1234'),
  lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
});

export const theftCommands = pgTable('theft_commands', {
  id: uuid('id').defaultRandom().primaryKey(),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  deviceId: uuid('device_id')
    .references(() => devices.id, {onDelete: 'cascade'})
    .notNull(),
  deviceName: text('device_name').notNull(),
  action: text('action').notNull(), // 'lock' | 'camera' | 'live_gps' | 'freeze' | 'siren' | 'unlock' | 'mark_stolen' | 'mark_recovered'
  status: text('status').notNull().default('sent_to_server'),
  detail: text('detail').default(''),
  snapshotDataUrl: text('snapshot_data_url').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const activityLogs = pgTable('activity_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').notNull().default('system'),
  action: text('action').notNull(),
  target: text('target').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
