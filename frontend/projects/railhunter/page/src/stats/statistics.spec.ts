import { describe, expect, it } from 'vitest';

import { tripFixture } from '../core/trip-fixtures';
import type { NationalStation, Trip } from '../core/models';
import { RegionGrid } from '../core/region-grid';
import { computePassedStations, computeStatistics } from './statistics';

const LILLE: NationalStation = {
  id: 'station-a',
  name: 'Lille Flandres',
  lon: 3.07,
  lat: 50.63,
  aliases: [],
  commune: 'Lille',
  ridership: 100000,
  region: 'HDF',
  services: ['TER:L200'],
};
const AMIENS: NationalStation = {
  id: 'station-b',
  name: 'Amiens',
  lon: 2.3,
  lat: 49.89,
  aliases: [],
  commune: 'Amiens',
  ridership: 50000,
  region: 'HDF',
  services: ['TER:L200'],
};
const ARRAS: NationalStation = {
  id: 'station-c',
  name: 'Arras',
  lon: 2.78,
  lat: 50.29,
  aliases: [],
  commune: 'Arras',
  ridership: 20000,
  region: 'HDF',
  services: ['TER:L200'],
};

const NO_REGION: readonly number[] = [0, -1];

/**
 * A fictional grid for the specs: cells of one degree from (-5, 41). Row 7 (lat 48-49): IDF in
 * columns 7-8, ARA from column 9. Rows 8-9 (lat 49-51): HDF in columns 6-8. Row 0: IDF only in
 * columns 7-8. COR is listed with an empty network.
 */
function testGrid(): RegionGrid {
  return new RegionGrid({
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
      [0, -1, 6, 2, 9, -1],
      NO_REGION,
      NO_REGION,
      NO_REGION,
      NO_REGION,
      NO_REGION,
    ],
  });
}

function trip(overrides: Partial<Trip>): Trip {
  return tripFixture(overrides);
}

