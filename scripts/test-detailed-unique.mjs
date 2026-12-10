import { DatabaseSync } from 'node:sqlite';
import { getRegionFromCoordinates } from '../lib/regions.ts';
import { getIdfLine } from '../lib/idf-catalog.ts';

const db = new DatabaseSync('data/rail.db');
const rows = db.prepare('SELECT * FROM trips').all();

function distMeters(a, b) {
  const R = 6371000;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function computeDetailedUnique(trips, stepMeters = 300) {
  const GRID = 0.003;
  const globalSeen = new Set();
  let globalMeters = 0;

  const regionSeen = new Map();
  const regionMeters = new Map();

  const typeSeen = new Map();
  const typeMeters = new Map();

  for (const t of trips) {
    const pts = typeof t.path === 'string' ? JSON.parse(t.path) : t.path;
    let type = t.train_type || t.trainType || 'Autre';
    const lineName = t.line_name || t.lineName;
    if (lineName) {
      const idf = getIdfLine(lineName);
      if (idf) type = idf.modeLabel;
    }

    if (!typeSeen.has(type)) {
      typeSeen.set(type, new Set());
      typeMeters.set(type, 0);
    }
    const thisTypeSeen = typeSeen.get(type);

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

        // Global unique
        if (!globalSeen.has(key)) {
          globalSeen.add(key);
          globalMeters += stepDist;
        }

        // Region unique
        const region = getRegionFromCoordinates(lonM, latM);
        if (!regionSeen.has(region)) {
          regionSeen.set(region, new Set());
          regionMeters.set(region, 0);
        }
        const thisRegSeen = regionSeen.get(region);
        if (!thisRegSeen.has(key)) {
          thisRegSeen.add(key);
          regionMeters.set(region, regionMeters.get(region) + stepDist);
        }

        // Type unique
        if (!thisTypeSeen.has(key)) {
          thisTypeSeen.add(key);
          typeMeters.set(type, typeMeters.get(type) + stepDist);
        }
      }
    }
  }

  const regionKm = new Map();
  for (const [r, m] of regionMeters.entries()) {
    regionKm.set(r, Math.round(m / 100) / 10);
  }

  const typeKm = new Map();
  for (const [tp, m] of typeMeters.entries()) {
    typeKm.set(tp, Math.round(m / 100) / 10);
  }

  return {
    totalUniqueKm: Math.round(globalMeters / 100) / 10,
    regionKm,
    typeKm,
  };
}

const res = computeDetailedUnique(rows);
console.log('Total unique km:', res.totalUniqueKm);
console.log('Region unique km:');
for (const [r, km] of res.regionKm.entries()) {
  console.log(`  - ${r}: ${km} km`);
}
console.log('Type unique km:');
for (const [tp, km] of res.typeKm.entries()) {
  console.log(`  - ${tp}: ${km} km`);
}
