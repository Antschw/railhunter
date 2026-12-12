import { describe, expect, it } from 'vitest';

import { tripFixture } from '../core/trip-fixtures';
import { NETWORK_KM } from '../core/models';
import { METROPOLITAN_REGIONS } from '../stats/regions';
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
  hasLowRidershipStation: false,
};

function contextWith(overrides: Partial<AchievementContext>): AchievementContext {
  return { ...EMPTY_CONTEXT, ...overrides };
}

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
  eclectique: { visitedRegions: new Set(METROPOLITAN_REGIONS.map((region) => region.code)) },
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
  eclectique: {
    visitedRegions: new Set(METROPOLITAN_REGIONS.slice(0, 11).map((region) => region.code)),
  },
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

  it('reports the share of metropolitan regions for the eclectic achievement', () => {
    const evaluated = evaluateAchievements(
      contextWith({ visitedRegions: new Set(['BRE', 'GES', 'IDF']) }),
    ).find((achievement) => achievement.id === 'eclectique');
    expect(evaluated?.unlocked).toBe(false);
    expect(evaluated?.progress).toBeCloseTo(3 / 12, 5);
  });
});

describe('achievementContext', () => {
  it('derives the flags and the visited regions from the journeys', () => {
    const context = achievementContext(
      [
        tripFixture({
          id: 'night',
          trainType: 'NIGHT_TRAIN',
          fromName: 'Paris Austerlitz',
          toName: 'Londres St-Pancras',
          toId: 'INT-1',
          path: [
            [2.36, 48.84],
            [1.0, 51.5],
          ],
        }),
        tripFixture({ id: 'idf', network: 'IDF', trainType: 'METRO', lineCode: 'M1' }),
        tripFixture({
          id: 'ter',
          trainType: 'TER',
          fromId: 'station-quiet',
          fromName: 'Petite Gare',
          toName: 'Brest',
        }),
      ],
      [
        {
          id: 'station-quiet',
          name: 'Petite Gare',
          lon: 0,
          lat: 0,
          aliases: [],
          commune: 'Quelque Part',
          ridership: 1000,
          services: [],
        },
      ],
    );
    expect(context.hasNightTrain).toBe(true);
    expect(context.hasIdfJourney).toBe(true);
    expect(context.hasTer).toBe(true);
    expect(context.hasInternational).toBe(true); // Londres St-Pancras
    expect(context.hasLowRidershipStation).toBe(true); // Petite Gare, 1 000 travellers a year
    expect(context.visitedRegions.has('BRE')).toBe(true); // Rennes and Brest
    expect(context.uniqueKm).toBeGreaterThan(0);
  });
});
