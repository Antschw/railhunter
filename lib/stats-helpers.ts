import type { Trip } from './types.ts';
import { REGIONS_METRO, getRegionFromCoordinates, TOTAL_NATIONAL_NETWORK_KM } from './regions.ts';
import { TRAIN_COLORS } from './types.ts';
import { getIdfLine } from './idf-catalog.ts';

export interface RegionStat {
  id: string;
  name: string;
  kmTravelled: number;
  totalNetworkKm: number;
  pctNetwork: number;
  tripCount: number;
  color: string;
}

export interface TrainTypeStat {
  type: string;
  kmTravelled: number;
  tripCount: number;
  pctOfTotalTravelled: number;
  pctOfNetwork: number;
  color: string;
}

export interface PassedStationsStats {
  passedCount: number;
  totalStations: number;
  pctPassed: number;
  endpointCount: number;
  intermediateCount: number;
}

export interface ComprehensiveStats {
  totalKm: number;
  cumulativeKm: number;
  totalTrips: number;
  pctNationalNetwork: number;
  stations: PassedStationsStats;
  regions: RegionStat[];
  trainTypes: TrainTypeStat[];
}

function pointToSegmentDistM(
  p: [number, number],
  a: [number, number],
  b: [number, number],
): number {
  const lat0 = p[1];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  const px = p[0] * kx;
  const py = p[1] * ky;
  let x = a[0] * kx;
  let y = a[1] * ky;
  let dx = b[0] * kx - x;
  let dy = b[1] * ky - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((px - x) * dx + (py - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = b[0] * kx;
      y = b[1] * ky;
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = px - x;
  dy = py - y;
  return Math.hypot(dx, dy);
}

/**
 * Computes the number of stations on the network that the user's trains have passed through
 * (both departure/arrival stations and intermediate stations along the railway paths).
 */
export function computePassedStationsStats(
  trips: Trip[],
  networkStations: Array<{ id: string; name: string; lon: number; lat: number }> = [],
  maxDistMeters = 350,
  fallbackTotalStations = 2550,
): PassedStationsStats {
  const totalStations = networkStations.length > 0 ? networkStations.length : fallbackTotalStations;
  const stationIdsInNetwork = new Set(networkStations.map((s) => s.id));
  const passedIds = new Set<string>();
  const endpointIds = new Set<string>();

  const CELL = 0.02; // ~2.2km spatial grid
  const stationGrid = new Map<string, Array<{ id: string; lon: number; lat: number }>>();
  for (const s of networkStations) {
    const k = `${Math.floor(s.lon / CELL)},${Math.floor(s.lat / CELL)}`;
    let list = stationGrid.get(k);
    if (!list) {
      list = [];
      stationGrid.set(k, list);
    }
    list.push(s);
  }

  for (const t of trips) {
    if (t.fromId && (stationIdsInNetwork.size === 0 || stationIdsInNetwork.has(t.fromId))) {
      passedIds.add(t.fromId);
      endpointIds.add(t.fromId);
    }
    if (t.toId && (stationIdsInNetwork.size === 0 || stationIdsInNetwork.has(t.toId))) {
      passedIds.add(t.toId);
      endpointIds.add(t.toId);
    }

    const pts = t.path;
    if (!pts || pts.length < 2 || networkStations.length === 0) continue;

    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const minCx = Math.floor(Math.min(a[0], b[0]) / CELL) - 1;
      const maxCx = Math.floor(Math.max(a[0], b[0]) / CELL) + 1;
      const minCy = Math.floor(Math.min(a[1], b[1]) / CELL) - 1;
      const maxCy = Math.floor(Math.max(a[1], b[1]) / CELL) + 1;

      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cy = minCy; cy <= maxCy; cy++) {
          const list = stationGrid.get(`${cx},${cy}`);
          if (!list) continue;
          for (const s of list) {
            if (passedIds.has(s.id)) continue;
            if (pointToSegmentDistM([s.lon, s.lat], a, b) <= maxDistMeters) {
              passedIds.add(s.id);
            }
          }
        }
      }
    }
  }

  const passedCount = passedIds.size;
  const endpointCount = endpointIds.size;
  const intermediateCount = Math.max(0, passedCount - endpointCount);
  const pctPassed =
    totalStations > 0
      ? Math.min(100, Math.round(((passedCount / totalStations) * 100) * 10) / 10)
      : 0;

  return {
    passedCount,
    totalStations,
    pctPassed,
    endpointCount,
    intermediateCount,
  };
}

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

