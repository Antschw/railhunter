import { describe, expect, it } from 'vitest';

import { tripFixture } from '../core/trip-fixtures';
import {
  FRANCE_BOUNDS,
  IDF_BOUNDS,
  basemapPaint,
  journeyCollection,
  legendTypes,
  networkBounds,
  pathBounds,
  stationCollection,
  totalKm,
} from './map-data';

const color = (): string => '#123456';

describe('map data', () => {
  it('looks at France or at Ile-de-France as a whole', () => {
    expect(networkBounds('NATIONAL')).toBe(FRANCE_BOUNDS);
    expect(networkBounds('IDF')).toBe(IDF_BOUNDS);
  });

  describe('pathBounds', () => {
    it('holds every point of the path', () => {
      expect(
        pathBounds([
          [3.07, 50.63],
          [2.3, 49.89],
          [2.9, 50.1],
        ]),
      ).toEqual([
        [2.3, 49.89],
        [3.07, 50.63],
      ]);
    });

    it('is a single point for a path of one point and nothing for an empty path', () => {
      expect(pathBounds([[2, 48]])).toEqual([
        [2, 48],
        [2, 48],
      ]);
      expect(pathBounds([])).toBeNull();
    });
  });

  describe('journeyCollection', () => {
    it('draws one line per journey with its colour and its names', () => {
      const trips = [tripFixture({ id: 'a' }), tripFixture({ id: 'b', trainType: 'TGV' })];

      const colors: Record<string, string> = { a: '#aaaaaa', b: '#bbbbbb' };

      const collection = journeyCollection(trips, (trip) => colors[trip.id]);

      expect(collection.features.map((feature) => feature.properties.id)).toEqual(['a', 'b']);
      expect(collection.features[0].properties).toMatchObject({
        color: '#aaaaaa',
        fromName: 'Lille Flandres',
        toName: 'Amiens',
        trainType: 'TER',
        distanceKm: 130.4,
      });
      expect(collection.features[0].geometry.coordinates).toEqual([
        [3.07, 50.63],
        [2.3, 49.89],
      ]);
    });

    it('leaves out a journey that has no line to draw', () => {
      const collection = journeyCollection([tripFixture({ path: [[3, 50]] })], color);

      expect(collection.features).toEqual([]);
    });
  });

  describe('stationCollection', () => {
    it('places each station once, at its reference position', () => {
      const trips = [
        tripFixture({ id: 'a', fromId: 'lille', toId: 'amiens' }),
        tripFixture({ id: 'b', fromId: 'amiens', toId: 'paris', toName: 'Paris Nord' }),
      ];
      const locations = new Map([['lille', { lon: 3.0707, lat: 50.6366 }]]);

      const collection = stationCollection(trips, locations, color);

      expect(collection.features.map((feature) => feature.properties.id)).toEqual([
        'lille',
        'amiens',
        'paris',
      ]);
      expect(collection.features[0].geometry.coordinates).toEqual([3.0707, 50.6366]);
      expect(collection.features[1].geometry.coordinates).toEqual([2.3, 49.89]);
      expect(collection.features[2].properties.name).toBe('Paris Nord');
    });

    it('skips a station that has neither a reference position nor a path', () => {
      const collection = stationCollection([tripFixture({ path: [] })], new Map(), color);

      expect(collection.features).toEqual([]);
    });
  });

  it('lists the train types present, national ones first', () => {
    const trips = [
      tripFixture({ trainType: 'RER' }),
      tripFixture({ trainType: 'TGV' }),
      tripFixture({ trainType: 'RER' }),
      tripFixture({ trainType: 'TER' }),
    ];

    expect(legendTypes(trips)).toEqual(['TGV', 'TER', 'RER']);
    expect(legendTypes([])).toEqual([]);
  });

  it('adds up the distances', () => {
    const trips = [tripFixture({ distanceKm: 10.5 }), tripFixture({ distanceKm: 20 })];

    expect(totalKm(trips)).toBe(30.5);
  });

  it('dims the base map in the dark theme and lightens it in the light one', () => {
    const light = basemapPaint('light');
    const dark = basemapPaint('dark');

    expect(light['raster-saturation']).toBeLessThan(0);
    expect(dark['raster-saturation']).toBeLessThan(0);
    expect(dark['raster-brightness-max']).toBeLessThan(light['raster-brightness-max']);
    expect(light['raster-brightness-min']).toBeGreaterThan(dark['raster-brightness-min']);
  });
});
