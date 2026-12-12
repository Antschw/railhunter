import { describe, expect, it } from 'vitest';

import { tripFixture } from '../core/trip-fixtures';
import { NETWORK_KM, type NationalStation, type RegionCode } from '../core/models';
import { RegionGrid } from '../core/region-grid';
import {
  ACHIEVEMENTS,
  achievementContext,
  evaluateAchievements,
  type AchievementContext,
} from './achievements';

const EMPTY_CONTEXT: AchievementContext = {
  uniqueKm: 0,
  hasNightTrain: false,
  hasIdfJourney: false,
  hasTer: false,
  hasInternational: false,
  visitedRegions: new Set(),
  requiredRegions: [],
  hasLowRidershipStation: false,
};

function contextWith(overrides: Partial<AchievementContext>): AchievementContext {
  return { ...EMPTY_CONTEXT, ...overrides };
}

const REQUIRED: readonly RegionCode[] = ['IDF', 'ARA', 'HDF'];

/** A context that reaches exactly the target of the achievement. */
const AT_THRESHOLD: Readonly<Record<string, Partial<AchievementContext>>> = {
  voyageur: { uniqueKm: 1000 },
  'grand-voyageur': { uniqueKm: 3000 },
  explorateur: { uniqueKm: NETWORK_KM.NATIONAL * 0.1 },
  'christophe-colomb': { uniqueKm: NETWORK_KM.NATIONAL * 0.75 },
  noctambule: { hasNightTrain: true },
  francilien: { hasIdfJourney: true },
  'presque-breton': { visitedRegions: new Set(['BRE']) },
  'hop-la': { visitedRegions: new Set(['GES']) },
  franchouillard: { hasTer: true },
  connaisseur: { hasLowRidershipStation: true },
  eclectique: { requiredRegions: REQUIRED, visitedRegions: new Set(REQUIRED) },
  'enfant-du-monde': { hasInternational: true },
};

/** A context that stays just below the target of the achievement. */
const JUST_BELOW: Readonly<Record<string, Partial<AchievementContext>>> = {
  voyageur: { uniqueKm: 999.9 },
  'grand-voyageur': { uniqueKm: 2999.9 },
  explorateur: { uniqueKm: NETWORK_KM.NATIONAL * 0.1 - 0.1 },
  'christophe-colomb': { uniqueKm: NETWORK_KM.NATIONAL * 0.75 - 0.1 },
  noctambule: { hasNightTrain: false },
  francilien: { hasIdfJourney: false },
  'presque-breton': { visitedRegions: new Set(['GES']) },
  'hop-la': { visitedRegions: new Set(['BRE']) },
  franchouillard: { hasTer: false },
  connaisseur: { hasLowRidershipStation: false },
  eclectique: { requiredRegions: REQUIRED, visitedRegions: new Set(REQUIRED.slice(0, 2)) },
  'enfant-du-monde': { hasInternational: false },
};

describe('evaluateAchievements', () => {
  it('evaluates every achievement of the catalogue', () => {
    const evaluated = evaluateAchievements(contextWith({}));
    expect(evaluated.map((achievement) => achievement.id)).toEqual(
      ACHIEVEMENTS.map((definition) => definition.id),
    );
    expect(evaluated).toHaveLength(12);
  });

  it('unlocks every achievement exactly at its threshold', () => {
    for (const definition of ACHIEVEMENTS) {
      const evaluated = evaluateAchievements(contextWith(AT_THRESHOLD[definition.id])).find(
        (achievement) => achievement.id === definition.id,
      );
      expect(evaluated?.unlocked, definition.id).toBe(true);
      expect(evaluated?.progress, definition.id).toBe(1);
    }
  });

  it('keeps every achievement locked just below its threshold', () => {
    for (const definition of ACHIEVEMENTS) {
      const evaluated = evaluateAchievements(contextWith(JUST_BELOW[definition.id])).find(
        (achievement) => achievement.id === definition.id,
      );
      expect(evaluated?.unlocked, definition.id).toBe(false);
      expect(evaluated?.progress, definition.id).toBeLessThan(1);
      expect(evaluated?.progress, definition.id).toBeGreaterThanOrEqual(0);
    }
  });

  it('clamps the progress of an exceeded target between 0 and 1', () => {
    const evaluated = evaluateAchievements(contextWith({ uniqueKm: 50000 }));
    const voyageur = evaluated.find((achievement) => achievement.id === 'voyageur');
    expect(voyageur?.unlocked).toBe(true);
    expect(voyageur?.progress).toBe(1);
  });

  it('reports the share of the required regions for the eclectic achievement', () => {
    const evaluated = evaluateAchievements(
      contextWith({
        requiredRegions: ['BRE', 'GES', 'IDF', 'HDF'],
        visitedRegions: new Set(['BRE', 'GES', 'IDF']),
      }),
    ).find((achievement) => achievement.id === 'eclectique');
    expect(evaluated?.unlocked).toBe(false);
    expect(evaluated?.progress).toBeCloseTo(3 / 4, 5);
    expect(evaluated?.target).toBe(4);
  });
});

const NO_REGION: readonly number[] = [0, -1];

