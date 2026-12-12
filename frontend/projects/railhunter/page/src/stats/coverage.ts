import type { Network, Position, Trip } from '../core/models';

/** Kilometres of a great-circle arc, the reference of every discretised distance. */
export function distMeters(a: Position, b: Position): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/**
 * Unique kilometres of network covered by the journeys, in the grid of the given network.
 *
 * @remarks Each segment is cut into steps of 300 m on the national network (grid 0.003, about
 * 300 m) and 100 m on the Ile-de-France network (grid 0.001, about 100 m); a cell of the grid is
 * counted once, so repeated journeys on the same line add nothing.
 */
export function uniqueKm(trips: readonly Trip[], network: Network): number {
  const stepMeters = network === 'IDF' ? 100 : 300;
  const GRID = network === 'IDF' ? 0.001 : 0.003;

  const seen = new Set<string>();
  let uniqueMeters = 0;

  for (const trip of trips) {
    const pts = trip.path;
    if (!pts || pts.length < 2) continue;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segLen = distMeters(a, b);
      if (segLen <= 0) continue;

      const steps = Math.max(1, Math.ceil(segLen / stepMeters));
      const stepDist = segLen / steps;
      for (let s = 0; s < steps; s++) {
        const tMid = (s + 0.5) / steps;
        const lonM = a[0] + (b[0] - a[0]) * tMid;
        const latM = a[1] + (b[1] - a[1]) * tMid;
        const key = `${Math.round(lonM / GRID)},${Math.round(latM / GRID)}`;
        if (!seen.has(key)) {
          seen.add(key);
          uniqueMeters += stepDist;
        }
      }
    }
  }

  return Math.round(uniqueMeters / 100) / 10;
}
