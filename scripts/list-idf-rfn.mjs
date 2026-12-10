import { readFile } from 'node:fs/promises';

const raw = JSON.parse(await readFile('data/raw/lignes-rfn.geojson', 'utf8'));
const idfLines = new Map();

for (const f of raw.features) {
  if (f.properties.mnemo !== 'EXPLOITE') continue;
  const coords = f.geometry.coordinates;
  // Bounding box strictly around Île-de-France
  const allInIdf = coords.every(([lon, lat]) => lon >= 1.6 && lon <= 3.4 && lat >= 48.2 && lat <= 49.25);
  if (allInIdf) {
    const code = f.properties.code_ligne;
    if (!idfLines.has(code)) {
      idfLines.set(code, {
        code,
        libelle: f.properties.libelle,
        minLon: Math.min(...coords.map(c => c[0])),
        maxLon: Math.max(...coords.map(c => c[0])),
        minLat: Math.min(...coords.map(c => c[1])),
        maxLat: Math.max(...coords.map(c => c[1])),
        count: 0
      });
    }
    idfLines.get(code).count++;
  }
}

console.log(`Found ${idfLines.size} distinct line codes strictly inside IDF:`);
for (const [code, info] of idfLines.entries()) {
  console.log(`- ${code} (segments: ${info.count})`);
}