/**
 * A fictional grid for the specs: cells of one degree from (-5, 41). Row 7 (lat 48-49): IDF in
 * columns 7-8, ARA from column 9. Row 8 (lat 49-50): HDF in columns 6-8. Row 0: IDF only in
 * columns 7-8, surrounded by cells without a region. COR is listed with an empty network.
 */
const GRID = new RegionGrid({
  west: -5,
  south: 41,
  cellsPerDegree: 1,
  columns: 15,
  regions: [
    { code: 'IDF', networkKm: 2087 },
    { code: 'ARA', networkKm: 3300 },
    { code: 'HDF', networkKm: 2700 },
    { code: 'COR', networkKm: 0 },
  ],
  rows: [
    [0, -1, 7, 0, 9, -1],
    NO_REGION,
    NO_REGION,
    NO_REGION,
    NO_REGION,
    NO_REGION,
    NO_REGION,
    [0, -1, 7, 0, 9, 1],
    [0, -1, 6, 2, 9, -1],
    NO_REGION,
    NO_REGION,
    NO_REGION,
    NO_REGION,
    NO_REGION,
    NO_REGION,
  ],
});

const STATIONS: readonly NationalStation[] = [
  {
    id: 'paris-lyon',
    name: 'Paris Gare de Lyon',
    lon: 2.37,
    lat: 48.85,
    aliases: [],
    commune: 'Paris',
    ridership: 30000000,
    region: 'IDF',
    services: [],
  },
  {
    id: 'londres',
    name: 'Londres St-Pancras',
    lon: 1.0,
    lat: 51.5,
    aliases: [],
    commune: 'London',
    ridership: 0,
    region: null,
    services: [],
  },
  {
    id: 'petite',
    name: 'Petite Gare',
    lon: 3.0,
    lat: 50.0,
    aliases: [],
    commune: 'Quelque Part',
    ridership: 1000,
    region: 'HDF',
    services: [],
  },
];

describe('achievementContext', () => {
  it('derives the flags and the visited regions from the journeys and the stations by id', () => {
    const context = achievementContext(
      [
        tripFixture({
          id: 'night',
          trainType: 'NIGHT_TRAIN',
          fromId: 'paris-lyon',
          fromName: 'Paris Gare de Lyon',
          toId: 'londres',
          toName: 'Londres St-Pancras',
          path: [
            [2.37, 48.85],
            [1.0, 51.5],
          ],
        }),
        tripFixture({ id: 'idf', network: 'IDF', trainType: 'METRO', lineCode: 'M1' }),
        tripFixture({
          id: 'ter',
          trainType: 'TER',
          fromId: 'petite',
          fromName: 'Petite Gare',
          toId: 'paris-lyon',
          toName: 'Paris Gare de Lyon',
        }),
      ],
      STATIONS,
      GRID,
    );
    expect(context.hasNightTrain).toBe(true);
    expect(context.hasIdfJourney).toBe(true);
    expect(context.hasTer).toBe(true);
    expect(context.hasInternational).toBe(true); // Londres St-Pancras, a known station with region null
    expect(context.hasLowRidershipStation).toBe(true); // Petite Gare, 1 000 travellers a year
    expect(context.visitedRegions.has('IDF')).toBe(true); // Paris Gare de Lyon
    expect(context.visitedRegions.has('ARA')).toBe(false);
    expect(context.requiredRegions).toEqual(['IDF', 'ARA', 'HDF']); // COR has no network
    expect(context.uniqueKm).toBeGreaterThan(0);
  });

  it('takes the region of a station from its record, not from its name', () => {
    const context = achievementContext(
      [
        tripFixture({
          fromId: 'paris-lyon',
          fromName: 'Paris Gare de Lyon',
          toId: 'petite',
          toName: 'Petite Gare',
          path: [
            [2.37, 48.85],
            [3.0, 50.0],
          ],
        }),
      ],
      STATIONS,
      GRID,
    );
    expect(context.visitedRegions.has('IDF')).toBe(true);
    expect(context.visitedRegions.has('ARA')).toBe(false);
  });

  it('unlocks enfant-du-monde for a national journey to a station with region null', () => {
    const context = achievementContext(
      [
        tripFixture({
          fromId: 'paris-lyon',
          fromName: 'Paris Gare de Lyon',
          toId: 'londres',
          toName: 'Londres St-Pancras',
          path: [
            [2.37, 48.85],
            [1.0, 51.5],
          ],
        }),
      ],
      STATIONS,
      GRID,
    );
    const evaluated = evaluateAchievements(context).find(
      (achievement) => achievement.id === 'enfant-du-monde',
    );
    expect(evaluated?.unlocked).toBe(true);
  });

  it('finds the region in the middle of a long straight segment', () => {
    // Both endpoints are in cells without a region; only the middle of the segment is in IDF.
    const context = achievementContext(
      [
        tripFixture({
          fromId: 'unknown-a',
          fromName: 'Ailleurs A',
          toId: 'unknown-b',
          toName: 'Ailleurs B',
          path: [
            [1.5, 41.5],
            [4.5, 41.5],
          ],
        }),
      ],
      STATIONS,
      GRID,
    );
    expect(context.visitedRegions.has('IDF')).toBe(true);
    expect(context.hasInternational).toBe(false); // the endpoints are unknown, not known abroad
  });
});
