import { NETWORK_KM, type NationalStation, type Trip } from '../core/models';
import { uniqueKm } from '../stats/coverage';
import {
  METROPOLITAN_REGIONS,
  regionOfPoint,
  regionOfStation,
  type RegionCode,
} from '../stats/regions';

/** A station of the bottom decile of annual ridership has at most this many travellers a year. */
export const LOW_RIDERSHIP_MAX = 2196;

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
  readonly hasLowRidershipStation: boolean;
}

export interface AchievementDefinition {
  readonly id: string;
  readonly category: AchievementCategory;
  /** The value the progress reaches when the achievement unlocks. */
  readonly target: number;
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
    target: METROPOLITAN_REGIONS.length,
    progress: (context) =>
      METROPOLITAN_REGIONS.filter((region) => context.visitedRegions.has(region.code)).length /
      METROPOLITAN_REGIONS.length,
  },
  {
    id: 'enfant-du-monde',
    category: 'international',
    target: 1,
    progress: (context) => (context.hasInternational ? 1 : 0),
  },
];

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Derives the context of every achievement from the journeys of both networks and the national
 * stations (their ridership decides the low-ridership achievement).
 */
export function achievementContext(
  trips: readonly Trip[],
  nationalStations: readonly NationalStation[],
): AchievementContext {
  const stationsById = new Map(nationalStations.map((station) => [station.id, station]));
  const stationsByName = new Map(
    nationalStations.map((station) => [normalizeName(station.name), station]),
  );

  let hasNightTrain = false;
  let hasIdfJourney = false;
  let hasTer = false;
  let hasInternational = false;
  let hasLowRidershipStation = false;
  const visitedRegions = new Set<RegionCode>();

  const unique = uniqueKm(trips, 'NATIONAL');

  for (const trip of trips) {
    if (trip.trainType === 'NIGHT_TRAIN') hasNightTrain = true;
    if (trip.network === 'IDF') hasIdfJourney = true;
    if (trip.trainType === 'TER') hasTer = true;

    for (const [stationId, stationName] of [
      [trip.toId, trip.toName],
      [trip.fromId, trip.fromName],
    ] as const) {
      const station = stationsById.get(stationId) ?? stationsByName.get(normalizeName(stationName));
      if (station && station.ridership > 0 && station.ridership <= LOW_RIDERSHIP_MAX) {
        hasLowRidershipStation = true;
      }
    }

    const first = trip.path[0];
    const last = trip.path[trip.path.length - 1];
    const fromRegion = regionOfStation(trip.fromName, first?.[0], first?.[1], trip.fromId);
    const toRegion = regionOfStation(trip.toName, last?.[0], last?.[1], trip.toId);
    if (fromRegion === null || toRegion === null) hasInternational = true;
    if (fromRegion !== null) visitedRegions.add(fromRegion);
    if (toRegion !== null) visitedRegions.add(toRegion);

    for (const point of trip.path) {
      visitedRegions.add(regionOfPoint(point[0], point[1]));
    }
  }

  return {
    uniqueKm: unique,
    hasNightTrain,
    hasIdfJourney,
    hasTer,
    hasInternational,
    visitedRegions,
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
      target: definition.target,
      unlocked: raw >= 1,
      progress: Math.min(1, Math.max(0, raw)),
    };
  });
}
