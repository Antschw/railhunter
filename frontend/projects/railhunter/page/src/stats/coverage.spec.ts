import { describe, expect, it } from 'vitest';

import { tripFixture } from '../core/trip-fixtures';
import type { Trip } from '../core/models';
import { uniqueKm } from './coverage';

/** A straight east-west journey of `km` kilometres around latitude 48. */
function journeyOf(km: number, overrides: Partial<Trip> = {}): Trip {
  const metersPerDegree = 111320 * Math.cos((48 * Math.PI) / 180);
  return tripFixture({
    path: [
      [2.0, 48.0],
      [2.0 + (km * 1000) / metersPerDegree, 48.0],
    ],
    distanceKm: km,
    ...overrides,
  });
}

describe('uniqueKm', () => {
  it('counts a journey once, however many times it is repeated', () => {
    const trip = journeyOf(10);
    expect(uniqueKm([trip, trip, trip], 'NATIONAL')).toBeCloseTo(10, 1);
  });

  it('sums disjoint journeys and rounds to a tenth of a kilometre', () => {
    const a = journeyOf(10, { id: 'a', path: [[2.0, 48.0], [2.13, 48.0]] });
    const b = journeyOf(5, { id: 'b', path: [[3.0, 48.0], [3.07, 48.0]] });
    expect(uniqueKm([a, b], 'NATIONAL')).toBeCloseTo(15, 1);
  });

  it('ignores journeys without a path of two points', () => {
    expect(uniqueKm([tripFixture({ path: [] }), tripFixture({ path: [[2, 48]] })], 'NATIONAL')).toBe(0);
  });

  it('uses a finer grid on the Ile-de-France network', () => {
    // Two parallel 1 km journeys 50 m apart: the 0.003 national grid folds them into one
    // cell per step, the 0.001 Ile-de-France grid counts both.
    const metersPerDegreeLon = 111320 * Math.cos((48 * Math.PI) / 180);
    const metersPerDegreeLat = 110540;
    const oneKm = 1000 / metersPerDegreeLon;
    const offset = 50 / metersPerDegreeLat;
    const a = tripFixture({ path: [[2.0, 48.0], [2.0 + oneKm, 48.0]] });
    const b = tripFixture({ id: 'b', path: [[2.0, 48.0 + offset], [2.0 + oneKm, 48.0 + offset]] });

    expect(uniqueKm([a, b], 'NATIONAL')).toBeCloseTo(1, 1);
    expect(uniqueKm([a, b], 'IDF')).toBeCloseTo(2, 1);
  });
});
