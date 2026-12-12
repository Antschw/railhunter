import type { RegionGridData, Trip } from './models';

/**
 * A tiny fictional region grid for the specs: cells of one degree from (0, 40), four columns,
 * three rows. Row 0: no region in columns 0-1, IDF from column 2. Row 1: ARA in columns 0-2,
 * IDF from column 3. Row 2: no region at all.
 */
export function regionGridFixture(overrides: Partial<RegionGridData> = {}): RegionGridData {
  return {
    west: 0,
    south: 40,
    cellsPerDegree: 1,
    columns: 4,
    regions: [
      { code: 'IDF', networkKm: 2087 },
      { code: 'ARA', networkKm: 3300 },
    ],
    rows: [
      [0, -1, 2, 0],
      [0, 1, 3, 0],
      [1, -1],
    ],
    ...overrides,
  };
}

/** A fictional journey for the specs, completed with the fields a case cares about. */
export function tripFixture(overrides: Partial<Trip> = {}): Trip {
  return {
    id: 'trip-1',
    network: 'NATIONAL',
    fromId: 'station-a',
    fromName: 'Lille Flandres',
    toId: 'station-b',
    toName: 'Amiens',
    date: '2026-03-14',
    trainType: 'TER',
    lineCode: null,
    distanceKm: 130.4,
    path: [
      [3.07, 50.63],
      [2.3, 49.89],
    ],
    createdAt: '2026-03-15T10:00:00Z',
    ...overrides,
  };
}