export function computeComprehensiveStats(
  trips: Trip[],
  networkStations: Array<{ id: string; name: string; lon: number; lat: number }> = [],
): ComprehensiveStats {
  const cumulativeKm = Math.round(trips.reduce((sum, t) => sum + (t.distanceKm || 0), 0) * 10) / 10;
  const totalTrips = trips.length;

  const GRID = 0.003; // ~300m spatial grid for deduplicating repeated routes
  const stepMeters = 300;

  const globalSeen = new Set<string>();
  let globalUniqueMeters = 0;

  const regionSeen = new Map<string, Set<string>>();
  const regionMeters = new Map<string, number>();
  const regionTripCount = new Map<string, number>();

  const typeSeen = new Map<string, Set<string>>();
  const typeMeters = new Map<string, number>();
  const typeTripCount = new Map<string, number>();

  for (const t of trips) {
    const pts = t.path;
    if (!pts || pts.length < 2) continue;

    let type = t.trainType || 'Autre';
    if (t.lineName) {
      const idf = getIdfLine(t.lineName);
      if (idf) type = idf.modeLabel;
    }
    typeTripCount.set(type, (typeTripCount.get(type) ?? 0) + 1);

    if (!typeSeen.has(type)) {
      typeSeen.set(type, new Set());
      typeMeters.set(type, 0);
    }
    const thisTypeSeen = typeSeen.get(type)!;

    const tripRegions = new Set<string>();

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

        // 1. Global unique network coverage
        if (!globalSeen.has(key)) {
          globalSeen.add(key);
          globalUniqueMeters += stepDist;
        }

        // 2. Regional unique network coverage
        const region = getRegionFromCoordinates(lonM, latM);
        tripRegions.add(region);
        if (!regionSeen.has(region)) {
          regionSeen.set(region, new Set());
          regionMeters.set(region, 0);
        }
        const thisRegSeen = regionSeen.get(region)!;
        if (!thisRegSeen.has(key)) {
          thisRegSeen.add(key);
          regionMeters.set(region, (regionMeters.get(region) ?? 0) + stepDist);
        }

        // 3. Train type unique network coverage
        if (!thisTypeSeen.has(key)) {
          thisTypeSeen.add(key);
          typeMeters.set(type, (typeMeters.get(type) ?? 0) + stepDist);
        }
      }
    }

    for (const r of tripRegions) {
      regionTripCount.set(r, (regionTripCount.get(r) ?? 0) + 1);
    }
  }

  const totalUniqueKm = Math.round(globalUniqueMeters / 100) / 10;
  const pctNationalNetwork = Math.min(
    100,
    Math.round(((totalUniqueKm / TOTAL_NATIONAL_NETWORK_KM) * 100) * 10) / 10,
  );

  // 1. Regional Breakdown with unique km
  const regions: RegionStat[] = REGIONS_METRO.map((reg) => {
    const kmTravelled = Math.round(((regionMeters.get(reg.name) ?? 0) / 100)) / 10;
    const tripCount = regionTripCount.get(reg.name) ?? 0;
    const pctNetwork = Math.min(100, Math.round(((kmTravelled / reg.totalKm) * 100) * 10) / 10);
    return {
      id: reg.id,
      name: reg.name,
      kmTravelled,
      totalNetworkKm: reg.totalKm,
      pctNetwork,
      tripCount,
      color: reg.color,
    };
  }).sort((a, b) => b.kmTravelled - a.kmTravelled);

  // 2. Train Type Breakdown with unique km
  const trainTypes: TrainTypeStat[] = Array.from(typeMeters.entries()).map(([type, meters]) => {
    const kmTravelled = Math.round((meters / 100)) / 10;
    const pctOfTotalTravelled = totalUniqueKm > 0 ? Math.round((kmTravelled / totalUniqueKm) * 1000) / 10 : 0;
    const pctOfNetwork = Math.min(100, Math.round(((kmTravelled / TOTAL_NATIONAL_NETWORK_KM) * 100) * 10) / 10);
    const color = TRAIN_COLORS[type] ?? TRAIN_COLORS.Autre;
    return {
      type,
      kmTravelled,
      tripCount: typeTripCount.get(type) ?? 0,
      pctOfTotalTravelled,
      pctOfNetwork,
      color,
    };
  }).sort((a, b) => b.kmTravelled - a.kmTravelled);

  const stationsStats = computePassedStationsStats(trips, networkStations, 350, 2550);

  return {
    totalKm: totalUniqueKm,
    cumulativeKm,
    totalTrips,
    pctNationalNetwork,
    stations: stationsStats,
    regions,
    trainTypes,
  };
}
