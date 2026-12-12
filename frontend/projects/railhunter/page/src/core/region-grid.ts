import type { RegionCode, RegionEntry, RegionGridData } from './models';

/**
 * The regions of metropolitan France as a grid of cells, built once from the data served by
 * `GET /network/regions`; immutable at runtime.
 */
export class RegionGrid {
  constructor(private readonly data: RegionGridData) {}

  /** The regions of the grid with the length of their network. */
  get regions(): readonly RegionEntry[] {
    return this.data.regions;
  }

  /**
   * The region of a point, or `null` when the point sits outside every region.
   *
   * @remarks The runs of the row are searched by binary search for the last one starting at or
   * before the column of the point.
   */
  at(lon: number, lat: number): RegionCode | null {
    const { west, south, cellsPerDegree, columns, regions, rows } = this.data;
    const column = Math.floor((lon - west) * cellsPerDegree);
    const row = Math.floor((lat - south) * cellsPerDegree);
    if (column < 0 || column >= columns || row < 0 || row >= rows.length) return null;

    const runs = rows[row];
    let low = 0;
    let high = runs.length / 2 - 1;
    let found = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (runs[2 * mid] <= column) {
        found = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    if (found === -1) return null;

    const index = runs[2 * found + 1];
    return index === -1 ? null : regions[index].code;
  }
}
