// Regions of metropolitan France, as a grid both the backend and the frontend read the same way.

/** INSEE code to the code used by the application. */
const REGION_CODES = {
  11: 'IDF',
  24: 'CVL',
  27: 'BFC',
  28: 'NOR',
  32: 'HDF',
  44: 'GES',
  52: 'PDL',
  53: 'BRE',
  75: 'NAQ',
  76: 'OCC',
  84: 'ARA',
  93: 'PAC',
  94: 'COR',
};
const CODES = Object.values(REGION_CODES).sort();

/** A cell is about 1.1 km high and 0.8 km wide. */
const CELLS_PER_DEGREE = 100;
const WEST = -5.3;
const SOUTH = 41.2;
const COLUMNS = 1500;
const ROWS = 1000;

const EARTH_RADIUS = 6371000;

function distance([lonA, latA], [lonB, latB]) {
  const rad = (degrees) => (degrees * Math.PI) / 180;
  const s =
    Math.sin(rad(latB - latA) / 2) ** 2 +
    Math.cos(rad(latA)) * Math.cos(rad(latB)) * Math.sin(rad(lonB - lonA) / 2) ** 2;
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(s));
}

/** Longitudes at which a horizontal line crosses the outline of a region, sorted. */
function crossings(rings, lat) {
  const found = [];
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [x1, y1] = ring[i - 1];
      const [x2, y2] = ring[i];
      if (y1 > lat !== y2 > lat) found.push(x1 + ((lat - y1) / (y2 - y1)) * (x2 - x1));
    }
  }
  return found.sort((a, b) => a - b);
}

/**
 * Builds the region of every cell, from the outlines.
 *
 * A cell whose centre is just outside France takes the region of its neighbour: tracks along the sea or the
 * border would otherwise leave the country for a few hundred metres.
 */
function buildCells(outlines) {
  const regions = outlines.features
    .filter((feature) => REGION_CODES[feature.properties.code])
    .map((feature) => ({
      index: CODES.indexOf(REGION_CODES[feature.properties.code]),
      rings:
        feature.geometry.type === 'Polygon'
          ? feature.geometry.coordinates
          : feature.geometry.coordinates.flat(),
    }));
  const cells = new Int8Array(COLUMNS * ROWS).fill(-1);
  for (let row = 0; row < ROWS; row++) {
    const lat = SOUTH + (row + 0.5) / CELLS_PER_DEGREE;
    for (const { index, rings } of regions) {
      const xs = crossings(rings, lat);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const from = Math.max(0, Math.ceil((xs[i] - WEST) * CELLS_PER_DEGREE - 0.5));
        const to = Math.min(COLUMNS - 1, Math.floor((xs[i + 1] - WEST) * CELLS_PER_DEGREE - 0.5));
        for (let column = from; column <= to; column++) cells[row * COLUMNS + column] = index;
      }
    }
  }
  const widened = cells.slice();
  for (let row = 1; row < ROWS - 1; row++) {
    for (let column = 1; column < COLUMNS - 1; column++) {
      const cell = row * COLUMNS + column;
      if (cells[cell] !== -1) continue;
      for (const neighbour of [cell - 1, cell + 1, cell - COLUMNS, cell + COLUMNS]) {
        if (cells[neighbour] !== -1) widened[cell] = cells[neighbour];
      }
    }
  }
  return widened;
}

/** Departments, as the SNCF writes them, to their region: learnt from the stations, then checked. */
function departmentRegions(sncfStations, regionAt) {
  const votes = new Map();
  for (const { properties } of sncfStations.features) {
    const region = regionAt(properties.x_wgs84, properties.y_wgs84);
    if (!properties.departemen || region === null) continue;
    const counts = votes.get(properties.departemen) ?? new Map();
    counts.set(region, (counts.get(region) ?? 0) + 1);
    votes.set(properties.departemen, counts);
  }
  return new Map(
    [...votes].map(([department, counts]) => [
      department,
      [...counts].sort((a, b) => b[1] - a[1])[0][0],
    ]),
  );
}

export function buildRegions({ outlines, sncfStations, tracks }) {
  const cells = buildCells(outlines);
  const regionAt = (lon, lat) => {
    const column = Math.floor((lon - WEST) * CELLS_PER_DEGREE);
    const row = Math.floor((lat - SOUTH) * CELLS_PER_DEGREE);
    if (column < 0 || column >= COLUMNS || row < 0 || row >= ROWS) return null;
    const index = cells[row * COLUMNS + column];
    return index === -1 ? null : CODES[index];
  };

  const byDepartment = departmentRegions(sncfStations, regionAt);
  const departmentOf = new Map(
    sncfStations.features.map(({ properties }) => [properties.idgaia, properties.departemen]),
  );

  // Length of the network in each region, the reference of its coverage percentage.
  const metres = new Map(CODES.map((code) => [code, 0]));
  for (const { geometry } of tracks.features) {
    for (let i = 1; i < geometry.coordinates.length; i++) {
      const [a, b] = [geometry.coordinates[i - 1], geometry.coordinates[i]];
      const length = distance(a, b);
      const steps = Math.max(1, Math.ceil(length / 300));
      for (let step = 0; step < steps; step++) {
        const t = (step + 0.5) / steps;
        const region = regionAt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t);
        if (region) metres.set(region, metres.get(region) + length / steps);
      }
    }
  }

  // Each row, from south to north: [first column, region index, first column, region index...], -1 for none.
  const rows = [];
  for (let row = 0; row < ROWS; row++) {
    const runs = [];
    let previous = -1;
    for (let column = 0; column < COLUMNS; column++) {
      const index = cells[row * COLUMNS + column];
      if (index !== previous) runs.push(column, index);
      previous = index;
    }
    rows.push(runs);
  }

  return {
    grid: {
      west: WEST,
      south: SOUTH,
      cellsPerDegree: CELLS_PER_DEGREE,
      columns: COLUMNS,
      regions: CODES.map((code) => ({ code, networkKm: Math.round(metres.get(code) / 1000) })),
      rows,
    },
    regionAt,
    /** The department given by the SNCF wins; stations it does not list are located; `null` is abroad. */
    ofStation: ({ id, lon, lat }) =>
      byDepartment.get(departmentOf.get(id) ?? '') ?? regionAt(lon, lat),
  };
}
