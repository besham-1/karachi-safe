import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  BatteryCharging,
  Crosshair,
  Eye,
  EyeOff,
  ExternalLink,
  Hospital,
  Navigation,
  Radio,
  Shield,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import type {
  ConnectedFamilyMember,
  EmergencyServicePlace,
  LocationTrailPoint,
} from '../types/safecity.ts';

interface LiveFamilyGoogleMapProps {
  myProfileId: string;
  members: ConnectedFamilyMember[];
  trails: Record<string, LocationTrailPoint[]>;
  services: EmergencyServicePlace[];
  focusProfileId: string | null;
  onClearFocus: () => void;
  mySharingEnabled: boolean;
  onToggleMySharing: (enabled: boolean) => void;
  gpsStatus: 'active' | 'waiting' | 'denied' | 'paused';
  onRefreshGps: () => void;
  onOpenPermissions: () => void;
}

const KARACHI_CENTER = {lat: 24.8607, lng: 67.0511};
const MEMBER_COLORS = ['#16A36A', '#0284C7', '#7C3AED', '#EA580C', '#0D9488', '#DB2777'];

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

function formatAgo(iso: string | null | undefined, nowMs: number): string {
  if (!iso) return 'Waiting...';
  const diffSec = Math.max(0, Math.round((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 5) return 'Live now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  return `${hr}h ago`;
}

function estimateSpeedKmh(points: LocationTrailPoint[] | undefined): number {
  if (!points || points.length < 2) return 0;
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  const dtSec = (new Date(last.recordedAt).getTime() - new Date(prev.recordedAt).getTime()) / 1000;
  if (dtSec <= 0 || dtSec > 300) return 0;
  const meters = haversineMeters(prev.lat, prev.lng, last.lat, last.lng);
  if (meters < 4) return 0;
  const kmh = (meters / dtSec) * 3.6;
  return kmh > 180 ? 0 : Math.round(kmh);
}

interface TrailAndCameraControllerProps {
  members: ConnectedFamilyMember[];
  trails: Record<string, LocationTrailPoint[]>;
  colorById: Record<string, string>;
  followProfileId: string | null;
  fitNonce: number;
}

function TrailAndCameraController({
  members,
  trails,
  colorById,
  followProfileId,
  fitNonce,
}: TrailAndCameraControllerProps) {
  const map = useMap();
  const polylinesRef = useRef<Record<string, google.maps.Polyline>>({});
  const lastFollowCoordRef = useRef<string>('');
  const lastFitNonceRef = useRef<number>(0);

  // Build primitive trail signature so useEffect never loops unnecessarily
  const trailSignature = useMemo(
    () =>
      members
        .map((m) => {
          const pts = trails[m.profileId] ?? [];
          const tail = pts[pts.length - 1];
          return `${m.profileId}:${pts.length}:${tail?.lat.toFixed(5) ?? ''},${tail?.lng.toFixed(5) ?? ''}:${m.hasActiveEmergency ? 1 : 0}`;
        })
        .join('|'),
    [members, trails],
  );

  // Imperatively manage google.maps.Polyline movement trails inside useRef (no React state mutation)
  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;
    const activeIds: Record<string, boolean> = {};

    for (const m of members) {
      const pts = trails[m.profileId] ?? [];
      if (pts.length < 2) continue;
      activeIds[m.profileId] = true;
      const path = pts.map((p) => ({lat: p.lat, lng: p.lng}));
      if (m.location) {
        const last = path[path.length - 1];
        if (last.lat !== m.location.latitude || last.lng !== m.location.longitude) {
          path.push({lat: m.location.latitude, lng: m.location.longitude});
        }
      }
      const strokeColor = m.hasActiveEmergency ? '#E53950' : colorById[m.profileId] || '#16A36A';
      const existing = polylinesRef.current[m.profileId];
      if (existing) {
        existing.setOptions({strokeColor, path});
      } else {
        polylinesRef.current[m.profileId] = new google.maps.Polyline({
          map,
          path,
          geodesic: true,
          strokeColor,
          strokeOpacity: 0.85,
          strokeWeight: 4,
        });
      }
    }

    for (const id of Object.keys(polylinesRef.current)) {
      if (!activeIds[id]) {
        polylinesRef.current[id].setMap(null);
        delete polylinesRef.current[id];
      }
    }
  }, [map, trailSignature, members, trails, colorById]);

  useEffect(() => {
    return () => {
      for (const id of Object.keys(polylinesRef.current)) {
        polylinesRef.current[id].setMap(null);
      }
      polylinesRef.current = {};
    };
  }, []);

  // inDrive-style smooth follow on selected member
  const followed = followProfileId
    ? members.find((m) => m.profileId === followProfileId && m.location)
    : undefined;
  const followedKey = followed?.location
    ? `${followed.profileId}:${followed.location.latitude.toFixed(5)},${followed.location.longitude.toFixed(5)}`
    : '';

  useEffect(() => {
    if (!map || !followed?.location || !followedKey) return;
    if (lastFollowCoordRef.current === followedKey) return;
    lastFollowCoordRef.current = followedKey;
    map.panTo({lat: followed.location.latitude, lng: followed.location.longitude});
    const currentZoom = map.getZoom() ?? 12;
    if (currentZoom < 15) map.setZoom(16);
  }, [map, followedKey, followed]);

  // Fit all connected family members on explicit Fit All tap
  useEffect(() => {
    if (!map || fitNonce === 0 || fitNonce === lastFitNonceRef.current) return;
    if (typeof google === 'undefined' || !google.maps) return;
    lastFitNonceRef.current = fitNonce;
    const withLoc = members.filter((m) => m.location !== null);
    if (withLoc.length === 0) {
      map.panTo(KARACHI_CENTER);
      map.setZoom(12);
      return;
    }
    if (withLoc.length === 1 && withLoc[0].location) {
      map.panTo({lat: withLoc[0].location.latitude, lng: withLoc[0].location.longitude});
      map.setZoom(16);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    for (const m of withLoc) {
      if (m.location) bounds.extend({lat: m.location.latitude, lng: m.location.longitude});
    }
    map.fitBounds(bounds, 60);
  }, [map, fitNonce, members]);

  return null;
}

export function LiveFamilyGoogleMap({
  myProfileId,
  members,
  trails,
  services,
  focusProfileId,
  onClearFocus,
  mySharingEnabled,
  onToggleMySharing,
  gpsStatus,
  onRefreshGps,
  onOpenPermissions,
}: LiveFamilyGoogleMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [followId, setFollowId] = useState<string | null>(focusProfileId);
  const [showServices, setShowServices] = useState(false);
  const [fitNonce, setFitNonce] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const didAutoFitRef = useRef(false);

  // Tick every 2s so "Live now / 8s ago" updates smoothly
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 2000);
    return () => window.clearInterval(id);
  }, []);

  // Sync external focus request (e.g. tapping Locate on Home or Devices tab)
  useEffect(() => {
    if (focusProfileId) {
      setFollowId(focusProfileId);
      setSelectedMemberId(focusProfileId);
      onClearFocus();
    }
  }, [focusProfileId, onClearFocus]);

  // Fit bounds once when live coordinates arrive
  const locatedCount = members.filter((m) => m.location !== null).length;
  useEffect(() => {
    if (!didAutoFitRef.current && locatedCount > 0) {
      didAutoFitRef.current = true;
      setFitNonce((n) => n + 1);
    }
  }, [locatedCount]);

  const colorById = useMemo(() => {
    const rec: Record<string, string> = {};
    members.forEach((m, idx) => {
      rec[m.profileId] = m.role === 'parent' ? '#0B3D2E' : MEMBER_COLORS[idx % MEMBER_COLORS.length];
    });
    return rec;
  }, [members]);

  const selectedMember = selectedMemberId
    ? members.find((m) => m.profileId === selectedMemberId && m.location)
    : null;

  const selectedService = selectedServiceId
    ? services.find((s) => s.id === selectedServiceId)
    : null;

  return (
    <div className="space-y-4">
      {/* Live GPS Status Header Bar */}
      <div className="rounded-3xl bg-white border border-[#D4E6DC] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 ${
              gpsStatus === 'active'
                ? 'bg-[#DCFCE7] text-[#15803D]'
                : gpsStatus === 'denied'
                  ? 'bg-[#FEE2E2] text-[#B91C1C]'
                  : 'bg-[#FEF3C7] text-[#B45309]'
            }`}
          >
            <Radio className={`h-5 w-5 ${gpsStatus === 'active' ? 'animate-pulse' : ''}`} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-[#0B3D2E]">Live Family GPS Map</h2>
            <p className="text-xs text-[#546B60] truncate">
              {gpsStatus === 'active'
                ? `Tracking live • ${locatedCount} phone(s) on map`
                : gpsStatus === 'paused'
                  ? 'Your location sharing is paused'
                  : gpsStatus === 'denied'
                    ? 'Location permission blocked — tap Allow GPS'
                    : 'Waiting for phone GPS fix...'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefreshGps}
            className="rounded-xl bg-[#EBFBF3] border border-[#16A36A] px-3 py-2 text-xs font-extrabold text-[#0B3D2E] cursor-pointer"
          >
            Refresh GPS
          </button>
          {gpsStatus === 'denied' && (
            <button
              type="button"
              onClick={onOpenPermissions}
              className="rounded-xl bg-[#E53950] text-white px-3 py-2 text-xs font-extrabold cursor-pointer"
            >
              Allow GPS
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleMySharing(!mySharingEnabled)}
            className={`rounded-xl px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
              mySharingEnabled
                ? 'bg-[#EBFBF3] border-[#A8F5CF] text-[#0B3D2E]'
                : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
            }`}
            title="Pause or resume your live location sharing"
          >
            {mySharingEnabled ? (
              <>
                <Eye className="h-3.5 w-3.5 text-[#16A36A]" /> Sharing On
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5 text-[#B45309]" /> Sharing Paused
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowServices((s) => !s)}
            className={`rounded-xl px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
              showServices
                ? 'bg-[#0B3D2E] border-[#0B3D2E] text-white'
                : 'bg-white border-[#CBDED4] text-[#0B3D2E]'
            }`}
          >
            <Hospital className="h-3.5 w-3.5" />
            Help Places
          </button>
          <button
            type="button"
            onClick={() => {
              setFollowId(null);
              setFitNonce((n) => n + 1);
            }}
            className="rounded-xl bg-white border border-[#CBDED4] hover:border-[#16A36A] px-3 py-2 text-xs font-bold text-[#0B3D2E] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Crosshair className="h-3.5 w-3.5 text-[#16A36A]" />
            Fit All
          </button>
        </div>
      </div>

      {/* Live Google Map Container (explicit height required per CF2) */}
      <div className="rounded-3xl overflow-hidden border border-[#D4E6DC] bg-white shadow-xs">
        {!apiKey ? (
          <div className="h-[420px] flex flex-col items-center justify-center p-6 text-center gap-2">
            <Shield className="h-10 w-10 text-[#16A36A]" />
            <div className="text-base font-extrabold text-[#0B3D2E]">
              Google Maps key not configured
            </div>
            <p className="text-xs text-[#546B60] max-w-sm">
              Set <span className="font-mono-tabular font-bold">VITE_GOOGLE_MAPS_API_KEY</span> to
              load the live interactive map.
            </p>
          </div>
        ) : (
          <div className="h-[420px] sm:h-[500px] w-full relative">
            <APIProvider apiKey={apiKey}>
              <GoogleMap
                defaultCenter={KARACHI_CENTER}
                defaultZoom={12}
                mapId="DEMO_MAP_ID"
                gestureHandling="greedy"
                disableDefaultUI={false}
                streetViewControl={false}
                mapTypeControl={false}
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                onDragstart={() => setFollowId(null)}
                className="h-full w-full"
              >
                <TrailAndCameraController
                  members={members}
                  trails={trails}
                  colorById={colorById}
                  followProfileId={followId}
                  fitNonce={fitNonce}
                />

                {/* Connected Family Live Markers */}
                {members.map((m) => {
                  if (!m.location) return null;
                  const bg = m.hasActiveEmergency
                    ? '#E53950'
                    : colorById[m.profileId] || '#16A36A';
                  const isFollowed = followId === m.profileId;
                  return (
                    <AdvancedMarker
                      key={m.profileId}
                      position={{lat: m.location.latitude, lng: m.location.longitude}}
                      title={m.fullName}
                      zIndex={m.hasActiveEmergency ? 100 : isFollowed ? 80 : 50}
                      onClick={() => {
                        setSelectedServiceId(null);
                        setSelectedMemberId(m.profileId);
                        setFollowId(m.profileId);
                      }}
                    >
                      <div className="flex flex-col items-center select-none cursor-pointer">
                        <div className="mb-1 rounded-full bg-white/95 border border-[#CBDED4] px-2 py-0.5 text-[10px] font-extrabold text-[#0B3D2E] shadow-sm whitespace-nowrap">
                          {m.fullName.split(' ')[0]}
                          {m.profileId === myProfileId ? ' (You)' : ''}
                        </div>
                        <div className="relative flex items-center justify-center">
                          {(m.hasActiveEmergency || isFollowed) && (
                            <span
                              className="absolute h-12 w-12 rounded-full animate-ping opacity-40"
                              style={{backgroundColor: bg}}
                            />
                          )}
                          <div
                            className="relative h-10 w-10 rounded-full border-3 border-white shadow-lg flex items-center justify-center text-white text-xs font-extrabold"
                            style={{backgroundColor: bg}}
                          >
                            {m.fullName.slice(0, 2).toUpperCase()}
                          </div>
                        </div>
                      </div>
                    </AdvancedMarker>
                  );
                })}

                {/* Optional Verified Karachi Emergency Services Pins */}
                {showServices &&
                  services.map((s) => (
                    <AdvancedMarker
                      key={s.id}
                      position={{lat: s.latitude, lng: s.longitude}}
                      title={s.name}
                      zIndex={20}
                      onClick={() => {
                        setSelectedMemberId(null);
                        setSelectedServiceId(s.id);
                      }}
                    >
                      <div
                        className={`h-7 w-7 rounded-full border-2 border-white shadow-md flex items-center justify-center text-[10px] font-extrabold text-white cursor-pointer ${
                          s.category === 'police'
                            ? 'bg-[#1D4ED8]'
                            : s.category === 'hospital'
                              ? 'bg-[#DC2626]'
                              : 'bg-[#0F766E]'
                        }`}
                      >
                        {s.category === 'police' ? 'P' : s.category === 'hospital' ? 'H' : '+'}
                      </div>
                    </AdvancedMarker>
                  ))}

                {/* Member InfoWindow */}
                {selectedMember && selectedMember.location && (
                  <InfoWindow
                    position={{
                      lat: selectedMember.location.latitude,
                      lng: selectedMember.location.longitude,
                    }}
                    onCloseClick={() => setSelectedMemberId(null)}
                  >
                    <div className="p-1 min-w-[180px] text-[#17221D] space-y-1">
                      <div className="text-sm font-extrabold text-[#0B3D2E]">
                        {selectedMember.fullName}
                      </div>
                      <div className="text-xs text-[#546B60] capitalize">
                        {selectedMember.role} • {selectedMember.location.batteryPercent}% battery
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[#16A36A] font-bold">
                        {formatAgo(selectedMember.location.updatedAt, nowMs)} •{' '}
                        {estimateSpeedKmh(trails[selectedMember.profileId])} km/h
                      </div>
                      <div className="text-[11px] text-[#647B70] font-mono-tabular">
                        ±{selectedMember.location.accuracyMeters}m accuracy
                      </div>
                      <a
                        href={`https://www.google.com/maps/search/?api=1&query=${selectedMember.location.latitude},${selectedMember.location.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 pt-1 text-[11px] font-bold text-[#16A36A]"
                      >
                        Directions <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </InfoWindow>
                )}

                {/* Service InfoWindow */}
                {selectedService && (
                  <InfoWindow
                    position={{lat: selectedService.latitude, lng: selectedService.longitude}}
                    onCloseClick={() => setSelectedServiceId(null)}
                  >
                    <div className="p-1 min-w-[180px] text-[#17221D] space-y-1">
                      <div className="text-sm font-extrabold text-[#0B3D2E]">
                        {selectedService.name}
                      </div>
                      <div className="text-xs text-[#546B60] capitalize">
                        {selectedService.category.replace('_', ' ')} • {selectedService.area}
                      </div>
                      <a
                        href={`tel:${selectedService.phone}`}
                        className="inline-block text-xs font-extrabold text-[#16A36A] pt-1"
                      >
                        Call {selectedService.phone}
                      </a>
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>
            </APIProvider>

            {followId && (
              <div className="absolute top-3 left-3 rounded-full bg-[#0B3D2E]/90 text-white px-3 py-1.5 text-[11px] font-bold flex items-center gap-1.5 shadow-md">
                <Navigation className="h-3 w-3 text-[#4ADE80]" />
                Following{' '}
                {members.find((m) => m.profileId === followId)?.fullName.split(' ')[0] ?? 'member'}
              </div>
            )}
          </div>
        )}
      </div>

      {/* inDrive-style Live Family Tracker Cards */}
      <div className="space-y-2.5">
        {members.map((m) => {
          const speed = estimateSpeedKmh(trails[m.profileId]);
          const trailCount = trails[m.profileId]?.length ?? 0;
          const locAgeSec = m.location
            ? Math.max(0, Math.round((nowMs - new Date(m.location.updatedAt).getTime()) / 1000))
            : Infinity;
          const isLive = Boolean(m.location && m.location.isOnline && locAgeSec < 60);
          const isFollowing = followId === m.profileId;
          const color = m.hasActiveEmergency ? '#E53950' : colorById[m.profileId] || '#16A36A';

          return (
            <div
              key={m.memberId}
              className={`rounded-2xl border bg-white p-4 flex flex-wrap items-center justify-between gap-3 ${
                m.hasActiveEmergency
                  ? 'border-[#E53950] ring-2 ring-[#FFE4E6]'
                  : isFollowing
                    ? 'border-[#16A36A]'
                    : 'border-[#D4E6DC]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="h-11 w-11 rounded-full text-white font-extrabold text-sm flex items-center justify-center shrink-0 relative"
                  style={{backgroundColor: color}}
                >
                  {m.fullName.slice(0, 2).toUpperCase()}
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white ${
                      isLive ? 'bg-[#22C55E]' : 'bg-[#94A3B8]'
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-[#17221D] truncate">
                    {m.fullName}
                    {m.profileId === myProfileId ? ' (You)' : ''}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-[#546B60] font-medium">
                    <span className={isLive ? 'text-[#15803D] font-bold' : ''}>
                      {m.location ? formatAgo(m.location.updatedAt, nowMs) : 'No GPS yet'}
                    </span>
                    {m.location && (
                      <>
                        <span className="font-mono-tabular">{speed} km/h</span>
                        <span className="inline-flex items-center gap-0.5 font-mono-tabular">
                          <BatteryCharging className="h-3 w-3 text-[#16A36A]" />
                          {m.location.batteryPercent}%
                        </span>
                        <span className="font-mono-tabular">±{m.location.accuracyMeters}m</span>
                        {trailCount > 1 && <span>{trailCount} pts</span>}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {m.location ? (
                <button
                  type="button"
                  onClick={() => {
                    setFollowId(m.profileId);
                    setSelectedMemberId(m.profileId);
                  }}
                  className={`rounded-xl px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                    isFollowing
                      ? 'bg-[#16A36A] text-white'
                      : 'bg-[#EBFBF3] border border-[#A8F5CF] text-[#0B3D2E]'
                  }`}
                >
                  <Navigation className="h-3.5 w-3.5" />
                  {isFollowing ? 'Following' : 'Track Live'}
                </button>
              ) : (
                <span className="text-[11px] font-bold text-[#B45309] text-right max-w-[160px]">
                  {m.sharingEnabled
                    ? m.profileId === myProfileId
                      ? 'Tap Refresh GPS'
                      : 'Open app & Allow GPS on this phone'
                    : 'Sharing paused'}
                </span>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[#647B70] leading-relaxed text-center px-2">
        Map data via Google Maps Platform. For emergency dispatch always call <strong>15</strong>,{' '}
        <strong>1122</strong>, or <strong>115</strong> directly.
      </p>
    </div>
  );
}
