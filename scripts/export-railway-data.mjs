// Exports the railway data used by the application from the prototype's routing engine.
//
//   node scripts/export-railway-data.mjs
//
// Writes the resources of the backend (routing graph, services, stations, map networks) and the reference
// routes its tests must reproduce. Needs the open data files of data/raw, which are not versioned.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { DIRECT_SERVICES } from '../lib/catalog.ts';
import { IDF_LINES } from '../lib/idf-catalog.ts';
import { computeRoute, getGraph } from '../lib/rail.ts';
import { computeIdfRoute } from '../lib/rail-idf.ts';
import { dist, findStation } from '../lib/railgraph.ts';
import { buildRegions } from './lib/regions.mjs';

const RESOURCES = 'backend/src/main/resources/railhunter/data';
const TEST_RESOURCES = 'backend/src/test/resources/railhunter';

/** Prototype labels to the codes of the API. */
const TRAIN_TYPES = {
  TGV: 'TGV',
  TER: 'TER',
  'Train de nuit': 'NIGHT_TRAIN',
  Intercités: 'INTERCITES',
  Métro: 'METRO',
  RER: 'RER',
  Transilien: 'TRANSILIEN',
  Tramway: 'TRAMWAY',
};
const NATIONAL_LABELS = ['TGV', 'TER', 'Train de nuit', 'Intercités'];
const KINDS = ['rail', 'lgv', 'junction', 'station'];

mkdirSync(RESOURCES, { recursive: true });
mkdirSync(TEST_RESOURCES, { recursive: true });
const json = (file, value) => writeFileSync(file, `${JSON.stringify(value)}\n`);

/** `Train de nuit:X` becomes `NIGHT_TRAIN:X`; the suburban services of the national graph are dropped. */
function serviceCode(id) {
  const type = TRAIN_TYPES[id.slice(0, id.indexOf(':'))];
  return type ? `${type}${id.slice(id.indexOf(':'))}` : null;
}

// ---- Routing graph: LEB128 integers, gzipped ----
// node count, then per node the zigzag deltas of longitude and latitude (1e-7 degree), then per node its edge
// count and, per edge, (zigzag delta of the target << 2 | kind) and, for a station edge only, its weight in cm.
// The weight of any other edge is the distance between its ends.
const bytes = [];
const unsigned = (value) => {
  let rest = BigInt(value);
  do {
    const low = Number(rest & 0x7fn);
    rest >>= 7n;
    bytes.push(rest > 0n ? low | 0x80 : low);
  } while (rest > 0n);
};
const zigzag = (value) => (value >= 0 ? value * 2 : -value * 2 - 1);

const graph = await getGraph();
unsigned(graph.coords.length);
let lastLon = 0;
let lastLat = 0;
for (const [lon, lat] of graph.coords) {
  const x = Math.round(lon * 1e7);
  const y = Math.round(lat * 1e7);
  unsigned(zigzag(x - lastLon));
  unsigned(zigzag(y - lastLat));
  lastLon = x;
  lastLat = y;
}
graph.adj.forEach((edges, node) => {
  unsigned(edges.length);
  for (const edge of edges) {
    const kind = KINDS.indexOf(edge.kind);
    unsigned(zigzag(edge.to - node) * 4 + kind);
    if (edge.kind === 'station') unsigned(Math.round(edge.w * 100));
  }
});
writeFileSync(`${RESOURCES}/national-graph.bin.gz`, gzipSync(Buffer.from(bytes), { level: 9 }));

// ---- Regions ----
const nationalTracks = JSON.parse(readFileSync('public/data/network-national.geojson', 'utf8'));
const regions = buildRegions({
  outlines: JSON.parse(readFileSync('data/raw/regions-100m.geojson', 'utf8')),
  sncfStations: JSON.parse(readFileSync('data/raw/gares.geojson', 'utf8')),
  tracks: nationalTracks,
});
json(`${RESOURCES}/regions.json`, regions.grid);

