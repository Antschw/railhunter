import { readFile } from 'node:fs/promises';
const gares = JSON.parse(await readFile('data/raw/gares.geojson', 'utf8')).features;
const freq = JSON.parse(await readFile('data/raw/frequentation.json', 'utf8'));

const paxNames = new Set(gares.filter((f) => f.properties.voyageurs === 'O').map((f) => f.properties.libelle.toLowerCase()));
const allByName = new Map();
for (const f of gares) {
  const k = f.properties.libelle.toLowerCase();
  if (!allByName.has(k)) allByName.set(k, []);
  allByName.get(k).push(f);
}

const rows = freq.filter((r) => r.total_voyageurs_2024 > 1_000_000).sort((a, b) => b.total_voyageurs_2024 - a.total_voyageurs_2024);
console.log('stations >1M pax:', rows.length);
let missing = 0;
for (const r of rows) {
  const n = r.nom_gare.toLowerCase();
  if (!paxNames.has(n)) {
    missing++;
    const matches = allByName.get(n) || [];
    console.log('MISSING:', r.nom_gare, r.total_voyageurs_2024, '| rows:', matches.map((f) => `${f.properties.voyageurs}/${f.properties.code_ligne}@${f.properties.x_wgs84.toFixed(3)},${f.properties.y_wgs84.toFixed(3)}`).join(' ; ') || 'none');
  }
}
console.log('missing:', missing);
