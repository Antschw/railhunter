import { readFile } from 'node:fs/promises';
const stations = JSON.parse(await readFile('data/raw/gares.geojson', 'utf8'));
const lines = JSON.parse(await readFile('data/raw/lignes-rfn.geojson', 'utf8'));

const names = process.argv.slice(2);
for (const n of names) {
  console.log('\n###', n);
  for (const f of stations.features.filter((x) => x.properties.libelle.toLowerCase().includes(n.toLowerCase()) && x.properties.voyageurs === 'O')) {
    const p = f.properties;
    console.log(` ${p.libelle} | idgaia ${p.idgaia} | line ${p.code_ligne}-${p.rg_troncon} | pk ${p.pk} | ${p.x_wgs84.toFixed(4)},${p.y_wgs84.toFixed(4)} | ${p.commune}`);
  }
}

// lines present in the data for a code
for (const code of ['466000', '515000', '470000', '640000', '420000', '519000']) {
  const fs = lines.features.filter((f) => f.properties.code_ligne === code);
  console.log('\nLINE', code, fs.map((f) => `${f.properties.rg_troncon}:${f.properties.pk_debut_r}->${f.properties.pk_fin_r} (${f.geometry.coordinates.length}pts)`).join(' | '));
  const st = stations.features.filter((f) => f.properties.code_ligne === code && f.properties.voyageurs === 'O');
  console.log(' stations:', st.length, st.map((f) => `${f.properties.libelle}@${f.properties.pk}`).join(', '));
}
