import React from 'react';
import {ExternalLink, Navigation} from 'lucide-react';
import type {GpsPoint} from '../types/emergency';
import {KARACHI_LANDMARKS, formatShortTime, getOfflineAreaReference} from '../lib/formatters';
import {buildGoogleMapsLink} from '../lib/smsFallback';

interface KarachiRoutePlotProps {
  points: GpsPoint[];
  lastKnownLocation: GpsPoint | null;
}

export const KarachiRoutePlot: React.FC<KarachiRoutePlotProps> = ({
  points,
  lastKnownLocation,
}) => {
  const width = 640;
  const height = 280;
  const pad = 34;

  // Frame bounds around recorded points or default Karachi metropolitan area
  const hasPoints = points.length > 0;
  const baseLats = hasPoints
    ? points.map((p) => p.latitude)
    : KARACHI_LANDMARKS.map((l) => l.lat);
  const baseLngs = hasPoints
    ? points.map((p) => p.longitude)
    : KARACHI_LANDMARKS.map((l) => l.lng);

  const minLatRaw = Math.min(...baseLats);
  const maxLatRaw = Math.max(...baseLats);
  const minLngRaw = Math.min(...baseLngs);
  const maxLngRaw = Math.max(...baseLngs);

  const latSpan = Math.max(0.018, maxLatRaw - minLatRaw + 0.012);
  const lngSpan = Math.max(0.028, maxLngRaw - minLngRaw + 0.018);

  const centerLat = (minLatRaw + maxLatRaw) / 2;
  const centerLng = (minLngRaw + maxLngRaw) / 2;

  const minLat = centerLat - latSpan / 2;
  const maxLat = centerLat + latSpan / 2;
  const minLng = centerLng - lngSpan / 2;
  const maxLng = centerLng + lngSpan / 2;

  const projectX = (lng: number) => pad + ((lng - minLng) / (maxLng - minLng)) * (width - pad * 2);
  const projectY = (lat: number) =>
    height - pad - ((lat - minLat) / (maxLat - minLat)) * (height - pad * 2);

  const sortedPoints = [...points].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime(),
  );

  const polyline = sortedPoints
    .map((p) => `${projectX(p.longitude).toFixed(1)},${projectY(p.latitude).toFixed(1)}`)
    .join(' ');

  const visibleLandmarks = KARACHI_LANDMARKS.filter(
    (lm) => lm.lat >= minLat && lm.lat <= maxLat && lm.lng >= minLng && lm.lng <= maxLng,
  ).slice(0, 6);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#111812]">
            Offline Coordinate Plot
          </h3>
          <p className="text-xs text-[#4B554D]">
            Rendered locally without internet map tiles · {points.length}{' '}
            {points.length === 1 ? 'recorded fix' : 'recorded fixes'}
          </p>
        </div>
        {lastKnownLocation && (
          <a
            href={buildGoogleMapsLink(lastKnownLocation.latitude, lastKnownLocation.longitude)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#C8D1C9] bg-white px-3 py-1.5 text-xs font-semibold text-[#111812] transition-colors hover:bg-[#F2F4F2] whitespace-nowrap shrink-0"
          >
            Open Google Maps
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-[#DDE2DD] bg-[#F2F5F2]">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="block h-[240px] w-full sm:h-[260px]"
          role="img"
          aria-label="Offline GPS coordinate plot showing recorded locations and Karachi landmarks"
        >
          {/* Subtle graticule lines */}
          {[0.2, 0.4, 0.6, 0.8].map((t) => (
            <React.Fragment key={t}>
              <line
                x1={pad}
                y1={pad + t * (height - pad * 2)}
                x2={width - pad}
                y2={pad + t * (height - pad * 2)}
                stroke="#DDE2DD"
                strokeWidth="1"
              />
              <line
                x1={pad + t * (width - pad * 2)}
                y1={pad}
                x2={pad + t * (width - pad * 2)}
                y2={height - pad}
                stroke="#DDE2DD"
                strokeWidth="1"
              />
            </React.Fragment>
          ))}

          {/* Offline landmark references */}
          {visibleLandmarks.map((lm) => {
            const x = projectX(lm.lng);
            const y = projectY(lm.lat);
            return (
              <g key={lm.name}>
                <circle cx={x} cy={y} r="3" fill="#8C978E" />
                <text
                  x={x + 7}
                  y={y + 4}
                  fontSize="10"
                  fill="#4B554D"
                  fontFamily="Plus Jakarta Sans, sans-serif"
                >
                  {lm.name}
                </text>
              </g>
            );
          })}

          {/* Track polyline */}
          {sortedPoints.length > 1 && (
            <polyline
              points={polyline}
              fill="none"
              stroke="#15803D"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Recorded fixes */}
          {sortedPoints.map((pt, idx) => {
            const x = projectX(pt.longitude);
            const y = projectY(pt.latitude);
            const isLatest = idx === sortedPoints.length - 1;
            const fill = pt.syncStatus === 'pending_upload' ? '#B45309' : '#15803D';

            return (
              <g key={pt.id}>
                {isLatest && (
                  <circle
                    cx={x}
                    cy={y}
                    r={Math.min(26, Math.max(12, pt.accuracyMeters / 3))}
                    fill={fill}
                    fillOpacity="0.14"
                    stroke={fill}
                    strokeWidth="1"
                    strokeDasharray="4 3"
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={isLatest ? 6 : 4}
                  fill={fill}
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              </g>
            );
          })}

          {/* Axis bounds readout */}
          <text
            x={pad}
            y={height - 10}
            fontSize="10"
            fill="#616C63"
            fontFamily="IBM Plex Mono, monospace"
          >
            {minLat.toFixed(4)}°N, {minLng.toFixed(4)}°E
          </text>
          <text
            x={width - pad}
            y={18}
            textAnchor="end"
            fontSize="10"
            fill="#616C63"
            fontFamily="IBM Plex Mono, monospace"
          >
            {maxLat.toFixed(4)}°N, {maxLng.toFixed(4)}°E
          </text>
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B554D]">
        <div className="flex flex-wrap items-center gap-3">
          <span>Green circle: Synced fix</span>
          <span aria-hidden="true">·</span>
          <span>Amber circle: Pending offline upload</span>
          <span aria-hidden="true">·</span>
          <span>Dashed ring: Accuracy radius</span>
        </div>
        {lastKnownLocation ? (
          <div className="inline-flex items-center gap-1.5 font-mono-tabular text-[#111812]">
            <Navigation className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
            <span>{getOfflineAreaReference(lastKnownLocation.latitude, lastKnownLocation.longitude)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatShortTime(lastKnownLocation.timestamp)}</span>
          </div>
        ) : (
          <span>No GPS fix recorded yet</span>
        )}
      </div>
    </div>
  );
};
