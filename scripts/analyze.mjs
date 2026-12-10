import { readFile } from 'node:fs/promises';

const lines = JSON.parse(await readFile('data/raw/lignes-rfn.geojson', 'utf8'));
const stations = JSON.parse(await readFile('data/raw/gares.geojson', 'utf8'));

console.log('lines features:', lines.features.length);
console.log('stations features:', stations.features.length);

const types = {};
let vertices = 0;
for (const f of lines.features) {
  const t = f.geometry?.type;
  types[t] = (types[t] || 0) + 1;
  if (t === 'LineString') vertices += f.geometry.coordinates.length;
  else if (t === 'MultiLineString') for (const l of f.geometry.coordinates) vertices += l.length;
}
console.log('line geometry types:', types, 'vertices:', vertices);

const byType = {};
for (const f of lines.features) byType[f.properties.mnemo_type] = (byType[f.properties.mnemo_type] || 0) + 1;
console.log('mnemo_type:', byType);

const pax = stations.features.filter((f) => f.properties.voyageurs === 'O');
console.log('passenger stations:', pax.length);
console.log('freight only:', stations.features.filter((f) => f.properties.voyageurs !== 'O').length);

const lineCodes = new Set(lines.features.map((f) => f.properties.code_ligne));
console.log('unique line codes:', lineCodes.size);

let missingLine = 0;
for (const f of pax) if (!lineCodes.has(f.properties.code_ligne)) missingLine++;
console.log('pax stations whose code_ligne missing from line shapes:', missingLine);

const groups = new Map();
for (const f of pax) {
  const c = f.properties.code_ligne;
  if (!groups.has(c)) groups.set(c, []);
  groups.get(c).push(f);
}
const counts = [...groups.values()].map((g) => g.length).sort((a, b) => b - a);
console.log('lines with pax stations:', groups.size);
console.log('top 10 station counts per line:', counts.slice(0, 10));
console.log('lines with >=2 pax stations:', counts.filter((c) => c >= 2).length);
console.log('lines with 1 pax station:', counts.filter((c) => c === 1).length);

// sample libelles
console.log('\nSample lines:');
for (const f of lines.features.slice(0, 8)) console.log(f.properties.code_ligne, '|', f.properties.libelle, '|', f.properties.mnemo, '|', f.geometry.type, f.geometry.coordinates.length);
