import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('data/raw', { recursive: true });

const outlines =
  'https://etalab-datasets.geo.data.gouv.fr/contours-administratifs/latest/geojson/regions-100m.geojson';
const outlinesResponse = await fetch(outlines);
if (!outlinesResponse.ok) throw new Error(`regions: HTTP ${outlinesResponse.status}`);
await writeFile('data/raw/regions-100m.geojson', await outlinesResponse.text());

const jobs = [
  ['formes-des-lignes-du-rfn', 'data/raw/lignes-rfn.geojson'],
  ['liste-des-gares', 'data/raw/gares.geojson'],
  ['frequentation-gares', 'data/raw/frequentation.json'],
];

for (const [id, out] of jobs) {
  const fmt = id === 'frequentation-gares' ? 'json' : 'geojson';
  const url = `https://data.sncf.com/api/explore/v2.1/catalog/datasets/${id}/exports/${fmt}`;
  console.log('Downloading', url);
  const t = Date.now();
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${id}: HTTP ${r.status}`);
  const text = await r.text();
  await writeFile(out, text);
  console.log(`  -> ${out} ${(text.length / 1e6).toFixed(1)} MB in ${((Date.now() - t) / 1000).toFixed(1)}s`);
}
