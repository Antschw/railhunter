const ids = ['formes-des-lignes-du-rfn', 'liste-des-gares', 'fichier-de-formes-des-voies-du-reseau-ferre-national', 'frequentation-gares'];

for (const id of ids) {
  const res = await fetch(`https://data.sncf.com/api/explore/v2.1/catalog/datasets/${id}`);
  const j = await res.json();
  console.log('\n=== ' + id + ' ===');
  console.log('fields:', JSON.stringify(j.fields?.map((f) => ({ name: f.name, label: f.label, type: f.type }))));
  console.log('alternative_exports:', JSON.stringify(j.alternative_exports));
  console.log('metas:', JSON.stringify({ title: j.metas?.default?.title, records: j.metas?.default?.records_count, bbox: j.metas?.default?.bbox, geometry_types: j.metas?.default?.geometry_types }));
  const r = await fetch(`https://data.sncf.com/api/explore/v2.1/catalog/datasets/${id}/records?limit=2`);
  const rj = await r.json();
  console.log('sample:', JSON.stringify(rj.results?.[0])?.slice(0, 1500));
}
