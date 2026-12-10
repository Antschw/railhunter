import { readFile } from 'node:fs/promises';
const stations = JSON.parse(await readFile('data/raw/gares.geojson', 'utf8'));
const pax = stations.features.filter((f) => f.properties.voyageurs === 'O');
const seen = new Set();
for (const f of pax) {
  const n = f.properties.libelle;
  if (/paris|lyon|marseille|lille|bordeaux|toulouse|nantes|rennes|montpellier|strasbourg|nice/i.test(n) && !seen.has(n + f.properties.code_ligne)) {
    seen.add(n + f.properties.code_ligne);
    console.log(n, '|', f.properties.code_ligne + '-' + f.properties.rg_troncon, '|', f.properties.commune);
  }
}
