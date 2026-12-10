import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { EXTRA_LINES, isLgvGroup } from '../lib/catalog.ts';
import { buildRailGraph, simplify } from '../lib/railgraph.ts';
import { IDF_LINES, getIdfLine } from '../lib/idf-catalog.ts';

const OUT = 'public/data';
await mkdir(OUT, { recursive: true });

// ============================================================================
// 1. RÉSEAU NATIONAL (SNCF RFN sans Île-de-France)
// ============================================================================
console.log('--- Generating National Network ---');
const raw = JSON.parse(await readFile('data/raw/lignes-rfn.geojson', 'utf8'));

// National main corridors entering Paris that must be kept
const NATIONAL_PARIS_CORRIDORS = new Set([
  '272000', // Paris-Nord - Lille
  '226000', // LGV Nord
  '226310', // LGV Interconnexion Est
  '070000', // Paris-Est - Strasbourg
  '005000', // LGV Est
  '001000', // Paris-Est - Mulhouse
  '830000', // Paris-Gare-de-Lyon - Marseille
  '752000', // LGV Sud-Est
  '570000', // Paris-Austerlitz - Bordeaux
  '420000', // Paris-Montparnasse - Brest
  '431000', // LGV Atlantique
  '340000', // Paris-Saint-Lazare - Le Havre
  '366000', // Mantes-la-Jolie - Cherbourg
  '395000', // Paris - Clermont-Ferrand
]);

let kept = 0;
let pointsBefore = 0;
let pointsAfter = 0;
const nationalFeatures = [];

for (const f of raw.features) {
  const p = f.properties;
  if (p.mnemo !== 'EXPLOITE') continue;
  if (f.geometry.type !== 'LineString') continue;

  const code = p.code_ligne;
  const coordsRaw = f.geometry.coordinates;

  // Exclude Île-de-France suburban lines (RER / Transilien / Petite Ceinture)
  // that belong strictly to the IDF network and are entirely inside IDF
  const allInIdf = coordsRaw.every(([lon, lat]) => lon >= 1.5 && lon <= 3.4 && lat >= 48.2 && lat <= 49.25);
  if (allInIdf && !NATIONAL_PARIS_CORRIDORS.has(code) && !isLgvGroup(code)) continue;

  pointsBefore += coordsRaw.length;
  const coords = simplify(coordsRaw, 18).map(([lon, lat]) => [
    Number(lon.toFixed(5)),
    Number(lat.toFixed(5)),
  ]);
  pointsAfter += coords.length;
  kept++;
  nationalFeatures.push({
    type: 'Feature',
    properties: {
      code: p.code_ligne,
      troncon: p.rg_troncon,
      lgv: isLgvGroup(p.code_ligne) ? 1 : 0,
    },
    geometry: { type: 'LineString', coordinates: coords },
  });
}

// Add Arcachon branch and international connections
for (const extra of EXTRA_LINES) {
  kept++;
  const coords = extra.coordinates.map(([lon, lat]) => [
    Number(lon.toFixed(5)),
    Number(lat.toFixed(5)),
  ]);
  nationalFeatures.push({
    type: 'Feature',
    properties: {
      code: extra.code,
      troncon: extra.troncon,
      lgv: 0,
    },
    geometry: { type: 'LineString', coordinates: coords },
  });
}

const nationalNetwork = { type: 'FeatureCollection', features: nationalFeatures };
await writeFile(`${OUT}/network.geojson`, JSON.stringify(nationalNetwork));
await writeFile(`${OUT}/network-national.geojson`, JSON.stringify(nationalNetwork));
console.log(`national network: ${kept} lines, ${pointsBefore} -> ${pointsAfter} points`);

const graph = await buildRailGraph({ onlyActive: true });

// Spatial index of national network lines to ensure no station appears without a rail track
const CELL = 0.03; // ~3km
const netGrid = new Map();
for (const f of nationalFeatures) {
  for (const [lon, lat] of f.geometry.coordinates) {
    const k = `${Math.floor(lon / CELL)},${Math.floor(lat / CELL)}`;
    if (!netGrid.has(k)) netGrid.set(k, []);
    netGrid.get(k).push([lon, lat]);
  }
}

function hasNearbyTrack(lon, lat, maxDistM = 2200) {
  const cx = Math.floor(lon / CELL);
  const cy = Math.floor(lat / CELL);
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const pts = netGrid.get(`${cx + dx},${cy + dy}`);
      if (!pts) continue;
      for (const [px, py] of pts) {
        const dxM = (px - lon) * 111320 * Math.cos((lat * Math.PI) / 180);
        const dyM = (py - lat) * 110540;
        if (dxM * dxM + dyM * dyM <= maxDistM * maxDistM) return true;
      }
    }
  }
  return false;
}

