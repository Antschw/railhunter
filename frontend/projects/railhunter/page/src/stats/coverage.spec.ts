import { describe, expect, it } from 'vitest';

import { tripFixture } from '../core/trip-fixtures';
import type { Trip } from '../core/models';
import { uniqueKm } from './coverage';

/** A straight east-west journey of `km` kilometres around latitude 48, starting at `startLon`. */
function journeyOf(km: number, startLon = 2.0, overrides: Partial<Trip> = {}): Trip {
  const metersPerDegree = 111320 * Math.cos((48 * Math.PI) / 180);
  return tripFixture({
    path: [
      [startLon, 48.0],
      [startLon + (km * 1000) / metersPerDegree, 48.0],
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
    const a = journeyOf(10, 2.0, { id: 'a' });
    const b = journeyOf(5, 3.0, { id: 'b' });
    expect(uniqueKm([a, b], 'NATIONAL')).toBeCloseTo(15, 1);
  });

  it('ignores journeys without a path of two points', () => {
    expect(
      uniqueKm([tripFixture({ path: [] }), tripFixture({ path: [[2, 48]] })], 'NATIONAL'),
    ).toBe(0);
  });

  it('uses a finer grid on the Ile-de-France network', () => {
    // Two parallel 1 km journeys 150 m apart: the midpoints sit well inside distinct cells of
    // the 0.001 Ile-de-France grid (about 110 m in latitude) but fold into the same cell of
    // the 0.003 national grid (about 330 m).
    const metersPerDegreeLon = 111320 * Math.cos((48 * Math.PI) / 180);
    const metersPerDegreeLat = 110540;
    const oneKm = 1000 / metersPerDegreeLon;
    const offset = 150 / metersPerDegreeLat;
    const a = tripFixture({
      path: [
        [2.0, 48.0],
        [2.0 + oneKm, 48.0],
      ],
    });
    const b = tripFixture({
      id: 'b',
      path: [
        [2.0, 48.0 + offset],
        [2.0 + oneKm, 48.0 + offset],
      ],
    });

    expect(uniqueKm([a, b], 'NATIONAL')).toBeCloseTo(1, 1);
    expect(uniqueKm([a, b], 'IDF')).toBeCloseTo(2, 1);
  });
});
