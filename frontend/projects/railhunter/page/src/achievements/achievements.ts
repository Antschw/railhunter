import {
  NETWORK_KM,
  type NationalStation,
  type Position,
  type RegionCode,
  type Trip,
} from '../core/models';
import type { RegionGrid } from '../core/region-grid';
import { distMeters, uniqueKm } from '../stats/coverage';

/** A station of the bottom decile of annual ridership has at most this many travellers a year. */
export const LOW_RIDERSHIP_MAX = 2196;

/** A path is simplified: its segments are sampled every this many metres at most. */
const PATH_SAMPLE_METERS = 500;

export type AchievementCategory =
  'distance' | 'coverage' | 'mode' | 'region' | 'station' | 'international';

/** Everything an achievement needs, computed once from the journeys of both networks. */
export interface AchievementContext {
  /** Unique kilometres of network covered, both networks on the national grid. */
  readonly uniqueKm: number;
  readonly hasNightTrain: boolean;
  readonly hasIdfJourney: boolean;
  readonly hasTer: boolean;
  readonly hasInternational: boolean;
  readonly visitedRegions: ReadonlySet<RegionCode>;
  /** The regions of the grid whose network is not empty; "eclectique" requires them all. */
  readonly requiredRegions: readonly RegionCode[];
  readonly hasLowRidershipStation: boolean;
}

export interface AchievementDefinition {
  readonly id: string;
  readonly category: AchievementCategory;
  /** The value the progress reaches when the achievement unlocks. */
  readonly target: number | ((context: AchievementContext) => number);
  /** The current value divided by the target, unclamped; at least 1 means unlocked. */
  readonly progress: (context: AchievementContext) => number;
}

export interface EvaluatedAchievement {
  readonly id: string;
  readonly category: AchievementCategory;
  readonly target: number;
  readonly unlocked: boolean;
  /** Between 0 and 1, for a progress bar. */
  readonly progress: number;
}

/**
 * Every achievement, as data. The title and the description are the translation keys
 * `railhunter.achievements.items.<id>.title` and `.description`.
 */
export const ACHIEVEMENTS: readonly AchievementDefinition[] = [
  {
    id: 'voyageur',
    category: 'distance',
    target: 1000,
    progress: (context) => context.uniqueKm / 1000,
  },
  {
    id: 'grand-voyageur',
    category: 'distance',
    target: 3000,
    progress: (context) => context.uniqueKm / 3000,
  },
  {
    id: 'explorateur',
    category: 'coverage',
    target: NETWORK_KM.NATIONAL * 0.1,
    progress: (context) => context.uniqueKm / (NETWORK_KM.NATIONAL * 0.1),
  },
  {
    id: 'christophe-colomb',
    category: 'coverage',
    target: NETWORK_KM.NATIONAL * 0.75,
    progress: (context) => context.uniqueKm / (NETWORK_KM.NATIONAL * 0.75),
  },
  {
    id: 'noctambule',
    category: 'mode',
    target: 1,
    progress: (context) => (context.hasNightTrain ? 1 : 0),
  },
  {
    id: 'francilien',
    category: 'mode',
    target: 1,
    progress: (context) => (context.hasIdfJourney ? 1 : 0),
  },
  {
    id: 'presque-breton',
    category: 'region',
    target: 1,
    progress: (context) => (context.visitedRegions.has('BRE') ? 1 : 0),
  },
  {
    id: 'hop-la',
    category: 'region',
    target: 1,
    progress: (context) => (context.visitedRegions.has('GES') ? 1 : 0),
  },
  {
    id: 'franchouillard',
    category: 'mode',
    target: 1,
    progress: (context) => (context.hasTer ? 1 : 0),
  },
  {
    id: 'connaisseur',
    category: 'station',
    target: 1,
    progress: (context) => (context.hasLowRidershipStation ? 1 : 0),
  },
  {
    id: 'eclectique',
    category: 'region',
    target: (context) => context.requiredRegions.length,
    progress: (context) =>
      context.requiredRegions.length === 0
        ? 0
        : context.requiredRegions.filter((code) => context.visitedRegions.has(code)).length /
          context.requiredRegions.length,
  },
  {
    id: 'enfant-du-monde',
    category: 'international',
    target: 1,
    progress: (context) => (context.hasInternational ? 1 : 0),
  },
];

