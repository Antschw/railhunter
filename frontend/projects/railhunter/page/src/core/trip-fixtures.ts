import type { Trip } from './models';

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
