import { readFile } from 'node:fs/promises';
import { dist, parsePk } from './network.mjs';

class MinHeap {
  constructor() { this.a = []; }
  push(item) {
    const a = this.a;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    if (!a.length) return null;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
  get size() { return this.a.length; }
}

const CELL = 0.001; // ~111 m

export async function buildRailGraph(opts = {}) {
  const junctionDist = opts.junctionDist ?? 60;
  const stationSnapMax = opts.stationSnapMax ?? 2500;
  const linesRaw = JSON.parse(await readFile('data/raw/lignes-rfn.geojson', 'utf8'));
  const stationsRaw = JSON.parse(await readFile('data/raw/gares.geojson', 'utf8'));

  const coords = [];
  const adj = [];
  const nodeGroup = [];
  const grid = new Map();

  const cellKey = (lon, lat) => `${Math.floor(lon / CELL)},${Math.floor(lat / CELL)}`;
  const addNode = (lon, lat, group) => {
    const id = coords.length;
    coords.push([lon, lat]);
    adj.push([]);
    nodeGroup.push(group);
    const k = cellKey(lon, lat);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(id);
    return id;
  };
  const addEdge = (a, b, w, kind = 'rail') => {
    if (a === b) return;
    adj[a].push({ to: b, w, kind });
    adj[b].push({ to: a, w, kind });
  };

  // Build rail geometry graph
  const groups = new Map();
  const featureEndpoints = [];
  let edgeCount = 0;
  for (const f of linesRaw.features) {
    const p = f.properties;
    if (opts.onlyActive && p.mnemo !== 'EXPLOITE') continue;
    const key = p.code_ligne + '-' + p.rg_troncon;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(f);
  }
  for (const [key, features] of groups) {
    for (const f of features) {
      const cs = f.geometry.coordinates;
      let prev = -1;
      let first = -1;
      for (const c of cs) {
        const id = addNode(c[0], c[1], key);
        if (first < 0) first = id;
        if (prev >= 0) { addEdge(prev, id, dist(coords[prev], c)); edgeCount++; }
        prev = id;
      }
      if (first >= 0 && prev !== first) featureEndpoints.push([first, key], [prev, key]);
    }
  }
  const railNodes = coords.length;
  console.log('rail nodes:', railNodes, 'rail edges:', edgeCount);

  // Junction edges: connect nearby nodes belonging to different line groups
  let junctionEdges = 0;
  const seenPair = new Set();
  for (let id = 0; id < railNodes; id++) {
    const [lon, lat] = coords[id];
    const cx = Math.floor(lon / CELL), cy = Math.floor(lat / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const arr = grid.get(`${cx + dx},${cy + dy}`);
        if (!arr) continue;
        for (const other of arr) {
          if (other <= id) continue;
          if (nodeGroup[other] === nodeGroup[id]) continue;
          const d = dist([lon, lat], coords[other]);
          if (d > junctionDist) continue;
          const pk = id < other ? id + ':' + other : other + ':' + id;
          if (seenPair.has(pk)) continue;
          seenPair.add(pk);
          addEdge(id, other, d, 'junction');
          junctionEdges++;
        }
      }
    }
  }
  console.log('junction edges:', junctionEdges);

