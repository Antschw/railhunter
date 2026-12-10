import type { DbTripRow } from './db';
import type { NetworkScope, Stats, TrainType, Trip } from './types';
import { IDF_MODES, TOTAL_NATIONAL_KM, TRAIN_TYPES_NATIONAL } from './types';

function distMeters(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function normalizeTrainType(raw: string): string {
  if ((TRAIN_TYPES_NATIONAL as string[]).includes(raw)) return raw;
  if ((IDF_MODES as string[]).includes(raw)) return raw;
  if (raw === 'Eurostar') return 'TGV';
  if (raw === 'Île-de-France') return 'RER';
  return raw || 'TER';
}

export function rowToTrip(row: DbTripRow): Trip {
  const isIdf =
    row.network === 'idf' ||
    row.train_type === 'Île-de-France' ||
    (IDF_MODES as string[]).includes(row.train_type);

  return {
    id: row.id,
    network: isIdf ? 'idf' : 'national',
    fromId: row.from_id,
    fromName: row.from_name,
    toId: row.to_id,
    toName: row.to_name,
    date: row.date,
    trainType: normalizeTrainType(row.train_type),
    lineName: row.line_name,
    distanceKm: row.distance_km,
    path: JSON.parse(row.path) as [number, number][],
    createdAt: row.created_at,
  };
}

export function isTrainType(value: unknown): value is TrainType {
  return (
    typeof value === 'string' &&
    ((TRAIN_TYPES_NATIONAL as string[]).includes(value) ||
      (IDF_MODES as string[]).includes(value) ||
      value === 'Île-de-France')
  );
}

/** undefined = invalid value, null = empty */
export function parseTripDate(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const d = new Date(`${value}T12:00:00`);
  if (Number.isNaN(d.getTime())) return undefined;
  return value;
}

/**
 * Computes unique kilometres of railway network covered across all trips
 * by discretizing segments onto a ~300m spatial grid so repeated trips on the same
 * line are only counted once toward network coverage.
 */
export function computeUniqueNetworkKm(trips: Trip[], stepMeters = 300): number {
  const seenSegments = new Set<string>();
  let uniqueMeters = 0;
  const GRID = stepMeters <= 120 ? 0.001 : 0.003; // ~100m for IDF, ~300m for national

  for (const trip of trips) {
    const pts = trip.path;
    if (!pts || pts.length < 2) continue;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segLen = distMeters(a, b);
      if (segLen <= 0) continue;

      const steps = Math.max(1, Math.ceil(segLen / stepMeters));
      const stepDist = segLen / steps;
      for (let s = 0; s < steps; s++) {
        const tMid = (s + 0.5) / steps;
        const lonM = a[0] + (b[0] - a[0]) * tMid;
        const latM = a[1] + (b[1] - a[1]) * tMid;
        const key = `${Math.round(lonM / GRID)},${Math.round(latM / GRID)}`;
        if (!seenSegments.has(key)) {
          seenSegments.add(key);
          uniqueMeters += stepDist;
        }
      }
    }
  }

  return Math.round(uniqueMeters / 100) / 10;
}

export function computeStats(trips: Trip[], networkKm: number = TOTAL_NATIONAL_KM): Stats {
  const totalKm = trips.reduce((sum, t) => sum + t.distanceKm, 0);
  const uniqueKm = computeUniqueNetworkKm(trips);
  const networkPercent = Math.min(100, Math.round((uniqueKm / (networkKm || TOTAL_NATIONAL_KM)) * 1000) / 10);

  const stations = new Set<string>();
  for (const t of trips) {
    stations.add(t.fromId);
    stations.add(t.toId);
  }
  let longest: Stats['longest'] = null;
  for (const t of trips) {
    if (!longest || t.distanceKm > longest.distanceKm) {
      longest = { fromName: t.fromName, toName: t.toName, distanceKm: t.distanceKm };
    }
  }
  const byTypeMap = new Map<string, { count: number; km: number }>();
  for (const t of trips) {
    const entry = byTypeMap.get(t.trainType) ?? { count: 0, km: 0 };
    entry.count += 1;
    entry.km += t.distanceKm;
    byTypeMap.set(t.trainType, entry);
  }
  const byType = [...byTypeMap.entries()]
    .map(([type, v]) => ({ type, count: v.count, km: Math.round(v.km * 10) / 10 }))
    .sort((a, b) => b.count - a.count);

  return {
    totalTrips: trips.length,
    totalKm: Math.round(totalKm * 10) / 10,
    uniqueKm,
    networkPercent,
    uniqueStations: stations.size,
    longest,
    byType,
  };
}
