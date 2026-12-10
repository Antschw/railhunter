import { readFile } from 'node:fs/promises';

const stations = JSON.parse(await readFile('data/raw/gares.geojson', 'utf8'));
const pax = stations.features.filter((f) => f.properties.voyageurs === 'O');

const byId = new Map();
for (const f of pax) {
  const id = f.properties.idgaia;
  if (!byId.has(id)) byId.set(id, []);
  byId.get(id).push(f);
}
const multi = [...byId.values()].filter((g) => g.length > 1);
console.log('pax rows:', pax.length, 'unique idgaia:', byId.size, 'ids with multiple rows:', multi.length);
for (const g of multi.slice(0, 10)) {
  console.log(' ', g[0].properties.libelle, '|', g.map((f) => f.properties.code_ligne + '-' + f.properties.rg_troncon).join(', '));
}

const byName = new Map();
for (const f of pax) {
  const k = f.properties.libelle + '|' + f.properties.departemen;
  if (!byName.has(k)) byName.set(k, []);
  byName.get(k).push(f);
}
const dupNames = [...byName.values()].filter((g) => g.length > 1);
console.log('\nduplicate name+dept groups:', dupNames.length);
for (const g of dupNames.slice(0, 15)) {
  console.log(' ', g[0].properties.libelle, '|', g.map((f) => `${f.properties.code_ligne}-${f.properties.rg_troncon} @${f.properties.x_wgs84.toFixed(3)},${f.properties.y_wgs84.toFixed(3)}`).join(' ; '));
}
