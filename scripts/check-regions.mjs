import fs from 'node:fs';

const stations = JSON.parse(fs.readFileSync('public/data/stations.json', 'utf8'));
console.log('Sample station from stations.json:', stations[0]);

// Check raw gares.geojson
const garesRaw = JSON.parse(fs.readFileSync('data/raw/gares.geojson', 'utf8'));
console.log('Sample properties from data/raw/gares.geojson:', garesRaw.features[0].properties);