  // Link line endpoints to nearby vertices of other lines (fills junction gaps)
  const endpointDist = opts.endpointDist ?? 600;
  let endpointEdges = 0;
  const seenEnd = new Set();
  for (const [id, group] of featureEndpoints) {
    const [lon, lat] = coords[id];
    const cx = Math.floor(lon / CELL), cy = Math.floor(lat / CELL);
    const maxRing = Math.ceil(endpointDist / 111000 / CELL);
    for (let ring = 0; ring <= maxRing; ring++) {
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          if (ring > 0 && Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
          const arr = grid.get(`${cx + dx},${cy + dy}`);
          if (!arr) continue;
          for (const other of arr) {
            if (other === id || nodeGroup[other] === group) continue;
            const d = dist([lon, lat], coords[other]);
            if (d > endpointDist) continue;
            const pk = id < other ? id + ':' + other : other + ':' + id;
            if (seenEnd.has(pk)) continue;
            seenEnd.add(pk);
            addEdge(id, other, d, 'junction');
            endpointEdges++;
          }
        }
      }
    }
  }
  console.log('endpoint edges:', endpointEdges);

  // Stations
  const freqRaw = JSON.parse(await readFile('data/raw/frequentation.json', 'utf8'));
  const freqByUic = new Map();
  const freqByName = new Map();
  for (const r of freqRaw) {
    if (r.code_uic_complet) freqByUic.set(String(r.code_uic_complet), r);
    if (r.nom_gare) freqByName.set(r.nom_gare.toLowerCase(), r);
  }

  const stations = new Map();
  let stationEdges = 0, unsnapped = 0;
  const rawPax = stationsRaw.features.filter((f) => f.properties.voyageurs === 'O');
  const byId = new Map();
  for (const f of rawPax) {
    const p = f.properties;
    if (!byId.has(p.idgaia)) byId.set(p.idgaia, []);
    byId.get(p.idgaia).push(f);
  }

  const snapStation = (lon, lat) => {
    let best = -1, bestD = Infinity;
    const cx = Math.floor(lon / CELL), cy = Math.floor(lat / CELL);
    const maxRing = Math.ceil(stationSnapMax / 111000 / CELL);
    for (let ring = 0; ring <= maxRing && best < 0; ring++) {
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          if (ring > 0 && Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
          const arr = grid.get(`${cx + dx},${cy + dy}`);
          if (!arr) continue;
          for (const n of arr) {
            const d = dist([lon, lat], coords[n]);
            if (d < bestD) { bestD = d; best = n; }
          }
        }
      }
      if (best >= 0 && bestD <= 400) break;
    }
    return { best, bestD };
  };

  const registerStation = (id, name, lon, lat, aliases, commune, ridership) => {
    const { best, bestD } = snapStation(lon, lat);
    if (best < 0 || bestD > stationSnapMax) { unsnapped++; return null; }
    const sid = coords.length;
    coords.push([lon, lat]);
    adj.push([]);
    nodeGroup.push('STATION');
    addEdge(sid, best, Math.max(20, bestD), 'station');
    stationEdges++;
    const st = { id, sid, name, lon, lat, aliases: [...new Set(aliases)], commune, ridership, snapDist: bestD };
    stations.set(id, st);
    return st;
  };

  for (const [idgaia, fs] of byId) {
    const lon = fs.reduce((s, f) => s + f.properties.x_wgs84, 0) / fs.length;
    const lat = fs.reduce((s, f) => s + f.properties.y_wgs84, 0) / fs.length;
    const rawNames = fs.map((f) => f.properties.libelle);
    const candidates = fs.map((f) => {
      const fr = freqByUic.get(String(f.properties.code_uic));
      return { name: fr?.nom_gare || f.properties.libelle, ridership: fr?.total_voyageurs_2024 || 0 };
    });
    candidates.sort((a, b) => b.ridership - a.ridership || a.name.length - b.name.length);
    const name = candidates[0].name;
    const ridership = candidates[0].ridership;
    const aliases = [...new Set([...rawNames, ...candidates.map((c) => c.name)])];
    const commune = fs.map((f) => f.properties.commune).sort((a, b) => a.length - b.length)[0];
    registerStation(idgaia, name, lon, lat, aliases, commune, ridership);
  }

  // Major stations missing from the RFN passenger list
  const extras = [
    { name: 'Paris-Montparnasse', lon: 2.3200, lat: 48.8404, aliases: ['Paris Montparnasse', 'Montparnasse', 'Paris-Montparnasse-Pasteur'] },
    { name: 'Arcachon', lon: -1.1650, lat: 44.6590, aliases: ['Arcachon'] },
    { name: 'Monaco-Monte-Carlo', lon: 7.4190, lat: 43.7384, aliases: ['Monaco', 'Monte-Carlo'] },
  ];
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
  const existing = new Set([...stations.values()].flatMap((s) => s.aliases.map(norm)));
  for (const e of extras) {
    if (existing.has(norm(e.name))) continue;
    const fr = freqByName.get(e.name.toLowerCase());
    registerStation('EXT-' + norm(e.name), e.name, e.lon, e.lat, e.aliases, '', fr?.total_voyageurs_2024 || 0);
  }
  console.log('stations snapped:', stations.size, 'unsnapped:', unsnapped, 'station edges:', stationEdges);

  return { coords, adj, stations, nodeGroup };
}

export function shortestPath(graph, startSid, endSid) {
  const n = graph.coords.length;
  const d = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const heap = new MinHeap();
  d[startSid] = 0;
  heap.push([0, startSid]);
  while (heap.size) {
    const [cd, u] = heap.pop();
    if (done[u]) continue;
    done[u] = 1;
    if (u === endSid) break;
    for (const e of graph.adj[u]) {
      if (done[e.to]) continue;
      const nd = cd + e.w;
      if (nd < d[e.to]) { d[e.to] = nd; prev[e.to] = u; heap.push([nd, e.to]); }
    }
  }
  if (!isFinite(d[endSid])) return null;
  const nodes = [];
  let cur = endSid;
  while (cur !== -1) { nodes.push(cur); cur = prev[cur]; }
  nodes.reverse();
  return { distance: d[endSid], nodes };
}

// Douglas-Peucker, tolerance in metres
export function simplify(points, tolerance = 8) {
  if (points.length <= 2) return points;
  const lat0 = points[0][1];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  const projected = points.map(([lon, lat]) => [lon * kx, lat * ky]);
  const sqTol = tolerance * tolerance;
  function getSqSegDist(p, a, b) {
    let x = a[0], y = a[1];
    let dx = b[0] - x, dy = b[1] - y;
    if (dx !== 0 || dy !== 0) {
      const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
      if (t > 1) { x = b[0]; y = b[1]; }
      else if (t > 0) { x += dx * t; y += dy * t; }
    }
    dx = p[0] - x; dy = p[1] - y;
    return dx * dx + dy * dy;
  }
  function step(first, last, out) {
    let maxSq = sqTol, index = -1;
    for (let i = first + 1; i < last; i++) {
      const sq = getSqSegDist(projected[i], projected[first], projected[last]);
      if (sq > maxSq) { index = i; maxSq = sq; }
    }
    if (index > 0) { step(first, index, out); out.push(points[index]); step(index, last, out); }
  }
  const out = [points[0]];
  step(0, points.length - 1, out);
  out.push(points.at(-1));
  return out;
}
