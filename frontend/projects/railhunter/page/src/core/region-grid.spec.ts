import { describe, expect, it } from 'vitest';

import shipped from '../../../../../../backend/src/main/resources/railhunter/data/regions.json';
import type { RegionGridData } from './models';
import { RegionGrid } from './region-grid';
import { regionGridFixture } from './trip-fixtures';

describe('RegionGrid', () => {
  const grid = new RegionGrid(regionGridFixture());

  it('exposes the regions of the data', () => {
    expect(grid.regions.map((region) => region.code)).toEqual(['IDF', 'ARA']);
    expect(grid.regions[0].networkKm).toBe(2087);
  });

  it('finds the region of a point inside a run', () => {
    expect(grid.at(2.5, 40.5)).toBe('IDF'); // column 2, row 0
    expect(grid.at(0.5, 41.5)).toBe('ARA'); // column 0, row 1
  });

  it('returns null outside the grid', () => {
    expect(grid.at(-0.5, 40.5)).toBeNull(); // column -1
    expect(grid.at(4, 40.5)).toBeNull(); // column 4, past the last column
    expect(grid.at(2.5, 39.9)).toBeNull(); // row -1
    expect(grid.at(2.5, 43.5)).toBeNull(); // row 3, past the last row
  });

  it('returns null for a -1 run and before the first run of a row', () => {
    expect(grid.at(0.5, 40.5)).toBeNull(); // the run [0, -1] of row 0
    expect(grid.at(1.5, 42.5)).toBeNull(); // the run [1, -1] of row 2
    expect(grid.at(0.5, 42.5)).toBeNull(); // column 0 of row 2, before its first run
  });

  it('applies a run from its exact boundary column on', () => {
    expect(grid.at(3, 41.5)).toBe('IDF'); // the run [3, 0] starts at column 3
    expect(grid.at(2.999, 41.5)).toBe('ARA'); // column 2 is still in the previous run
  });

  it('reads the data the backend really ships', () => {
    const france = new RegionGrid(shipped as RegionGridData);

    expect(france.at(2.3734, 48.8443)).toBe('IDF'); // Paris Gare de Lyon
    expect(france.at(4.8594, 45.7605)).toBe('ARA'); // Lyon Part-Dieu
    expect(france.at(-1.6727, 48.1035)).toBe('BRE'); // Rennes
    expect(france.at(7.5897, 46.9)).toBeNull(); // Switzerland
    expect(france.at(-4, 46)).toBeNull(); // Atlantic
  });
});
