import { describe, expect, it } from 'vitest';

import type { IdfLine, IdfStation, NationalStation } from '../core/models';
import { tripFixture } from '../core/trip-fixtures';
import {
  filterTrips,
  isOnLine,
  linesOfMode,
  reachableFrom,
  refusalKey,
  sharesServiceOfType,
  sortTrips,
  stationsOfLine,
  stationsWithService,
} from './trip-rules';

function national(overrides: Partial<NationalStation> = {}): NationalStation {
  return {
    id: 'a',
    name: 'Gare A',
    lon: 2.3,
    lat: 48.8,
    aliases: [],
    commune: 'A',
    ridership: 1000,
    region: 'IDF',
    services: [],
    ...overrides,
  };
}

function idf(overrides: Partial<IdfStation> = {}): IdfStation {
  return {
    id: 's1',
    name: 'Station 1',
    lon: 2.3,
    lat: 48.8,
    commune: 'Paris',
    lines: [],
    modes: [],
    ...overrides,
  };
}

describe('trip-rules', () => {
  describe('stationsWithService / reachableFrom', () => {
    const stations = [
      national({ id: 'paris', name: 'Paris', services: ['TGV:SE-MED', 'TER:RFN-1'] }),
      national({ id: 'lyon', name: 'Lyon', services: ['TGV:SE-MED', 'TER:RFN-2'] }),
      national({ id: 'valence', name: 'Valence', services: ['TER:RFN-2'] }),
    ];

    it('keeps only the stations having a service of the type', () => {
      expect(stationsWithService(stations, 'TGV').map((s) => s.id)).toEqual(['paris', 'lyon']);
      expect(stationsWithService(stations, 'NIGHT_TRAIN')).toEqual([]);
    });

    it('finds the arrivals sharing a direct service of the type with the departure', () => {
      const paris = stations[0];
      expect(reachableFrom(stations, paris, 'TGV').map((s) => s.id)).toEqual(['lyon']);
      expect(reachableFrom(stations, stations[1], 'TER').map((s) => s.id)).toEqual(['valence']);
      expect(sharesServiceOfType(paris, stations[2], 'TER')).toBe(false);
    });
  });

  describe('idf lines and stations', () => {
    const lines: IdfLine[] = [
      {
        code: 'RER A',
        name: 'RER A',
        shortName: 'A',
        mode: 'RER',
        color: '#E11D48',
        textColor: '#fff',
      },
      {
        code: 'M1',
        name: 'Métro 1',
        shortName: '1',
        mode: 'METRO',
        color: '#EAB308',
        textColor: '#000',
      },
    ];
    const stations = [
      idf({ id: 'chd', name: 'Châtelet', lines: ['RER A', 'M1'] }),
      idf({ id: 'nation', name: 'Nation', lines: ['RER A'] }),
    ];

    it('lists the lines of a mode and the stations of a line', () => {
      expect(linesOfMode(lines, 'RER').map((l) => l.code)).toEqual(['RER A']);
      expect(stationsOfLine(stations, 'RER A').map((s) => s.id)).toEqual(['chd', 'nation']);
      expect(isOnLine(stations[0], 'M1')).toBe(true);
      expect(isOnLine(stations[1], 'M1')).toBe(false);
    });
  });

  describe('filterTrips', () => {
    const trips = [
      tripFixture({ id: '1', fromName: 'Lille Flandres', toName: 'Amiens', trainType: 'TER' }),
      tripFixture({
        id: '2',
        fromName: 'Paris Gare de Lyon',
        toName: 'Lyon Part Dieu',
        trainType: 'TGV',
      }),
    ];

    it('filters by station name, case and surrounding spaces insensitive', () => {
      expect(filterTrips(trips, '  amiens ', null).map((t) => t.id)).toEqual(['1']);
      expect(filterTrips(trips, 'LYON', null).map((t) => t.id)).toEqual(['2']);
      expect(filterTrips(trips, '', null)).toHaveLength(2);
    });

    it('filters by train type', () => {
      expect(filterTrips(trips, '', 'TGV').map((t) => t.id)).toEqual(['2']);
      expect(filterTrips(trips, 'l', 'TER').map((t) => t.id)).toEqual(['1']);
    });

    it('ignores accents when matching station names', () => {
      const accented = [
        tripFixture({ id: 'accent', fromName: 'Créteil-Pompadour', toName: 'Étampes' }),
      ];
      expect(filterTrips(accented, 'creteil', null).map((t) => t.id)).toEqual(['accent']);
      expect(filterTrips(accented, 'etampes', null).map((t) => t.id)).toEqual(['accent']);
    });
  });

  describe('sortTrips', () => {
    const trips = [
      tripFixture({
        id: 'undated',
        date: null,
        createdAt: '2026-01-01T10:00:00Z',
        distanceKm: 50,
        fromName: 'B',
      }),
      tripFixture({
        id: 'old',
        date: '2025-01-01',
        createdAt: '2026-01-02T10:00:00Z',
        distanceKm: 300,
        fromName: 'C',
      }),
      tripFixture({
        id: 'recent',
        date: '2026-03-14',
        createdAt: '2026-03-15T10:00:00Z',
        distanceKm: 130,
        fromName: 'A',
      }),
    ];

    it('sorts by date, most recent first and undated last', () => {
      expect(sortTrips(trips, 'date', 'en').map((t) => t.id)).toEqual(['recent', 'old', 'undated']);
    });

    it('sorts by distance, longest first', () => {
      expect(sortTrips(trips, 'distance', 'en').map((t) => t.id)).toEqual([
        'old',
        'recent',
        'undated',
      ]);
    });

    it('sorts by station name', () => {
      expect(sortTrips(trips, 'name', 'en').map((t) => t.id)).toEqual(['recent', 'undated', 'old']);
    });
  });

  describe('refusalKey', () => {
    it('maps the reason of the problem details to its translation key', () => {
      expect(refusalKey({ error: { reason: 'NO_DIRECT_SERVICE' } })).toBe(
        'railhunter.errors.NO_DIRECT_SERVICE',
      );
    });

    it('falls back to UNKNOWN for anything else', () => {
      expect(refusalKey({ error: { reason: 'HACKED' } })).toBe('railhunter.errors.UNKNOWN');
      expect(refusalKey({ error: 'not an object' })).toBe('railhunter.errors.UNKNOWN');
      expect(refusalKey(new Error('boom'))).toBe('railhunter.errors.UNKNOWN');
      expect(refusalKey(null)).toBe('railhunter.errors.UNKNOWN');
    });
  });
});
