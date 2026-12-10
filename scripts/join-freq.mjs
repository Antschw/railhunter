import { readFile } from 'node:fs/promises';
const gares = JSON.parse(await readFile('data/raw/gares.geojson', 'utf8')).features;
const freq = JSON.parse(await readFile('data/raw/frequentation.json', 'utf8'));
const byUic = new Map();
for (const r of freq) {
  if (r.code_uic_complet) byUic.set(String(r.code_uic_complet), r);
}
let matched = 0, total = 0;
const examples = [];
for (const f of gares) {
  const p = f.properties;
  if (p.voyageurs !== 'O') continue;
  total++;
  const r = byUic.get(String(p.code_uic));
  if (r) {
    matched++;
    if (examples.length < 20) examples.push([p.libelle, '=>', r.nom_gare, r.total_voyageurs_2024]);
  }
}
console.log('pax rows:', total, 'matched frequentation:', matched, (100 * matched / total).toFixed(1) + '%');
console.log(examples);

// unmatched major-ish
const unmatched = [];
for (const f of gares) {
  const p = f.properties;
  if (p.voyageurs !== 'O') continue;
  if (!byUic.has(String(p.code_uic))) unmatched.push(p.libelle);
}
console.log('unmatched sample:', [...new Set(unmatched)].slice(0, 30));