describe('computeStatistics', () => {
  const trips: Trip[] = [
    trip({
      id: '1',
      fromId: 'station-a',
      fromName: 'Lille Flandres',
      toId: 'station-b',
      toName: 'Amiens',
      date: '2026-01-10',
      trainType: 'TER',
      distanceKm: 130.4,
      path: [
        [3.07, 50.63],
        [2.78, 50.29],
        [2.3, 49.89],
      ],
    }),
    trip({
      id: '2',
      fromId: 'station-b',
      fromName: 'Amiens',
      toId: 'station-a',
      toName: 'Lille Flandres',
      date: '2026-01-20',
      trainType: 'TGV',
      distanceKm: 130.4,
      path: [
        [2.3, 49.89],
        [2.78, 50.29],
        [3.07, 50.63],
      ],
    }),
    trip({
      id: '3',
      fromId: 'station-a',
      fromName: 'Lille Flandres',
      toId: 'station-c',
      toName: 'Arras',
      date: '2025-12-05',
      trainType: 'TER',
      distanceKm: 45.2,
      path: [
        [3.07, 50.63],
        [2.78, 50.29],
      ],
    }),
    trip({ id: '4', date: null, trainType: 'NIGHT_TRAIN', distanceKm: 900, path: [] }),
  ];

  const stats = computeStatistics(trips, [LILLE, AMIENS, ARRAS], 'NATIONAL', testGrid());

  it('computes the totals, the unique kilometres and the share of the network', () => {
    expect(stats.totalTrips).toBe(4);
    expect(stats.cumulativeKm).toBe(1206);
    // The two Lille - Amiens journeys share the same cells, Lille - Arras partly too.
    expect(stats.uniqueKm).toBeGreaterThan(0);
    expect(stats.uniqueKm).toBeLessThan(stats.cumulativeKm);
    expect(stats.networkPct).toBe(Math.min(100, Math.round((stats.uniqueKm / 27080) * 1000) / 10));
    expect(stats.visitedStations).toBe(3);
  });

  it('finds the longest and the shortest journey', () => {
    expect(stats.longest).toEqual({
      fromName: 'Lille Flandres',
      toName: 'Amiens',
      distanceKm: 900,
    });
    expect(stats.shortest).toEqual({
      fromName: 'Lille Flandres',
      toName: 'Arras',
      distanceKm: 45.2,
    });
  });

  it('splits by train type with the unique kilometres of each', () => {
    expect(stats.byType.map((entry) => [entry.type, entry.trips])).toEqual([
      ['TER', 2],
      ['TGV', 1],
      ['NIGHT_TRAIN', 1],
    ]);
    expect(stats.byType.find((entry) => entry.type === 'TER')?.km).toBeGreaterThan(0);
    expect(stats.byType.find((entry) => entry.type === 'NIGHT_TRAIN')?.km).toBe(0); // no path
  });

  it('splits the national network by region, Hauts-de-France for these journeys', () => {
    const hdf = stats.byRegion.find((entry) => entry.code === 'HDF');
    expect(hdf?.km).toBeGreaterThan(0);
    expect(hdf?.trips).toBe(3);
    expect(hdf?.pctNetwork).toBe(Math.min(100, Math.round(((hdf?.km ?? 0) / 2700) * 1000) / 10));
    // BRE is not in the grid at all, COR has an empty network: both are left out.
    expect(stats.byRegion.find((entry) => entry.code === 'BRE')).toBeUndefined();
    expect(stats.byRegion.find((entry) => entry.code === 'COR')).toBeUndefined();
  });

  it('counts a journey from Paris Gare de Lyon for IDF and not ARA', () => {
    const paris = computeStatistics(
      [
        trip({
          id: 'p',
          fromId: 'paris-lyon',
          fromName: 'Paris Gare de Lyon',
          toId: 'station-b',
          toName: 'Amiens',
          path: [
            [2.37, 48.85],
            [2.4, 48.84],
          ],
        }),
      ],
      [LILLE, AMIENS, ARRAS],
      'NATIONAL',
      testGrid(),
    );
    const idf = paris.byRegion.find((entry) => entry.code === 'IDF');
    expect(idf?.km).toBeGreaterThan(0);
    expect(idf?.trips).toBe(1);
    expect(paris.byRegion.find((entry) => entry.code === 'ARA')?.km).toBe(0);
  });

  it('leaves the points without a region out of every region', () => {
    const outside = computeStatistics(
      [
        trip({
          id: 'x',
          path: [
            [-1, 45.5],
            [-0.5, 45.7],
          ],
        }),
      ],
      [],
      'NATIONAL',
      testGrid(),
    );
    expect(outside.byRegion.every((entry) => entry.km === 0)).toBe(true);
    expect(outside.byRegion.find((entry) => entry.code === 'IDF')?.trips).toBe(0);
  });

  it('counts the journeys per month and per year, undated excluded', () => {
    expect(stats.perMonth).toEqual([
      { key: '2025-12', count: 1 },
      { key: '2026-01', count: 2 },
    ]);
    expect(stats.perYear).toEqual([
      { key: '2025', count: 1 },
      { key: '2026', count: 2 },
    ]);
  });

  it('splits the Ile-de-France network by line', () => {
    const idf = computeStatistics(
      [
        trip({
          id: 'a',
          network: 'IDF',
          trainType: 'RER',
          lineCode: 'RER A',
          distanceKm: 40,
          path: [],
        }),
        trip({
          id: 'b',
          network: 'IDF',
          trainType: 'METRO',
          lineCode: 'M1',
          distanceKm: 10,
          path: [],
        }),
        trip({
          id: 'c',
          network: 'IDF',
          trainType: 'METRO',
          lineCode: 'M1',
          distanceKm: 10,
          path: [],
        }),
      ],
      [],
      'IDF',
      testGrid(),
    );
    expect(idf.byLine).toEqual([
      { lineCode: 'RER A', trips: 1, km: 40, share: 66.7 },
      { lineCode: 'M1', trips: 2, km: 20, share: 33.3 },
    ]);
    expect(idf.networkPct).toBe(0); // no path, nothing covered
  });

  it('returns zeroed statistics for no journey and no grid', () => {
    const empty = computeStatistics([], [LILLE], 'NATIONAL', null);
    expect(empty.totalTrips).toBe(0);
    expect(empty.uniqueKm).toBe(0);
    expect(empty.longest).toBeNull();
    expect(empty.shortest).toBeNull();
    expect(empty.byType).toEqual([]);
    expect(empty.byRegion).toEqual([]);
    expect(empty.perMonth).toEqual([]);
  });
});

describe('computePassedStations', () => {
  it('counts the endpoints and the stations along the path within 350 m', () => {
    const trips = [
      trip({
        fromId: 'station-a',
        toId: 'station-b',
        path: [
          [3.07, 50.63],
          [2.78, 50.29],
          [2.3, 49.89],
        ],
      }),
    ];
    const passed = computePassedStations(trips, [LILLE, AMIENS, ARRAS]);
    expect(passed.totalStations).toBe(3);
    expect(passed.endpointCount).toBe(2); // Lille Flandres and Amiens
    expect(passed.passedCount).toBe(3); // Arras lies on the Lille - Amiens path
    expect(passed.intermediateCount).toBe(1);
    expect(passed.pctPassed).toBe(100);
  });

  it('ignores a station farther than 350 m from every segment', () => {
    const far: NationalStation = { ...ARRAS, id: 'station-far', lon: 2.78, lat: 50.6 };
    const passed = computePassedStations(
      [
        trip({
          fromId: 'station-a',
          toId: 'station-b',
          path: [
            [3.07, 50.63],
            [2.3, 49.89],
          ],
        }),
      ],
      [LILLE, AMIENS, far],
    );
    expect(passed.passedCount).toBe(2);
  });
});