/**
 * The region of an endpoint of a journey: the region of the national station with this id, or,
 * for an unknown id, the region of the grid at the end of the path.
 */
function endpointRegion(
  stationId: string,
  endpoint: Position | undefined,
  stationsById: ReadonlyMap<string, NationalStation>,
  regionGrid: RegionGrid | null,
): RegionCode | null {
  const station = stationsById.get(stationId);
  if (station) return station.region;
  return endpoint && regionGrid ? regionGrid.at(endpoint[0], endpoint[1]) : null;
}

/**
 * Derives the context of every achievement from the journeys of both networks, the national
 * stations (their region and ridership decide the station achievements) and the region grid.
 *
 * @remarks The visited regions come from the path of each journey, sampled every
 * {@link PATH_SAMPLE_METERS} metres at most because a path is simplified, plus the regions of its
 * endpoints. A national journey to a station known with a `null` region is international.
 */
export function achievementContext(
  trips: readonly Trip[],
  nationalStations: readonly NationalStation[],
  regionGrid: RegionGrid | null,
): AchievementContext {
  const stationsById = new Map(nationalStations.map((station) => [station.id, station]));

  let hasNightTrain = false;
  let hasIdfJourney = false;
  let hasTer = false;
  let hasInternational = false;
  let hasLowRidershipStation = false;
  const visitedRegions = new Set<RegionCode>();

  const visit = (lon: number, lat: number): void => {
    const region = regionGrid?.at(lon, lat) ?? null;
    if (region !== null) visitedRegions.add(region);
  };

  const unique = uniqueKm(trips, 'NATIONAL');

  for (const trip of trips) {
    if (trip.trainType === 'NIGHT_TRAIN') hasNightTrain = true;
    if (trip.network === 'IDF') hasIdfJourney = true;
    if (trip.trainType === 'TER') hasTer = true;

    const endpoints: readonly (readonly [string, Position | undefined])[] = [
      [trip.fromId, trip.path[0]],
      [trip.toId, trip.path[trip.path.length - 1]],
    ];
    for (const [stationId, endpoint] of endpoints) {
      const station = stationsById.get(stationId);
      if (station && station.ridership > 0 && station.ridership <= LOW_RIDERSHIP_MAX) {
        hasLowRidershipStation = true;
      }
      if (trip.network === 'NATIONAL' && station && station.region === null) {
        hasInternational = true;
      }
      const region = endpointRegion(stationId, endpoint, stationsById, regionGrid);
      if (region !== null) visitedRegions.add(region);
    }

    const pts = trip.path;
    if (pts.length === 1) {
      visit(pts[0][0], pts[0][1]);
    }
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segLen = distMeters(a, b);
      const steps = Math.max(1, Math.ceil(segLen / PATH_SAMPLE_METERS));
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        visit(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
      }
    }
  }

  const requiredRegions = (regionGrid?.regions ?? [])
    .filter((region) => region.networkKm > 0)
    .map((region) => region.code);

  return {
    uniqueKm: unique,
    hasNightTrain,
    hasIdfJourney,
    hasTer,
    hasInternational,
    visitedRegions,
    requiredRegions,
    hasLowRidershipStation,
  };
}

/** Evaluates every achievement against the context; `progress` is clamped between 0 and 1. */
export function evaluateAchievements(context: AchievementContext): readonly EvaluatedAchievement[] {
  return ACHIEVEMENTS.map((definition) => {
    const raw = definition.progress(context);
    return {
      id: definition.id,
      category: definition.category,
      target:
        typeof definition.target === 'function' ? definition.target(context) : definition.target,
      unlocked: raw >= 1,
      progress: Math.min(1, Math.max(0, raw)),
    };
  });
}
