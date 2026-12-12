import { describe, expect, it } from 'vitest';

import {
  METROPOLITAN_REGIONS,
  REGIONS,
  isInternationalStation,
  regionOfPoint,
  regionOfStation,
} from './regions';

describe('regions', () => {
  it('lists the thirteen regions with a positive network length each', () => {
    expect(REGIONS.map((region) => region.code)).toEqual([
      'ARA',
      'BFC',
      'BRE',
      'CVL',
      'GES',
      'HDF',
      'IDF',
      'NOR',
      'NAQ',
      'OCC',
      'PDL',
      'PAC',
      'COR',
    ]);
    for (const region of REGIONS) expect(region.networkKm).toBeGreaterThan(0);
    expect(METROPOLITAN_REGIONS).toHaveLength(12);
  });

  it('finds the region of a point from its coordinates', () => {
    expect(regionOfPoint(2.35, 48.85)).toBe('IDF'); // Paris
    expect(regionOfPoint(-4.48, 48.38)).toBe('BRE'); // Brest
    expect(regionOfPoint(7.75, 48.58)).toBe('GES'); // Strasbourg
    expect(regionOfPoint(-0.58, 44.84)).toBe('NAQ'); // Bordeaux
  });

  it('finds the region of a station from its name, then its coordinates', () => {
    expect(regionOfStation('Rennes')).toBe('BRE');
    expect(regionOfStation('Strasbourg-Ville')).toBe('GES');
    expect(regionOfStation('Gare du Nord', 2.37, 48.84)).toBe('IDF'); // no city keyword: coordinates decide
    expect(regionOfStation('Nowhere', 2.35, 48.85)).toBe('IDF'); // coordinate fallback
  });

  it('reports a station outside France as international', () => {
    expect(isInternationalStation('Londres St-Pancras')).toBe(true);
    expect(isInternationalStation('Genève Cornavin')).toBe(true);
    expect(isInternationalStation('Paris Gare du Nord')).toBe(false);
    expect(isInternationalStation('Somewhere', 'INT-42')).toBe(true);
    expect(regionOfStation('Bruxelles-Midi')).toBeNull();
  });
});
