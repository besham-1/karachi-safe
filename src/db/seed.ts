import {eq} from 'drizzle-orm';
import {db} from './index.ts';
import {emergencyServices} from './schema.ts';

let seedPromise: Promise<void> | null = null;
let seededOnce = false;

/**
 * Seeds ONLY real, verified public Karachi emergency service listings.
 * Zero demo users, zero fake incidents, zero fake donors.
 */
export async function ensurePublicServicesSeed(): Promise<void> {
  if (seededOnce) return;
  if (seedPromise) return seedPromise;

  seedPromise = runPublicSeed().then(
    () => {
      seededOnce = true;
      seedPromise = null;
    },
    (err) => {
      seedPromise = null;
      throw err;
    },
  );
  return seedPromise;
}

async function runPublicSeed(): Promise<void> {
  const existing = await db.select({id: emergencyServices.id}).from(emergencyServices).limit(1);
  if (existing.length > 0) return;

  await db.insert(emergencyServices).values([
    {
      name: 'Sindh Police Madadgar 15',
      category: 'police',
      area: 'Karachi',
      address: 'Central Police Office, II Chundrigar Rd',
      phone: '15',
      verified: true,
      latitude: 24.8472,
      longitude: 66.9991,
    },
    {
      name: 'Rescue 1122 Sindh',
      category: 'fire',
      area: 'Shahrah-e-Faisal',
      address: 'Emergency Hub, Karsaz, Karachi',
      phone: '1122',
      verified: true,
      latitude: 24.8768,
      longitude: 67.0879,
    },
    {
      name: 'Edhi Ambulance',
      category: 'ambulance',
      area: 'Karachi City-wide',
      address: 'Sarafa Bazar, Bolton Market, Karachi',
      phone: '115',
      verified: true,
      latitude: 24.8505,
      longitude: 66.9958,
    },
    {
      name: 'Chhipa Ambulance',
      category: 'ambulance',
      area: 'FTC Shahrah-e-Faisal',
      address: 'Near FTC Flyover, Karachi',
      phone: '1020',
      verified: true,
      latitude: 24.8631,
      longitude: 67.0501,
    },
    {
      name: 'CPLC Karachi',
      category: 'police',
      area: 'Sindh Secretariat',
      address: 'Barrack 14, Karachi',
      phone: '1102',
      verified: true,
      latitude: 24.8551,
      longitude: 67.0268,
    },
    {
      name: 'JPMC Hospital',
      category: 'hospital',
      area: 'Saddar',
      address: 'Rafiqui Shaheed Road, Karachi',
      phone: '021-99201300',
      verified: true,
      latitude: 24.8532,
      longitude: 67.0439,
    },
    {
      name: 'Aga Khan University Hospital',
      category: 'hospital',
      area: 'Stadium Road',
      address: 'National Stadium Rd, Karachi',
      phone: '021-111-911-911',
      verified: true,
      latitude: 24.892,
      longitude: 67.0747,
    },
    {
      name: 'Civil Hospital Karachi',
      category: 'hospital',
      area: 'Saddar',
      address: 'Mission Road, Karachi',
      phone: '021-99215740',
      verified: true,
      latitude: 24.8586,
      longitude: 67.0099,
    },
    {
      name: 'The Indus Hospital',
      category: 'hospital',
      area: 'Korangi Crossing',
      address: 'Plot C-76, Sector 31/5, Karachi',
      phone: '021-35112709',
      verified: true,
      latitude: 24.8199,
      longitude: 67.1149,
    },
  ]);

  // Also ensure no demo pharmacy listing remains if previously seeded
  await db
    .delete(emergencyServices)
    .where(eq(emergencyServices.verified, false));
}
