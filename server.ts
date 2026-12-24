import crypto from 'crypto';
import {and, desc, eq, inArray, sql} from 'drizzle-orm';
import express, {type Request, type Response} from 'express';
import path from 'path';
import {fileURLToPath} from 'url';
import {db} from './src/db/index.ts';
import {
  devices,
  emergencies,
  emergencyLocations,
  emergencyNotifications,
  emergencyServices,
  families,
  familyLocations,
  familyMembers,
  profiles,
  theftCommands,
} from './src/db/schema.ts';
import {ensurePublicServicesSeed} from './src/db/seed.ts';
import {type AuthRequest, optionalAuth} from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ALLOWED_THEFT_ACTIONS = new Set([
  'lock',
  'camera',
  'live_gps',
  'freeze',
  'siren',
  'unlock',
  'mark_stolen',
  'mark_recovered',
]);

function isValidCoord(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function sanitizeString(value: unknown, maxLen = 400): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function generateSimpleFamilyCode(): string {
  // Short, easy-to-share 6-character code (e.g. SAFE-4829)
  const num = crypto.randomInt(1000, 9999);
  return `SAFE-${num}`;
}

function apiError(context: string, err: unknown): string {
  console.error(`[API Error] ${context}:`, err);
  return 'Something went wrong. Please try again.';
}

type ProfileRow = typeof profiles.$inferSelect;

async function resolveProfile(req: AuthRequest): Promise<ProfileRow | null> {
  if (req.user?.uid) {
    const rows = await db.select().from(profiles).where(eq(profiles.uid, req.user.uid)).limit(1);
    return rows[0] ?? null;
  }
  const userUid = req.headers['x-user-uid'];
  if (typeof userUid === 'string' && userUid.trim().length >= 8 && userUid.trim().length <= 100) {
    const rows = await db.select().from(profiles).where(eq(profiles.uid, userUid.trim())).limit(1);
    return rows[0] ?? null;
  }
  return null;
}

async function getProfileFamily(profile: ProfileRow) {
  if (profile.role === 'parent') {
    const owned = await db
      .select()
      .from(families)
      .where(eq(families.parentProfileId, profile.id))
      .limit(1);
    if (owned[0]) return owned[0];
  }
  const membership = await db
    .select()
    .from(familyMembers)
    .where(and(eq(familyMembers.profileId, profile.id), eq(familyMembers.status, 'connected')))
    .limit(1);
  if (!membership[0]) return null;
  const famRows = await db
    .select()
    .from(families)
    .where(eq(families.id, membership[0].familyId))
    .limit(1);
  return famRows[0] ?? null;
}

async function createApp() {
  const app = express();
  app.use(express.json({limit: '6mb'}));

  app.use('/api', async (req: Request, _res: Response, next) => {
    if (req.path === '/health') {
      next();
      return;
    }
    try {
      await ensurePublicServicesSeed();
    } catch (err) {
      console.error('Public seed error:', err);
    }
    next();
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const [famCount] = await db.select({count: sql<number>`count(*)::int`}).from(families);
      const [devCount] = await db.select({count: sql<number>`count(*)::int`}).from(devices);
      res.json({
        ok: true,
        service: 'karachi-safe',
        serverTime: new Date().toISOString(),
        families: famCount?.count ?? 0,
        devices: devCount?.count ?? 0,
      });
    } catch (err) {
      console.error('Health check failed:', err);
      res.status(503).json({ok: false, error: 'Database unavailable'});
    }
  });

  // Current user session
  app.get('/api/me', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const profile = await resolveProfile(req);
      if (!profile) {
        res.json({profile: null, family: null});
        return;
      }
      const family = await getProfileFamily(profile);
      res.json({profile, family});
    } catch (err) {
      res.status(500).json({error: apiError('getMe', err)});
    }
  });

  // Simple Parent signup — just Name! Returns permanent short Family Code
  app.post('/api/auth/register-parent', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const fullName = sanitizeString(req.body?.fullName, 80) || req.user?.name || '';
      if (!fullName) {
        res.status(400).json({error: 'Please enter your name.'});
        return;
      }

      const uid = req.user?.uid ?? `parent-${crypto.randomUUID()}`;
      const email = req.user?.email ?? `${uid}@karachisafe.local`;

      let [profile] = await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1);
      if (!profile) {
        [profile] = await db
          .insert(profiles)
          .values({
            uid,
            role: 'parent',
            fullName,
            email,
            phone: sanitizeString(req.body?.phone, 32),
            city: 'Karachi',
            area: 'Karachi',
            isDemo: false,
          })
          .returning();
      } else {
        [profile] = await db
          .update(profiles)
          .set({fullName, role: 'parent'})
          .where(eq(profiles.id, profile.id))
          .returning();
      }

      let family = await getProfileFamily(profile);
      if (!family) {
        let code = generateSimpleFamilyCode();
        for (let i = 0; i < 8; i++) {
          const exists = await db
            .select({id: families.id})
            .from(families)
            .where(eq(families.familyCode, code))
            .limit(1);
          if (exists.length === 0) break;
          code = generateSimpleFamilyCode();
        }
        [family] = await db
          .insert(families)
          .values({
            familyCode: code,
            parentProfileId: profile.id,
            city: 'Karachi',
          })
          .returning();

        await db.insert(familyMembers).values({
          familyId: family.id,
          profileId: profile.id,
          role: 'parent',
          status: 'connected',
          sharingEnabled: true,
        });

        await db.insert(devices).values({
          ownerProfileId: profile.id,
          familyId: family.id,
          name: `${fullName.split(' ')[0]}'s Phone`,
          ownerName: fullName,
          phone: sanitizeString(req.body?.phone, 32) || 'Parent Phone',
          os: 'android',
          imeiLast4: '0000',
          status: 'protected',
          batteryPercent: 85,
          latitude: 24.8607,
          longitude: 67.0511,
          area: 'Karachi',
          lockMessage: `This phone belongs to ${fullName}. Please call family to return it.`,
          lockCallbackNumber: '',
          unlockPin: '321',
        });
      }

      res.json({profile, family});
    } catch (err) {
      res.status(500).json({error: apiError('registerParent', err)});
    }
  });

  // Simple Child connect — just Name + Family Code!
  app.post('/api/auth/register-child', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const fullName = sanitizeString(req.body?.fullName, 80) || req.user?.name || '';
      const rawCode = sanitizeString(req.body?.familyCode, 40).toUpperCase().replace(/\s+/g, '');

      if (!fullName || !rawCode) {
        res.status(400).json({error: 'Enter your name and the Family Code.'});
        return;
      }

      const [family] = await db
        .select()
        .from(families)
        .where(eq(families.familyCode, rawCode))
        .limit(1);

      if (!family) {
        res.status(404).json({error: `Family Code "${rawCode}" not found. Check the code on Parent phone.`});
        return;
      }

      const uid = req.user?.uid ?? `child-${crypto.randomUUID()}`;
      const email = req.user?.email ?? `${uid}@karachisafe.local`;

      let [profile] = await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1);
      if (!profile) {
        [profile] = await db
          .insert(profiles)
          .values({
            uid,
            role: 'child',
            fullName,
            email,
            phone: sanitizeString(req.body?.phone, 32),
            city: 'Karachi',
            area: 'Karachi',
            isDemo: false,
          })
          .returning();
      } else {
        [profile] = await db
          .update(profiles)
          .set({fullName})
          .where(eq(profiles.id, profile.id))
          .returning();
      }

      const alreadyMember = await db
        .select()
        .from(familyMembers)
        .where(and(eq(familyMembers.familyId, family.id), eq(familyMembers.profileId, profile.id)))
        .limit(1);

      if (alreadyMember.length === 0) {
        await db.insert(familyMembers).values({
          familyId: family.id,
          profileId: profile.id,
          role: 'child',
          status: 'connected',
          sharingEnabled: true,
        });
      } else if (alreadyMember[0].status !== 'connected') {
        await db
          .update(familyMembers)
          .set({status: 'connected', sharingEnabled: true})
          .where(eq(familyMembers.id, alreadyMember[0].id));
      }

      // Automatically register child phone in Devices list
      const existingDev = await db
        .select({id: devices.id})
        .from(devices)
        .where(and(eq(devices.familyId, family.id), eq(devices.ownerProfileId, profile.id)))
        .limit(1);

      if (existingDev.length === 0) {
        await db.insert(devices).values({
          ownerProfileId: profile.id,
          familyId: family.id,
          name: `${fullName.split(' ')[0]}'s Phone`,
          ownerName: fullName,
          phone: sanitizeString(req.body?.phone, 32) || 'Child Phone',
          os: 'android',
          imeiLast4: '0000',
          status: 'protected',
          batteryPercent: 80,
          latitude: 24.8607,
          longitude: 67.0511,
          area: 'Karachi',
          lockMessage: `This phone belongs to ${fullName}. Please contact family.`,
          lockCallbackNumber: '',
          unlockPin: '321',
        });
      }

      res.json({profile, family});
    } catch (err) {
      res.status(500).json({error: apiError('registerChild', err)});
    }
  });

  // Single fast polling endpoint for the whole simple UI (called every 2s!)
  app.get('/api/family/state', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const profile = await resolveProfile(req);
      if (!profile) {
        res.status(401).json({error: 'Not connected yet.'});
        return;
      }

      const family = await getProfileFamily(profile);
      if (!family) {
        res.json({
          profile,
          family: null,
          members: [],
          trails: {},
          services: [],
          activeAlarms: [],
          recentAlarms: [],
          devices: [],
          snapshots: [],
        });
        return;
      }

      const memberRows = await db
        .select({
          memberId: familyMembers.id,
          role: familyMembers.role,
          sharingEnabled: familyMembers.sharingEnabled,
          joinedAt: familyMembers.joinedAt,
          profileId: profiles.id,
          fullName: profiles.fullName,
          phone: profiles.phone,
          area: profiles.area,
          isDemo: profiles.isDemo,
        })
        .from(familyMembers)
        .innerJoin(profiles, eq(familyMembers.profileId, profiles.id))
        .where(and(eq(familyMembers.familyId, family.id), eq(familyMembers.status, 'connected')));

      const locRows = await db
        .select()
        .from(familyLocations)
        .where(eq(familyLocations.familyId, family.id));
      const locMap = new Map(locRows.map((l) => [l.profileId, l]));

      const famAlarms = await db
        .select()
        .from(emergencies)
        .where(eq(emergencies.familyId, family.id))
        .orderBy(desc(emergencies.createdAt))
        .limit(20);

      const activeAlarms = famAlarms.filter((e) => e.status === 'active');
      const activeByProfile = new Set(
        activeAlarms.map((e) => e.triggeredByProfileId).filter(Boolean),
      );

      const sharingEnabledIds = memberRows
        .filter((m) => m.sharingEnabled || m.profileId === profile.id || activeByProfile.has(m.profileId))
        .map((m) => m.profileId);

      // Fetch recent GPS breadcrumbs for live inDrive-style trails (newest first, capped per member)
      const trails: Record<
        string,
        Array<{lat: number; lng: number; accuracyMeters: number; recordedAt: string}>
      > = {};
      if (sharingEnabledIds.length > 0) {
        const recentPoints = await db
          .select({
            profileId: emergencyLocations.profileId,
            latitude: emergencyLocations.latitude,
            longitude: emergencyLocations.longitude,
            accuracyMeters: emergencyLocations.accuracyMeters,
            recordedAt: emergencyLocations.recordedAt,
          })
          .from(emergencyLocations)
          .where(inArray(emergencyLocations.profileId, sharingEnabledIds))
          .orderBy(desc(emergencyLocations.recordedAt))
          .limit(360);

        const buckets = new Map<
          string,
          Array<{lat: number; lng: number; accuracyMeters: number; recordedAt: string}>
        >();
        for (const pt of recentPoints) {
          if (!pt.profileId) continue;
          const list = buckets.get(pt.profileId) ?? [];
          if (list.length < 60) {
            list.push({
              lat: pt.latitude,
              lng: pt.longitude,
              accuracyMeters: pt.accuracyMeters,
              recordedAt:
                pt.recordedAt instanceof Date ? pt.recordedAt.toISOString() : String(pt.recordedAt),
            });
            buckets.set(pt.profileId, list);
          }
        }
        // Reverse each bucket so points are chronological (oldest -> newest) for polyline rendering
        for (const [pid, pts] of buckets.entries()) {
          trails[pid] = pts.reverse();
        }
      }

      const members = memberRows.map((m) => {
        const loc = locMap.get(m.profileId);
        const canShareLoc =
          m.sharingEnabled || m.profileId === profile.id || activeByProfile.has(m.profileId);
        return {
          memberId: m.memberId,
          profileId: m.profileId,
          role: m.role,
          fullName: m.fullName,
          phone: m.phone ?? '',
          area: loc?.area ?? m.area ?? 'Karachi',
          isDemo: m.isDemo,
          sharingEnabled: m.sharingEnabled,
          joinedAt: m.joinedAt,
          hasActiveEmergency: activeByProfile.has(m.profileId),
          location:
            loc && canShareLoc
              ? {
                  latitude: loc.latitude,
                  longitude: loc.longitude,
                  accuracyMeters: loc.accuracyMeters,
                  area: loc.area ?? 'Karachi',
                  batteryPercent: loc.batteryPercent ?? 80,
                  isOnline: loc.isOnline,
                  updatedAt: loc.updatedAt,
                }
              : null,
        };
      });

      const famDevices = await db
        .select()
        .from(devices)
        .where(eq(devices.familyId, family.id))
        .orderBy(desc(devices.lastSeenAt));

      const deviceIds = famDevices.map((d) => d.id);
      const snapshots =
        deviceIds.length > 0
          ? await db
              .select()
              .from(theftCommands)
              .where(
                and(
                  inArray(theftCommands.deviceId, deviceIds),
                  eq(theftCommands.action, 'camera'),
                ),
              )
              .orderBy(desc(theftCommands.createdAt))
              .limit(20)
          : [];

      const serviceRows = await db
        .select()
        .from(emergencyServices)
        .where(eq(emergencyServices.verified, true))
        .orderBy(emergencyServices.name);

      res.json({
        profile,
        family,
        members,
        trails,
        services: serviceRows,
        activeAlarms,
        recentAlarms: famAlarms,
        devices: famDevices,
        snapshots,
      });
    } catch (err) {
      res.status(500).json({error: apiError('getFamilyState', err)});
    }
  });

  // ONE ALARM -> rings on ALL connected family phones (Parent + ALL Children)!
  app.post('/api/family/alarm', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profile = await resolveProfile(req);
      if (!profile) {
        res.status(401).json({error: 'Connect as Parent or Child first.'});
        return;
      }
      const family = await getProfileFamily(profile);
      if (!family) {
        res.status(400).json({error: 'No connected family found.'});
        return;
      }

      const body = req.body ?? {};
      const category = sanitizeString(body.category, 60) || 'Family Alarm';
      let lat = isValidCoord(body.latitude, body.longitude) ? Number(body.latitude) : null;
      let lng = isValidCoord(body.latitude, body.longitude) ? Number(body.longitude) : null;
      if (lat === null || lng === null) {
        const [lastLoc] = await db
          .select({latitude: familyLocations.latitude, longitude: familyLocations.longitude})
          .from(familyLocations)
          .where(eq(familyLocations.profileId, profile.id))
          .limit(1);
        if (lastLoc) {
          lat = lastLoc.latitude;
          lng = lastLoc.longitude;
        }
      }
      const batteryPercent =
        typeof body.batteryPercent === 'number'
          ? Math.max(0, Math.min(100, Math.round(body.batteryPercent)))
          : null;

      const [alarm] = await db
        .insert(emergencies)
        .values({
          idempotencyKey: `alarm-${family.id}-${Date.now()}`,
          familyId: family.id,
          triggeredByProfileId: profile.id,
          triggeredByName: profile.fullName,
          triggeredByRole: profile.role,
          category,
          kind: 'sos',
          status: 'active',
          isTestMode: false,
          latitude: lat,
          longitude: lng,
          accuracyMeters: 15,
          area: 'Karachi',
          batteryPercent,
          smsStatus: 'not_required',
          notes: `${profile.fullName} rang the Family Alarm`,
        })
        .returning();

      const members = await db
        .select({profileId: profiles.id, fullName: profiles.fullName})
        .from(familyMembers)
        .innerJoin(profiles, eq(familyMembers.profileId, profiles.id))
        .where(and(eq(familyMembers.familyId, family.id), eq(familyMembers.status, 'connected')));

      if (members.length > 0) {
        await db.insert(emergencyNotifications).values(
          members.map((m) => ({
            emergencyId: alarm.id,
            familyId: family.id,
            recipientProfileId: m.profileId,
            recipientName: m.fullName,
            message: `${profile.fullName} triggered the Family Alarm!`,
            channel: 'family_alert',
            read: false,
          })),
        );
      }

      if (lat !== null && lng !== null) {
        await db
          .insert(emergencyLocations)
          .values({
            clientPointId: `pt-${alarm.id}`,
            emergencyId: alarm.id,
            profileId: profile.id,
            latitude: lat,
            longitude: lng,
            accuracyMeters: 15,
            recordedOffline: false,
          })
          .onConflictDoNothing({target: emergencyLocations.clientPointId});
      }

      res.json({ok: true, alarm, notifiedCount: members.length});
    } catch (err) {
      res.status(500).json({error: apiError('ringFamilyAlarm', err)});
    }
  });

  // Stop ringing alarm across ALL connected family phones
  app.post('/api/family/alarm/stop', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profile = await resolveProfile(req);
      if (!profile) {
        res.status(401).json({error: 'Unauthorized'});
        return;
      }
      const family = await getProfileFamily(profile);
      if (!family) {
        res.json({ok: true});
        return;
      }
      const alarmId = sanitizeString(req.body?.alarmId, 80);
      if (alarmId) {
        await db
          .update(emergencies)
          .set({status: 'resolved', resolvedAt: new Date()})
          .where(and(eq(emergencies.id, alarmId), eq(emergencies.familyId, family.id)));
      } else {
        await db
          .update(emergencies)
          .set({status: 'resolved', resolvedAt: new Date()})
          .where(and(eq(emergencies.familyId, family.id), eq(emergencies.status, 'active')));
      }
      res.json({ok: true});
    } catch (err) {
      res.status(500).json({error: apiError('stopFamilyAlarm', err)});
    }
  });

  // Toggle explicit, revocable live GPS sharing consent
  app.post('/api/family/sharing', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profile = await resolveProfile(req);
      if (!profile) {
        res.status(401).json({error: 'Unauthorized'});
        return;
      }
      const family = await getProfileFamily(profile);
      if (!family) {
        res.status(404).json({error: 'Family not found'});
        return;
      }
      const enabled = Boolean(req.body?.enabled);
      await db
        .update(familyMembers)
        .set({sharingEnabled: enabled})
        .where(and(eq(familyMembers.familyId, family.id), eq(familyMembers.profileId, profile.id)));
      res.json({ok: true, sharingEnabled: enabled});
    } catch (err) {
      res.status(500).json({error: apiError('setSharing', err)});
    }
  });

  // Live location update + inDrive-style trail breadcrumb recording
  app.post('/api/family/location', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profile = await resolveProfile(req);
      if (!profile) {
        res.status(401).json({error: 'Unauthorized'});
        return;
      }
      const family = await getProfileFamily(profile);
      if (!family) {
        res.json({ok: false});
        return;
      }
      const [membership] = await db
        .select({sharingEnabled: familyMembers.sharingEnabled})
        .from(familyMembers)
        .where(and(eq(familyMembers.familyId, family.id), eq(familyMembers.profileId, profile.id)))
        .limit(1);
      if (membership && !membership.sharingEnabled) {
        res.json({ok: false, sharingPaused: true});
        return;
      }

      const {latitude, longitude, accuracyMeters, batteryPercent, isOnline} = req.body ?? {};
      if (!isValidCoord(latitude, longitude)) {
        res.status(400).json({error: 'Invalid coordinates'});
        return;
      }

      const lat = Number(latitude);
      const lng = Number(longitude);
      const acc = Math.max(0, Math.round(Number(accuracyMeters) || 15));
      const bat =
        typeof batteryPercent === 'number'
          ? Math.max(0, Math.min(100, Math.round(batteryPercent)))
          : 80;
      const now = new Date();

      await db
        .insert(familyLocations)
        .values({
          familyId: family.id,
          profileId: profile.id,
          latitude: lat,
          longitude: lng,
          accuracyMeters: acc,
          area: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          batteryPercent: bat,
          isOnline: isOnline !== false,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: familyLocations.profileId,
          set: {
            familyId: family.id,
            latitude: lat,
            longitude: lng,
            accuracyMeters: acc,
            area: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
            batteryPercent: bat,
            isOnline: isOnline !== false,
            updatedAt: now,
          },
        });

      // Record movement breadcrumb when moved >= 8m or >= 15s elapsed since last breadcrumb
      let trailRecorded = false;
      const [lastPt] = await db
        .select({
          latitude: emergencyLocations.latitude,
          longitude: emergencyLocations.longitude,
          recordedAt: emergencyLocations.recordedAt,
        })
        .from(emergencyLocations)
        .where(eq(emergencyLocations.profileId, profile.id))
        .orderBy(desc(emergencyLocations.recordedAt))
        .limit(1);

      const movedMeters = lastPt ? haversineMeters(lastPt.latitude, lastPt.longitude, lat, lng) : Infinity;
      const elapsedMs = lastPt ? now.getTime() - new Date(lastPt.recordedAt).getTime() : Infinity;

      if (!lastPt || movedMeters >= 8 || elapsedMs >= 15000) {
        const pointId = `trk-${profile.id}-${Math.floor(now.getTime() / 1000)}`;
        await db
          .insert(emergencyLocations)
          .values({
            clientPointId: pointId,
            profileId: profile.id,
            latitude: lat,
            longitude: lng,
            accuracyMeters: acc,
            recordedOffline: false,
            recordedAt: now,
          })
          .onConflictDoNothing({target: emergencyLocations.clientPointId});
        trailRecorded = true;
      }

      // Mirror GPS onto member's own device entry too
      await db
        .update(devices)
        .set({
          latitude: lat,
          longitude: lng,
          batteryPercent: bat,
          lastSeenAt: now,
        })
        .where(and(eq(devices.familyId, family.id), eq(devices.ownerProfileId, profile.id)));

      res.json({ok: true, trailRecorded});
    } catch (err) {
      res.status(500).json({error: apiError('updateLocation', err)});
    }
  });

  // Remove member (parent only)
  app.delete(
    '/api/family/members/:profileId',
    optionalAuth,
    async (req: AuthRequest, res: Response) => {
      try {
        const profile = await resolveProfile(req);
        if (!profile || profile.role !== 'parent') {
          res.status(403).json({error: 'Only parent can remove members.'});
          return;
        }
        const family = await getProfileFamily(profile);
        if (!family) {
          res.status(404).json({error: 'Family not found'});
          return;
        }
        const targetId = sanitizeString(req.params.profileId, 80);
        if (targetId === profile.id) {
          res.status(400).json({error: 'Cannot remove yourself.'});
          return;
        }
        await db
          .update(familyMembers)
          .set({status: 'removed'})
          .where(and(eq(familyMembers.familyId, family.id), eq(familyMembers.profileId, targetId)));
        res.json({ok: true});
      } catch (err) {
        res.status(500).json({error: apiError('removeMember', err)});
      }
    },
  );

  // Add Device (simple!)
  app.post('/api/devices', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profile = await resolveProfile(req);
      if (!profile) {
        res.status(401).json({error: 'Connect first.'});
        return;
      }
      const family = await getProfileFamily(profile);
      const name = sanitizeString(req.body?.name, 80);
      if (!name) {
        res.status(400).json({error: 'Enter device name.'});
        return;
      }
      const ownerName = sanitizeString(req.body?.ownerName, 80) || profile.fullName;
      const phone = sanitizeString(req.body?.phone, 32) || profile.phone || 'Not set';

      const [device] = await db
        .insert(devices)
        .values({
          ownerProfileId: profile.id,
          familyId: family?.id ?? null,
          name,
          ownerName,
          phone,
          os: req.body?.os === 'ios' ? 'ios' : 'android',
          imeiLast4: sanitizeString(req.body?.imeiLast4, 4) || '0000',
          status: 'protected',
          batteryPercent: 85,
          latitude: 24.8607,
          longitude: 67.0511,
          area: 'Karachi',
          lockMessage: `Lost phone belonging to ${ownerName}. Please contact family.`,
          lockCallbackNumber: phone,
          unlockPin: '321',
        })
        .returning();

      res.json({ok: true, device});
    } catch (err) {
      res.status(500).json({error: apiError('addDevice', err)});
    }
  });

  app.delete('/api/devices/:id', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profile = await resolveProfile(req);
      if (!profile) {
        res.status(401).json({error: 'Unauthorized'});
        return;
      }
      const family = await getProfileFamily(profile);
      const id = sanitizeString(req.params.id, 80);
      if (!/^[0-9a-f-]{36}$/i.test(id)) {
        res.status(400).json({error: 'Invalid device ID'});
        return;
      }
      const [existing] = await db.select().from(devices).where(eq(devices.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({error: 'Device not found'});
        return;
      }
      const allowed =
        existing.ownerProfileId === profile.id ||
        (family !== null && existing.familyId === family.id);
      if (!allowed) {
        res.status(403).json({error: 'Not authorized to remove this device.'});
        return;
      }
      await db.delete(devices).where(eq(devices.id, id));
      res.json({ok: true});
    } catch (err) {
      res.status(500).json({error: apiError('deleteDevice', err)});
    }
  });

  // Save Camera Snapshot to PostgreSQL so ALL family phones can view it immediately!
  app.post('/api/camera/snapshot', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profile = await resolveProfile(req);
      if (!profile) {
        res.status(401).json({error: 'Connect first.'});
        return;
      }
      const family = await getProfileFamily(profile);
      if (!family) {
        res.status(400).json({error: 'No connected family.'});
        return;
      }

      const snapshotDataUrl = sanitizeString(req.body?.snapshotDataUrl, 2_500_000);
      if (!snapshotDataUrl.startsWith('data:image/')) {
        res.status(400).json({error: 'Invalid image snapshot.'});
        return;
      }

      let deviceId = sanitizeString(req.body?.deviceId, 80);
      let targetDevice = null;
      if (deviceId && /^[0-9a-f-]{36}$/i.test(deviceId)) {
        const rows = await db
          .select()
          .from(devices)
          .where(and(eq(devices.id, deviceId), eq(devices.familyId, family.id)))
          .limit(1);
        targetDevice = rows[0] ?? null;
      }
      if (!targetDevice) {
        const rows = await db
          .select()
          .from(devices)
          .where(eq(devices.familyId, family.id))
          .limit(1);
        targetDevice = rows[0] ?? null;
      }
      if (!targetDevice) {
        const [created] = await db
          .insert(devices)
          .values({
            ownerProfileId: profile.id,
            familyId: family.id,
            name: `${profile.fullName.split(' ')[0]}'s Phone`,
            ownerName: profile.fullName,
            phone: profile.phone || 'Phone',
            os: 'android',
            imeiLast4: '0000',
            status: 'protected',
          })
          .returning();
        targetDevice = created;
      }

      const facing = req.body?.facing === 'environment' ? 'Rear' : 'Front';
      const coordsText = isValidCoord(req.body?.latitude, req.body?.longitude)
        ? ` at ${Number(req.body.latitude).toFixed(4)}, ${Number(req.body.longitude).toFixed(4)}`
        : '';

      const [snapshot] = await db
        .insert(theftCommands)
        .values({
          idempotencyKey: `cam-${crypto.randomUUID()}`,
          deviceId: targetDevice.id,
          deviceName: targetDevice.name,
          action: 'camera',
          status: 'sent_to_server',
          detail: `${facing} camera photo by ${profile.fullName}${coordsText}`,
          snapshotDataUrl,
        })
        .returning();

      res.json({ok: true, snapshot});
    } catch (err) {
      res.status(500).json({error: apiError('uploadCameraSnapshot', err)});
    }
  });

  // Device anti-theft actions (Lock, Freeze, Unlock, GPS, Siren, Recover)
  app.post('/api/theft/command', optionalAuth, async (req: AuthRequest, res: Response) => {
    try {
      const profile = await resolveProfile(req);
      if (!profile) {
        res.status(401).json({error: 'Unauthorized'});
        return;
      }
      const family = await getProfileFamily(profile);
      const body = req.body ?? {};
      const idempotencyKey = sanitizeString(body.idempotencyKey, 160) || `cmd-${crypto.randomUUID()}`;
      const deviceId = sanitizeString(body.deviceId, 80);
      const deviceName = sanitizeString(body.deviceName, 120) || 'Device';
      const action = sanitizeString(body.action, 40);

      if (!deviceId || !/^[0-9a-f-]{36}$/i.test(deviceId) || !ALLOWED_THEFT_ACTIONS.has(action)) {
        res.status(400).json({error: 'Invalid device action.'});
        return;
      }

      const existing = await db
        .select()
        .from(theftCommands)
        .where(eq(theftCommands.idempotencyKey, idempotencyKey))
        .limit(1);
      if (existing[0]) {
        res.json({ok: true, deduplicated: true, command: existing[0]});
        return;
      }

      const rows = await db.select().from(devices).where(eq(devices.id, deviceId)).limit(1);
      const dev = rows[0];
      if (!dev) {
        res.status(404).json({error: 'Device not found.'});
        return;
      }
      const allowed =
        dev.ownerProfileId === profile.id || (family !== null && dev.familyId === family.id);
      if (!allowed) {
        res.status(403).json({error: 'Not authorized to control this device.'});
        return;
      }

      const [command] = await db
        .insert(theftCommands)
        .values({
          idempotencyKey,
          deviceId: dev.id,
          deviceName,
          action,
          status: 'sent_to_server',
          detail: sanitizeString(body.detail, 280),
          snapshotDataUrl:
            typeof body.snapshotDataUrl === 'string' && body.snapshotDataUrl.startsWith('data:image/')
              ? body.snapshotDataUrl.slice(0, 1_500_000)
              : '',
        })
        .returning();

      const patch: Partial<typeof devices.$inferInsert> = {lastSeenAt: new Date()};
      if (action === 'lock') patch.status = 'locked';
      else if (action === 'freeze') patch.status = 'frozen';
      else if (action === 'mark_stolen') patch.status = 'stolen';
      else if (action === 'unlock' || action === 'mark_recovered') patch.status = 'protected';
      if (isValidCoord(body.latitude, body.longitude)) {
        patch.latitude = Number(body.latitude);
        patch.longitude = Number(body.longitude);
      }

      const [updatedDevice] = await db
        .update(devices)
        .set(patch)
        .where(eq(devices.id, dev.id))
        .returning();

      res.json({ok: true, deduplicated: false, command, device: updatedDevice});
    } catch (err) {
      res.status(500).json({error: apiError('theftCommand', err)});
    }
  });

  app.get('/api/services', async (_req: Request, res: Response) => {
    try {
      const rows = await db
        .select()
        .from(emergencyServices)
        .where(eq(emergencyServices.verified, true))
        .orderBy(emergencyServices.name);
      res.json({services: rows});
    } catch (err) {
      res.status(500).json({error: apiError('getServices', err)});
    }
  });

  // Preserve the no-WebSocket Vite client shim in dev
  if (!isProduction) {
    process.env.DISABLE_HMR = 'true';
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url || (!url.startsWith('.') && !url.startsWith('/'))) return url;
  const [pathAndQuery, hash] = url.split('#');
  const sep = pathAndQuery.includes('?') ? '&' : '?';
  return pathAndQuery + sep + queryToInject + (hash ? '#' + hash : '');
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    decline() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Karachi SAFE server running on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start Karachi SAFE server:', err);
  process.exit(1);
});
