const urls = [
  'https://data.sncf.com/api/explore/v2.1/catalog/datasets/formes-des-lignes-du-rfn/exports/geojson',
  'https://data.sncf.com/api/explore/v2.1/catalog/datasets/liste-des-gares/exports/geojson',
  'https://data.sncf.com/api/explore/v2.1/catalog/datasets/formes-des-lignes-du-rfn/exports/json',
];
for (const u of urls) {
  try {
    const r = await fetch(u, { method: 'HEAD', redirect: 'follow' });
    console.log(u, '->', r.status, r.headers.get('content-type'), r.headers.get('content-length'), r.url);
  } catch (e) {
    console.log(u, 'ERR', e.message);
  }
}
