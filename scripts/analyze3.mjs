import { readFile } from 'node:fs/promises';

const lines = JSON.parse(await readFile('data/raw/lignes-rfn.geojson', 'utf8'));
const stations = JSON.parse(await readFile('data/raw/gares.geojson', 'utf8'));

function dist(a, b) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
function lineLen(coords) {
  let l = 0;
  for (let i = 1; i < coords.length; i++) l += dist(coords[i - 1], coords[i]);
  return l;
}

const groups = new Map();
for (const f of lines.features) {
  const k = f.properties.code_ligne + '-' + f.properties.rg_troncon;
  if (!groups.has(k)) groups.set(k, []);
  groups.get(k).push(f);
}

console.log('groups:', groups.size);
const multi = [...groups.entries()].filter(([, g]) => g.length > 1);
console.log('groups with multiple features:', multi.length);
console.log('max features in a group:', Math.max(...[...groups.values()].map((g) => g.length)));

console.log('\n--- 590000-2 ---');
for (const f of groups.get('590000-2')) {
  const c = f.geometry.coordinates;
  console.log('pts', c.length, 'len', (lineLen(c) / 1000).toFixed(1), 'km', 'start', c[0].map((x) => x.toFixed(3)).join(','), 'end', c.at(-1).map((x) => x.toFixed(3)).join(','));
}

console.log('\n--- 830000-1 station distances to its geometry ---');
const g = groups.get('830000-1')[0].geometry.coordinates;
const st830 = stations.features.filter((f) => f.properties.code_ligne === '830000' && f.properties.voyageurs === 'O');
let maxd = 0;
for (const s of st830) {
  const p = [s.properties.x_wgs84, s.properties.y_wgs84];
  let best = Infinity;
  for (const q of g) best = Math.min(best, dist(p, q));
  if (best > maxd) maxd = best;
}
console.log('max station-to-vertex distance (m):', maxd.toFixed(1), 'stations:', st830.length);

// global quality per station using its line group
let over100 = 0, over500 = 0, over2000 = 0, total = 0;
const bad = [];
for (const s of stations.features.filter((f) => f.properties.voyageurs === 'O')) {
  const p = [s.properties.x_wgs84, s.properties.y_wgs84];
  const key = s.properties.code_ligne + '-' + s.properties.rg_troncon;
  const grp = groups.get(key) || groups.get(s.properties.code_ligne + '-1');
  if (!grp) continue;
  let best = Infinity;
  for (const f of grp) for (const q of f.geometry.coordinates) best = Math.min(best, dist(p, q));
  total++;
  if (best > 100) over100++;
  if (best > 500) over500++;
  if (best > 2000) { over2000++; if (bad.length < 15) bad.push([s.properties.libelle, s.properties.code_ligne, Math.round(best)]); }
}
console.log('\nstation-to-line vertex distance: total', total, '>100m', over100, '>500m', over500, '>2km', over2000);
console.log('worst:', bad);
