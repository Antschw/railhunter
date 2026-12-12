import {
  NETWORK_KM,
  type Network,
  type Position,
  type RegionCode,
  type TrainType,
  type Trip,
} from '../core/models';
import type { RegionGrid } from '../core/region-grid';
import { distMeters, uniqueKm } from './coverage';

/** A station the passed-stations count looks for along the paths. */
export interface LocatedStation {
  readonly id: string;
  readonly name: string;
  readonly lon: number;
  readonly lat: number;
}

export interface JourneyExtremum {
  readonly fromName: string;
  readonly toName: string;
  readonly distanceKm: number;
}

export interface TypeStat {
  readonly type: TrainType;
  readonly trips: number;
  /** Unique kilometres covered by this kind of train. */
  readonly km: number;
  /** Share of the unique kilometres, in percent. */
  readonly share: number;
}

export interface RegionStat {
  readonly code: RegionCode;
  readonly km: number;
  readonly pctNetwork: number;
  readonly trips: number;
}

export interface LineStat {
  readonly lineCode: string | null;
  readonly trips: number;
  readonly km: number;
  readonly share: number;
}

export interface PassedStations {
  readonly passedCount: number;
  readonly totalStations: number;
  readonly pctPassed: number;
  readonly endpointCount: number;
  readonly intermediateCount: number;
}

export interface PeriodCount {
  /** `YYYY-MM` for months, `YYYY` for years. */
  readonly key: string;
  readonly count: number;
}

export interface Statistics {
  readonly totalTrips: number;
  /** Sum of the distances of every journey, repeated lines included. */
  readonly cumulativeKm: number;
  /** Kilometres of network covered at least once. */
  readonly uniqueKm: number;
  /** Share of the whole network, in percent. */
  readonly networkPct: number;
  /** Distinct stations of departure and arrival. */
  readonly visitedStations: number;
  readonly passed: PassedStations;
  readonly longest: JourneyExtremum | null;
  readonly shortest: JourneyExtremum | null;
  readonly byType: readonly TypeStat[];
  /** National network only: unique kilometres and coverage per region. */
  readonly byRegion: readonly RegionStat[];
  /** Ile-de-France network only: kilometres and journeys per line. */
  readonly byLine: readonly LineStat[];
  /** Dated journeys per month, oldest first. */
  readonly perMonth: readonly PeriodCount[];
  /** Dated journeys per year, oldest first. */
  readonly perYear: readonly PeriodCount[];
}