const nationalStations = [...graph.stations.values()]
  .filter((s) => s.departemen !== 'CORSE-DU-SUD' && s.departemen !== 'HAUTE-CORSE')
  .filter((s) => s.services.some((srv) => !srv.startsWith('Île-de-France:')))
  .filter((s) => hasNearbyTrack(s.lon, s.lat, 2200))
  .map((s) => ({
    id: s.id,
    name: s.name,
    lon: Number(s.lon.toFixed(5)),
    lat: Number(s.lat.toFixed(5)),
    aliases: s.aliases,
    commune: s.commune || '',
    ridership: s.ridership || 0,
    services: s.services.filter((srv) => !srv.startsWith('Île-de-France:')),
  }))
  .filter((s) => s.services.length > 0)
  .sort((a, b) => a.name.localeCompare(b.name, 'fr'));

await writeFile(`${OUT}/stations.json`, JSON.stringify(nationalStations));
await writeFile(`${OUT}/stations-national.json`, JSON.stringify(nationalStations));
console.log(`national stations: ${nationalStations.length}`);
for (const type of ['TGV', 'TER', 'Train de nuit', 'Intercités']) {
  const count = nationalStations.filter((s) => s.services.some((srv) => srv.startsWith(`${type}:`))).length;
  console.log(`  - ${type}: ${count} gares`);
}

// ============================================================================
// 2. RÉSEAU ÎLE-DE-FRANCE (SNCF + RATP avec Métro, RER, Transilien, Tramway)
// ============================================================================
console.log('\n--- Generating Île-de-France Network ---');
const rawTracesIdf = JSON.parse(await readFile('data/raw/traces-idf.geojson', 'utf8'));
const rawGaresIdf = JSON.parse(await readFile('data/raw/emplacement-des-gares-idf.geojson', 'utf8'));

const idfLinesMap = new Map(IDF_LINES.map((l) => [l.code, l]));

const idfFeatures = [];
let idfPointsBefore = 0;
let idfPointsAfter = 0;

for (const f of rawTracesIdf.features) {
  const resCom = f.properties.res_com;
  const lineDef = idfLinesMap.get(resCom);
  if (!lineDef) continue;
  if (f.geometry?.type !== 'LineString') continue;

  idfPointsBefore += f.geometry.coordinates.length;
  const coords = simplify(f.geometry.coordinates, 12).map(([lon, lat]) => [
    Number(lon.toFixed(5)),
    Number(lat.toFixed(5)),
  ]);
  idfPointsAfter += coords.length;

  idfFeatures.push({
    type: 'Feature',
    properties: {
      line: lineDef.code,
      name: lineDef.name,
      mode: lineDef.mode,
      modeLabel: lineDef.modeLabel,
      color: lineDef.color,
    },
    geometry: { type: 'LineString', coordinates: coords },
  });
}

const idfNetwork = { type: 'FeatureCollection', features: idfFeatures };
await writeFile(`${OUT}/network-idf.geojson`, JSON.stringify(idfNetwork));
console.log(`idf network: ${idfFeatures.length} segments, ${idfPointsBefore} -> ${idfPointsAfter} points`);

// Unified Île-de-France stations
function normKey(name) {
  return name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
}

const idfStationMap = new Map();

for (const f of rawGaresIdf.features) {
  const p = f.properties;
  const resCom = p.res_com;
  const lineDef = idfLinesMap.get(resCom);
  if (!lineDef) continue;

  const rawName = (p.nom_gares || p.nom_zdc || 'Station').trim();
  const [lon, lat] = f.geometry.coordinates;
  const key = normKey(rawName);

  if (!idfStationMap.has(key)) {
    idfStationMap.set(key, {
      id: `idf-${key}`,
      name: rawName,
      lon: Number(lon.toFixed(5)),
      lat: Number(lat.toFixed(5)),
      commune: p.nom_su_gar || p.nom_so_gar || '',
      lines: new Set(),
      modes: new Set(),
      primaryColor: lineDef.color,
    });
  }

  const entry = idfStationMap.get(key);
  entry.lines.add(lineDef.code);
  entry.modes.add(lineDef.modeLabel);
}

const idfStations = [...idfStationMap.values()]
  .map((s) => ({
    id: s.id,
    name: s.name,
    lon: s.lon,
    lat: s.lat,
    commune: s.commune,
    lines: [...s.lines].sort(),
    modes: [...s.modes].sort(),
    color: s.primaryColor,
  }))
  .sort((a, b) => a.name.localeCompare(b.name, 'fr'));

await writeFile(`${OUT}/stations-idf.json`, JSON.stringify(idfStations));
console.log(`idf stations: ${idfStations.length} gares/stations unifiées`);
for (const mode of ['Métro', 'RER', 'Transilien', 'Tramway']) {
  const count = idfStations.filter((s) => s.modes.includes(mode)).length;
  console.log(`  - ${mode}: ${count} stations`);
}

await writeFile(
  `${OUT}/meta.json`,
  JSON.stringify({
    generatedAt: new Date().toISOString(),
    national: {
      lineCount: kept,
      stationCount: nationalStations.length,
      source: 'SNCF Réseau (RFN)',
    },
    idf: {
      segmentCount: idfFeatures.length,
      stationCount: idfStations.length,
      source: 'Île-de-France Mobilités & RATP',
    },
  }, null, 2),
);

console.log('Data build complete!');
