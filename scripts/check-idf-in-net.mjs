import fs from 'node:fs';

const net = JSON.parse(fs.readFileSync('public/data/network.geojson', 'utf8'));
console.log('Total features in network.geojson:', net.features.length);

// Check features in IDF bounding box: [1.65, 48.28] to [3.15, 49.15]
let inIdf = 0;
const sampleCodes = new Set();
for (const f of net.features) {
  const coords = f.geometry.coordinates;
  const inside = coords.some(([lon, lat]) => lon >= 1.65 && lon <= 3.15 && lat >= 48.28 && lat <= 49.15);
  if (inside) {
    inIdf++;
    sampleCodes.add(f.properties.code);
  }
}
console.log('Features touching IDF in network.geojson:', inIdf);
console.log('Sample line codes in IDF:', Array.from(sampleCodes).slice(0, 20));