/** Distance from a point to a segment, in metres, in a local equirectangular frame. */
function pointToSegmentDistMeters(p: Position, a: Position, b: Position): number {
  const kx = 111320 * Math.cos((p[1] * Math.PI) / 180);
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
 * The stations of the network the journeys have passed through: the stations of departure and
 * arrival, plus every station within 350 m of a path.
 */
export function computePassedStations(
  trips: readonly Trip[],
  networkStations: readonly LocatedStation[],
  maxDistMeters = 350,
  fallbackTotalStations = 2550,
): PassedStations {
  const totalStations = networkStations.length > 0 ? networkStations.length : fallbackTotalStations;
  const stationIdsInNetwork = new Set(networkStations.map((station) => station.id));
  const passedIds = new Set<string>();
  const endpointIds = new Set<string>();

  const CELL = 0.02; // about 2.2 km spatial grid
  const stationGrid = new Map<string, LocatedStation[]>();
  for (const station of networkStations) {
    const key = `${Math.floor(station.lon / CELL)},${Math.floor(station.lat / CELL)}`;
    const list = stationGrid.get(key) ?? [];
    list.push(station);
    stationGrid.set(key, list);
  }

  for (const trip of trips) {
    if (trip.fromId && (stationIdsInNetwork.size === 0 || stationIdsInNetwork.has(trip.fromId))) {
      passedIds.add(trip.fromId);
      endpointIds.add(trip.fromId);
    }
    if (trip.toId && (stationIdsInNetwork.size === 0 || stationIdsInNetwork.has(trip.toId))) {
      passedIds.add(trip.toId);
      endpointIds.add(trip.toId);
    }

    const pts = trip.path;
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
          for (const station of list) {
            if (passedIds.has(station.id)) continue;
            if (pointToSegmentDistMeters([station.lon, station.lat], a, b) <= maxDistMeters) {
              passedIds.add(station.id);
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
    totalStations > 0 ? Math.min(100, Math.round((passedCount / totalStations) * 1000) / 10) : 0;

  return { passedCount, totalStations, pctPassed, endpointCount, intermediateCount };
}

function countByPeriod(trips: readonly Trip[], unit: 'month' | 'year'): readonly PeriodCount[] {
  const counts = new Map<string, number>();
  for (const trip of trips) {
    if (!trip.date) continue;
    const key = unit === 'month' ? trip.date.slice(0, 7) : trip.date.slice(0, 4);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => a.key.localeCompare(b.key));
}

function extremum(
  trips: readonly Trip[],
  pick: (a: Trip, b: Trip) => boolean,
): JourneyExtremum | null {
  let chosen: Trip | null = null;
  for (const trip of trips) {
    if (!chosen || pick(trip, chosen)) chosen = trip;
  }
  if (!chosen) return null;
  return { fromName: chosen.fromName, toName: chosen.toName, distanceKm: chosen.distanceKm };
}

/**
 * Everything the statistics view shows for the journeys of one network and its stations.
 *
 * @remarks The unique kilometres of a region or of a train type are counted on the same grid as
 * {@link uniqueKm}: a cell first seen through a region or a type is not counted again there.
 * The regions come from the region grid served by the API; a point without a region counts for
 * none, and regions whose network is empty are left out.
 */
export function computeStatistics(
  trips: readonly Trip[],
  stations: readonly LocatedStation[],
  network: Network,
  regionGrid: RegionGrid | null,
): Statistics {
  const totalTrips = trips.length;
  const cumulativeKm =
    Math.round(trips.reduce((sum, trip) => sum + (trip.distanceKm || 0), 0) * 10) / 10;
  const unique = uniqueKm(trips, network);
  const networkPct = Math.min(100, Math.round((unique / NETWORK_KM[network]) * 1000) / 10);

  const visitedIds = new Set<string>();
  for (const trip of trips) {
    visitedIds.add(trip.fromId);
    visitedIds.add(trip.toId);
  }

  const stepMeters = network === 'IDF' ? 100 : 300;
  const grid = network === 'IDF' ? 0.001 : 0.003;

  const typeSeen = new Map<TrainType, Set<string>>();
  const typeMeters = new Map<TrainType, number>();
  const typeTrips = new Map<TrainType, number>();

  const regionSeen = new Map<RegionCode, Set<string>>();
  const regionMeters = new Map<RegionCode, number>();
  const regionTrips = new Map<RegionCode, number>();

  const lineKm = new Map<string | null, number>();
  const lineTrips = new Map<string | null, number>();

  for (const trip of trips) {
    typeTrips.set(trip.trainType, (typeTrips.get(trip.trainType) ?? 0) + 1);
    let thisTypeSeen = typeSeen.get(trip.trainType);
    if (!thisTypeSeen) {
      thisTypeSeen = new Set();
      typeSeen.set(trip.trainType, thisTypeSeen);
      typeMeters.set(trip.trainType, 0);
    }

    lineKm.set(trip.lineCode, (lineKm.get(trip.lineCode) ?? 0) + trip.distanceKm);
    lineTrips.set(trip.lineCode, (lineTrips.get(trip.lineCode) ?? 0) + 1);

    const tripRegions = new Set<RegionCode>();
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
        const key = `${Math.round(lonM / grid)},${Math.round(latM / grid)}`;

        if (!thisTypeSeen.has(key)) {
          thisTypeSeen.add(key);
          typeMeters.set(trip.trainType, (typeMeters.get(trip.trainType) ?? 0) + stepDist);
        }

        const region = regionGrid?.at(lonM, latM) ?? null;
        if (region !== null) {
          tripRegions.add(region);
          let thisRegionSeen = regionSeen.get(region);
          if (!thisRegionSeen) {
            thisRegionSeen = new Set();
            regionSeen.set(region, thisRegionSeen);
            regionMeters.set(region, 0);
          }
          if (!thisRegionSeen.has(key)) {
            thisRegionSeen.add(key);
            regionMeters.set(region, (regionMeters.get(region) ?? 0) + stepDist);
          }
        }
      }
    }

    for (const region of tripRegions) {
      regionTrips.set(region, (regionTrips.get(region) ?? 0) + 1);
    }
  }

  const byType: TypeStat[] = [...typeMeters.entries()]
    .map(([type, meters]) => {
      const km = Math.round(meters / 100) / 10;
      return {
        type,
        trips: typeTrips.get(type) ?? 0,
        km,
        share: unique > 0 ? Math.round((km / unique) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.km - a.km);

  const byRegion: RegionStat[] = (regionGrid?.regions ?? [])
    .filter((region) => region.networkKm > 0)
    .map((region) => {
      const km = Math.round((regionMeters.get(region.code) ?? 0) / 100) / 10;
      return {
        code: region.code,
        km,
        pctNetwork: Math.min(100, Math.round((km / region.networkKm) * 1000) / 10),
        trips: regionTrips.get(region.code) ?? 0,
      };
    })
    .sort((a, b) => b.km - a.km);

  const byLine: LineStat[] = [...lineKm.entries()]
    .map(([lineCode, kmRaw]) => {
      const km = Math.round(kmRaw * 10) / 10;
      return {
        lineCode,
        trips: lineTrips.get(lineCode) ?? 0,
        km,
        share: cumulativeKm > 0 ? Math.round((km / cumulativeKm) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.km - a.km);

  return {
    totalTrips,
    cumulativeKm,
    uniqueKm: unique,
    networkPct,
    visitedStations: visitedIds.size,
    passed: computePassedStations(trips, stations),
    longest: extremum(trips, (a, b) => a.distanceKm > b.distanceKm),
    shortest: extremum(trips, (a, b) => a.distanceKm < b.distanceKm),
    byType,
    byRegion,
    byLine,
    perMonth: countByPeriod(trips, 'month'),
    perYear: countByPeriod(trips, 'year'),
  };
}
