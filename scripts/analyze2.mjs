import { readFile } from 'node:fs/promises';

const lines = JSON.parse(await readFile('data/raw/lignes-rfn.geojson', 'utf8'));
const stations = JSON.parse(await readFile('data/raw/gares.geojson', 'utf8'));

const codes = ['830000', '750000', '590000', '940000', '366000', '930000'];
for (const code of codes) {
  console.log('\n########', code);
  for (const f of lines.features.filter((x) => x.properties.code_ligne === code)) {
    console.log('  TRONCON', f.properties.rg_troncon, '|', f.properties.libelle, '|', f.properties.mnemo, '| pk', f.properties.pk_debut_r, '->', f.properties.pk_fin_r, '|', f.geometry.coordinates.length, 'pts');
  }
  const st = stations.features.filter((x) => x.properties.code_ligne === code && x.properties.voyageurs === 'O');
  console.log('  stations:', st.length);
  for (const f of st.slice(0, 25)) console.log('   ', f.properties.libelle, '| pk', f.properties.pk, '| troncon', f.properties.rg_troncon, '|', f.properties.commune);
}

// uniqueness check
const keys = new Set();
let dup = 0;
for (const f of lines.features) {
  const k = f.properties.code_ligne + '-' + f.properties.rg_troncon;
  if (keys.has(k)) dup++;
  keys.add(k);
}
console.log('\nunique code_ligne+rg_troncon:', keys.size, 'duplicates:', dup);