// ---- Stations and services of the national network ----
const stations = [...graph.stations.values()];
json(
  `${RESOURCES}/national-graph-stations.json`,
  stations.map((s) => ({
    id: s.id,
    node: s.sid,
    name: s.name,
    region: regions.ofStation(s),
    services: s.services.map(serviceCode).filter(Boolean),
  })),
);
const published = JSON.parse(readFileSync('public/data/stations-national.json', 'utf8'));
json(
  `${RESOURCES}/national-stations.json`,
  published.map((s) => ({
    ...s,
    region: regions.ofStation(s),
    services: s.services.map(serviceCode).filter(Boolean),
  })),
);
json(
  `${RESOURCES}/national-services.json`,
  DIRECT_SERVICES.filter((s) => TRAIN_TYPES[s.trainType]).map((s) => ({
    id: serviceCode(s.id),
    label: s.label,
    stationIds: s.stations.map((name) => findStation(graph, name)?.id ?? null),
    viaIds: (s.via ?? s.waypoints ?? []).map((name) => findStation(graph, name)?.id).filter(Boolean),
  })),
);
writeFileSync(`${RESOURCES}/national-network.geojson`, readFileSync('public/data/network-national.geojson'));

// ---- Ile-de-France ----
const idfStations = JSON.parse(readFileSync('public/data/stations-idf.json', 'utf8'));
json(
  `${RESOURCES}/idf-stations.json`,
  idfStations.map((s) => ({ ...s, modes: s.modes.map((mode) => TRAIN_TYPES[mode]) })),
);
json(
  `${RESOURCES}/idf-lines.json`,
  IDF_LINES.map(({ code, name, shortName, modeLabel, color, textColor }) => ({
    code,
    name,
    shortName,
    mode: TRAIN_TYPES[modeLabel],
    color,
    textColor,
  })),
);
writeFileSync(`${RESOURCES}/idf-network.geojson`, readFileSync('public/data/network-idf.geojson'));

// ---- Reference routes, picked deterministically ----
const publishedIds = new Set(published.map((s) => s.id));
const reference = { national: [], idf: [] };
const picked = [];
for (const label of NATIONAL_LABELS) {
  const byService = new Map();
  for (const s of stations) {
    if (!publishedIds.has(s.id)) continue;
    for (const id of s.services.filter((service) => service.startsWith(`${label}:`))) {
      byService.set(id, [...(byService.get(id) ?? []), s.id]);
    }
  }
  const services = [...byService.values()].filter((ids) => ids.length > 1);
  const wanted = 100;
  for (let i = 0; i < wanted; i++) {
    const ids = services[(i * 7) % services.length];
    const from = ids[(i * 5) % ids.length];
    const to = ids[(i * 5 + 1 + ((i * 3) % (ids.length - 1))) % ids.length];
    const { distanceKm } = await computeRoute(from, to, label);
    picked.push({ from, to, label, distanceKm, withPath: i < 5 });
  }
}
// The distances come from the original graph; the paths from the graph as exported, whose coordinates are
// rounded, so that a reader of the export can be held to the exact same path.
for (const coord of graph.coords) {
  coord[0] = Math.round(coord[0] * 1e7) / 1e7;
  coord[1] = Math.round(coord[1] * 1e7) / 1e7;
}
graph.adj.forEach((edges, node) => {
  for (const edge of edges) {
    edge.w =
      edge.kind === 'station'
        ? Math.round(edge.w * 100) / 100
        : dist(graph.coords[node], graph.coords[edge.to]);
  }
});
for (const { from, to, label, distanceKm, withPath } of picked) {
  const route = await computeRoute(from, to, label);
  if (Math.abs(route.distanceKm - distanceKm) > 0.1) throw new Error(`${from} to ${to}: distance changed`);
  reference.national.push({
    fromId: from,
    toId: to,
    trainType: TRAIN_TYPES[label],
    distanceKm,
    points: route.path.length,
    ...(withPath ? { path: route.path } : {}),
  });
}
for (const line of IDF_LINES) {
  const ids = idfStations.filter((s) => s.lines.includes(line.code)).map((s) => s.id);
  for (let i = 0; i < 6 && ids.length > 1; i++) {
    const fromId = ids[(i * 5) % ids.length];
    const toId = ids[(i * 5 + 1 + ((i * 3) % (ids.length - 1))) % ids.length];
    try {
      const route = await computeIdfRoute(fromId, toId, line.code);
      reference.idf.push({
        fromId,
        toId,
        lineCode: line.code,
        distanceKm: route.distanceKm,
        points: route.path.length,
        ...(i === 0 ? { path: route.path } : {}),
      });
    } catch {
      // The prototype finds no route either: not a reference.
    }
  }
}
json(`${TEST_RESOURCES}/reference-routes.json`, reference);
console.log(`${graph.coords.length} nodes, ${stations.length} stations`);
console.log(`${reference.national.length} national and ${reference.idf.length} Ile-de-France reference routes`);
