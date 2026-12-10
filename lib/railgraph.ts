import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DIRECT_SERVICES,
  EXTRA_LINES,
  EXTRA_STATIONS,
  isLgvGroup,
} from './catalog.ts';
import type { TrainType } from './types.ts';

export type Coord = [number, number];

export interface GraphStation {
  id: string;
  sid: number;
  name: string;
  lon: number;
  lat: number;
  aliases: string[];
  commune: string;
  departemen: string;
  ridership: number;
  snapDist: number;
  lineCodes: string[];
  services: string[];
}

export interface GraphEdge {
  to: number;
  w: number;
  kind: string;
}

export interface RailGraph {
  coords: Coord[];
  adj: GraphEdge[][];
  stations: Map<string, GraphStation>;
  nodeGroup: string[];
  stationByNormName: Map<string, GraphStation>;
}

export interface RouteResult {
  distance: number;
  nodes: number[];
}

export const R = 6371000;
export const rad = (d: number) => (d * Math.PI) / 180;

export function dist(a: Coord, b: Coord): number {
  const dLat = rad(b[1] - a[1]);
  const dLon = rad(b[0] - a[0]);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function polyLen(c: Coord[]): number {
  let l = 0;
  for (let i = 1; i < c.length; i++) l += dist(c[i - 1], c[i]);
  return l;
}

export function parsePk(pk: string | null | undefined): number | null {
  if (!pk) return null;
  const m = /^(-?\d+)([+-])(\d+)$/.exec(pk.trim());
  if (!m) return null;
  const km = Number(m[1]);
  const mtr = Number(m[3]);
  return m[2] === '-' ? km * 1000 - mtr : km * 1000 + mtr;
}

export function normStationKey(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bst\b/g, 'saint')
    .replace(/\bste\b/g, 'sainte')
    .replace(/\s+/g, '');
}

export function findStation(graph: RailGraph, nameOrId: string): GraphStation | undefined {
  const byId = graph.stations.get(nameOrId);
  if (byId) return byId;
  const key = normStationKey(nameOrId);
  const exact = graph.stationByNormName.get(key);
  if (exact) return exact;
  let best: GraphStation | undefined;
  for (const st of graph.stations.values()) {
    for (const a of st.aliases) {
      const ak = normStationKey(a);
      if (ak === key) return st;
      if (
        ak === `${key}ville` ||
        ak === `${key}gare` ||
        ak === `${key}stcharles` ||
        ak === `${key}matabiau` ||
        ak === `${key}tgv` ||
        (key.length >= 5 && ak.startsWith(key))
      ) {
        if (!best || st.ridership > best.ridership) best = st;
      }
    }
  }
  return best;
}

class MinHeap {
  private a: Array<[number, number]> = [];
  push(item: [number, number]) {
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
  pop(): [number, number] | null {
    const a = this.a;
    if (!a.length) return null;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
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
  get size() {
    return this.a.length;
  }
}

const CELL = 0.001; // ~111 m

interface LineFeature {
  properties: {
    code_ligne: string;
    rg_troncon: number;
    mnemo: string;
    libelle: string;
  };
  geometry: { type: string; coordinates: Coord[] };
}

interface StationFeature {
  properties: {
    code_uic: string;
    libelle: string;
    voyageurs: string;
    code_ligne: string;
    commune: string;
    departemen: string;
    idgaia: string;
    x_wgs84: number;
    y_wgs84: number;
  };
}

interface FreqRow {
  nom_gare?: string;
  code_uic_complet?: string;
  total_voyageurs_2024?: number;
}

export interface BuildGraphOptions {
  onlyActive?: boolean;
  junctionDist?: number;
  endpointDist?: number;
  stationSnapMax?: number;
}

const IDF_DEPARTEMENTS = new Set([
  'PARIS',
  'HAUTS-DE-SEINE',
  'SEINE-SAINT-DENIS',
  'VAL-DE-MARNE',
  "VAL-D'OISE",
  'YVELINES',
  'ESSONNE',
  'SEINE-ET-MARNE',
]);

/**
 * Maps RFN line codes in Île-de-France to their RER / Transilien commercial service IDs
 * so all suburban halts on those lines are properly connected.
 */
const IDF_LINE_TO_SERVICES: Record<string, string[]> = {
  'RATP-RER-A': ['Île-de-France:RER-A'],
  'RATP-RER-B': ['Île-de-France:RER-B'],
  '326000': ['Île-de-France:RER-A', 'Île-de-France:TRANSILIEN-L'],
  '338000': ['Île-de-France:RER-A', 'Île-de-France:TRANSILIEN-L'],
  '076000': ['Île-de-France:RER-B'],
  '229000': ['Île-de-France:RER-B', 'Île-de-France:TRANSILIEN-K'],
  '962000': ['Île-de-France:RER-C'],
  '977000': ['Île-de-France:RER-C'],
  '984000': ['Île-de-France:RER-C'],
  '985000': ['Île-de-France:RER-C'],
  '550000': ['Île-de-France:RER-C'],
  '570000': ['Île-de-France:RER-C'],
  '684000': ['Île-de-France:RER-C'],
  '272000': ['Île-de-France:RER-D'],
  '981000': ['Île-de-France:RER-D', 'Île-de-France:RER-B'],
  '988000': ['Île-de-France:RER-D'],
  '745000': ['Île-de-France:RER-D'],
  '830000': ['Île-de-France:RER-D', 'Île-de-France:TRANSILIEN-R'],
  '746000': ['Île-de-France:RER-D', 'Île-de-France:TRANSILIEN-R'],
  '750000': ['Île-de-France:TRANSILIEN-R'],
  '979000': ['Île-de-France:RER-E'],
  '001379': ['Île-de-France:RER-E'],
  '001000': ['Île-de-France:RER-E', 'Île-de-France:TRANSILIEN-P'],
  '070000': ['Île-de-France:RER-E', 'Île-de-France:TRANSILIEN-P'],
  '002000': ['Île-de-France:TRANSILIEN-P'],
  '003000': ['Île-de-France:TRANSILIEN-P'],
  '071000': ['Île-de-France:TRANSILIEN-P'],
  '072000': ['Île-de-France:TRANSILIEN-P'],
  '325000': ['Île-de-France:TRANSILIEN-H'],
  '328000': ['Île-de-France:TRANSILIEN-H'],
  '329000': ['Île-de-France:TRANSILIEN-H'],
  '315000': ['Île-de-France:TRANSILIEN-H'],
  '330000': ['Île-de-France:TRANSILIEN-H', 'Île-de-France:TRANSILIEN-J'],
  '334000': ['Île-de-France:TRANSILIEN-J'],
  '334900': ['Île-de-France:TRANSILIEN-J'],
  '340000': ['Île-de-France:TRANSILIEN-J', 'Île-de-France:RER-A'],
  '973000': ['Île-de-France:TRANSILIEN-L', 'Île-de-France:TRANSILIEN-U'],
  '974000': ['Île-de-France:TRANSILIEN-L'],
  '975000': ['Île-de-France:TRANSILIEN-L'],
  '975900': ['Île-de-France:TRANSILIEN-L', 'Île-de-France:RER-A'],
  '420000': ['Île-de-France:TRANSILIEN-N', 'Île-de-France:RER-C'],
  '395000': ['Île-de-France:TRANSILIEN-N'],
  '396000': ['Île-de-France:TRANSILIEN-N'],
  '395306': ['Île-de-France:TRANSILIEN-N', 'Île-de-France:TRANSILIEN-U', 'Île-de-France:RER-C'],
  '990000': ['Île-de-France:TRANSILIEN-V'],
};

/**
 * Sub-station IDs (surface / underground split in gares.geojson) merged into their main station ID.
 */
const MERGED_STATION_IDS: Record<string, string> = {
  // Paris Gare du Nord (Souterraine & Surface -> Paris Gare du Nord)
  'e038be4e-19bf-11e5-82ff-01fc64e0362d': '29e809ee-dfbc-11e3-a2ff-01a464e0362d',
  'c0bb5968-f312-11e3-90ff-015864e0362d': '29e809ee-dfbc-11e3-a2ff-01a464e0362d',
  // Paris Gare de Lyon (Souterrain -> Paris Gare de Lyon)
  '29838f6e-dfbc-11e3-a2ff-01a464e0362d': 'c03513d2-f312-11e3-90ff-015864e0362d',
  // Paris Austerlitz (Souterrain -> Paris Austerlitz)
  'd947b964-6667-11e3-89ff-01f464e0362d': 'c0e7c1ba-f312-11e3-90ff-015864e0362d',
  // La Défense CNIT / RER E -> La Défense
  'ebf08778-0a95-11ec-b1ff-01bcb2273146': 'c0d4c69a-f312-11e3-90ff-015864e0362d',
  // Paris-Vaugirard -> ignored (handled by EXT-paris-montparnasse)
  'e1cfb0a4-19bf-11e5-a6ff-01fc64e0362d': 'SKIP',
};

export async function buildRailGraph(opts: BuildGraphOptions = {}): Promise<RailGraph> {
  const root = process.cwd();
  const junctionDist = opts.junctionDist ?? 60;
  const endpointDist = opts.endpointDist ?? 600;
  const stationSnapMax = opts.stationSnapMax ?? 3500;

  const linesRaw = JSON.parse(
    await readFile(path.join(root, 'data/raw/lignes-rfn.geojson'), 'utf8'),
  ) as { features: LineFeature[] };
  const stationsRaw = JSON.parse(
    await readFile(path.join(root, 'data/raw/gares.geojson'), 'utf8'),
  ) as { features: StationFeature[] };
  const freqRaw = JSON.parse(
    await readFile(path.join(root, 'data/raw/frequentation.json'), 'utf8'),
  ) as FreqRow[];

  const coords: Coord[] = [];
  const adj: GraphEdge[][] = [];
  const nodeGroup: string[] = [];
  const grid = new Map<string, number[]>();

  const cellKey = (lon: number, lat: number) => `${Math.floor(lon / CELL)},${Math.floor(lat / CELL)}`;
  const addNode = (lon: number, lat: number, group: string) => {
    const id = coords.length;
    coords.push([lon, lat]);
    adj.push([]);
    nodeGroup.push(group);
    const k = cellKey(lon, lat);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k)!.push(id);
    return id;
  };
  const addEdge = (a: number, b: number, w: number, kind = 'rail') => {
    if (a === b) return;
    adj[a].push({ to: b, w, kind });
    adj[b].push({ to: a, w, kind });
  };

  // ---- 1. Rail geometry graph (RFN + RATP RER A & B) ----
  const groups = new Map<string, Coord[][]>();
  for (const f of linesRaw.features) {
    const p = f.properties;
    if (opts.onlyActive && p.mnemo !== 'EXPLOITE') continue;
    if (f.geometry.type !== 'LineString') continue;
    const key = `${p.code_ligne}-${p.rg_troncon}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(f.geometry.coordinates);
  }

  for (const extraLine of EXTRA_LINES) {
    const key = `${extraLine.code}-${extraLine.troncon}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(extraLine.coordinates);
  }

  const featureEndpoints: Array<[number, number]> = [];
  let featureIdx = 0;
  for (const [key, polylines] of groups) {
    const kind = isLgvGroup(key) ? 'lgv' : 'rail';
    for (const cs of polylines) {
      const fId = featureIdx++;
      let prev = -1;
      let first = -1;
      for (const c of cs) {
        const id = addNode(c[0], c[1], key);
        if (first < 0) first = id;
        if (prev >= 0) addEdge(prev, id, dist(coords[prev], c), kind);
        prev = id;
      }
      if (first >= 0 && prev !== first) featureEndpoints.push([first, fId], [prev, fId]);
    }
  }

  // ---- 2. Junction edges: nearby vertices of different lines ----
  const seenPair = new Set<string>();
  for (let id = 0; id < coords.length; id++) {
    const [lon, lat] = coords[id];
    const cx = Math.floor(lon / CELL);
    const cy = Math.floor(lat / CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const arr = grid.get(`${cx + dx},${cy + dy}`);
        if (!arr) continue;
        for (const other of arr) {
          if (other <= id) continue;
          if (nodeGroup[other] === nodeGroup[id]) continue;
          const d = dist([lon, lat], coords[other]);
          if (d > junctionDist) continue;
          const pair = id < other ? `${id}:${other}` : `${other}:${id}`;
          if (seenPair.has(pair)) continue;
          seenPair.add(pair);
          addEdge(id, other, d, 'junction');
        }
      }
    }
  }

  // ---- 3. Line endpoints to nearby vertices: fills junction & same-line split gaps ----
  const endFeatureMap = new Map<number, number>(featureEndpoints);
  const seenEnd = new Set<string>();
  for (const [id, fId] of featureEndpoints) {
    const [lon, lat] = coords[id];
    const cx = Math.floor(lon / CELL);
    const cy = Math.floor(lat / CELL);
    const maxRing = Math.ceil(endpointDist / 111000 / CELL);
    for (let ring = 0; ring <= maxRing; ring++) {
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          if (ring > 0 && Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
          const arr = grid.get(`${cx + dx},${cy + dy}`);
          if (!arr) continue;
          for (const other of arr) {
            if (other === id) continue;
            // Don't short-circuit vertices within the exact same polyline feature
            if (nodeGroup[other] === nodeGroup[id] && endFeatureMap.get(other) === fId) continue;
            if (nodeGroup[other] === nodeGroup[id] && !endFeatureMap.has(other)) continue;
            const d = dist([lon, lat], coords[other]);
            if (d > endpointDist) continue;
            const pair = id < other ? `${id}:${other}` : `${other}:${id}`;
            if (seenEnd.has(pair)) continue;
            seenEnd.add(pair);
            addEdge(
              id,
              other,
              d,
              nodeGroup[other] === nodeGroup[id] ? (isLgvGroup(nodeGroup[id]) ? 'lgv' : 'rail') : 'junction',
            );
          }
        }
      }
    }
  }

  // ---- 4. Stations ----
  const freqByUic = new Map<string, FreqRow>();
  const freqByName = new Map<string, FreqRow>();
  for (const r of freqRaw) {
    if (r.code_uic_complet) freqByUic.set(String(r.code_uic_complet), r);
    if (r.nom_gare) freqByName.set(normStationKey(r.nom_gare), r);
  }

  const stations = new Map<string, GraphStation>();
  const stationByNormName = new Map<string, GraphStation>();

  const snapStation = (lon: number, lat: number) => {
    let best = -1;
    let bestD = Infinity;
    const cx = Math.floor(lon / CELL);
    const cy = Math.floor(lat / CELL);
    const maxRing = Math.ceil(stationSnapMax / 111000 / CELL);
    for (let ring = 0; ring <= maxRing && best < 0; ring++) {
      for (let dx = -ring; dx <= ring; dx++) {
        for (let dy = -ring; dy <= ring; dy++) {
          if (ring > 0 && Math.abs(dx) !== ring && Math.abs(dy) !== ring) continue;
          const arr = grid.get(`${cx + dx},${cy + dy}`);
          if (!arr) continue;
          for (const n of arr) {
            if (nodeGroup[n] === 'STATION') continue;
            const d = dist([lon, lat], coords[n]);
            if (d < bestD) {
              bestD = d;
              best = n;
            }
          }
        }
      }
      if (best >= 0 && bestD <= 400) break;
    }
    return { best, bestD };
  };

  const registerStation = (
    id: string,
    name: string,
    lon: number,
    lat: number,
    aliases: string[],
    commune: string,
    departemen: string,
    ridership: number,
    lineCodes: string[],
  ) => {
    const { best, bestD } = snapStation(lon, lat);
    if (best < 0 || bestD > stationSnapMax) return null;
    const sid = coords.length;
    coords.push([lon, lat]);
    adj.push([]);
    nodeGroup.push('STATION');
    addEdge(sid, best, Math.max(20, bestD), 'station');

    // Also connect station to any other line vertex within 260m (critical for hub stations with multiple lines/RER/LGV)
    const cx = Math.floor(lon / CELL);
    const cy = Math.floor(lat / CELL);
    const connectedGroups = new Set<string>([nodeGroup[best]]);
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        const arr = grid.get(`${cx + dx},${cy + dy}`);
        if (!arr) continue;
        for (const n of arr) {
          const grp = nodeGroup[n];
          if (grp === 'STATION' || connectedGroups.has(grp)) continue;
          const d = dist([lon, lat], coords[n]);
          if (d <= 260) {
            connectedGroups.add(grp);
            addEdge(sid, n, Math.max(25, d), 'station');
          }
        }
      }
    }

    const st: GraphStation = {
      id,
      sid,
      name,
      lon,
      lat,
      aliases: [...new Set([name, ...aliases])],
      commune,
      departemen,
      ridership,
      snapDist: bestD,
      lineCodes: [...new Set(lineCodes)],
      services: [],
    };
    stations.set(id, st);
    for (const a of st.aliases) {
      const k = normStationKey(a);
      if (!stationByNormName.has(k) || st.ridership > (stationByNormName.get(k)?.ridership ?? 0)) {
        stationByNormName.set(k, st);
      }
    }
    return st;
  };

  const byId = new Map<string, StationFeature[]>();
  for (const f of stationsRaw.features) {
    const p = f.properties;
    if (p.voyageurs !== 'O') continue;
    // Exclude Corse stations (no RFN national network in Corsica)
    if (p.departemen === 'CORSE-DU-SUD' || p.departemen === 'HAUTE-CORSE') continue;
    const targetId = MERGED_STATION_IDS[p.idgaia] ?? p.idgaia;
    if (targetId === 'SKIP') continue;
    if (!byId.has(targetId)) byId.set(targetId, []);
    byId.get(targetId)!.push(f);
  }

  for (const [idgaia, fs] of byId) {
    const lon = fs.reduce((s, f) => s + f.properties.x_wgs84, 0) / fs.length;
    const lat = fs.reduce((s, f) => s + f.properties.y_wgs84, 0) / fs.length;
    const rawNames = fs.map((f) => f.properties.libelle);
    const candidates = fs.map((f) => {
      const fr = freqByUic.get(String(f.properties.code_uic)) ?? freqByName.get(normStationKey(f.properties.libelle));
      return {
        name: fr?.nom_gare || f.properties.libelle,
        ridership: fr?.total_voyageurs_2024 || 0,
      };
    });
    candidates.sort((a, b) => b.ridership - a.ridership || a.name.length - b.name.length);
    const aliases = [...new Set([...rawNames, ...candidates.map((c) => c.name)])];
    const commune = fs.map((f) => f.properties.commune).filter(Boolean).sort((a, b) => a.length - b.length)[0] ?? '';
    const departemen = fs.map((f) => f.properties.departemen).filter(Boolean)[0] ?? '';
    const lineCodes = fs.map((f) => f.properties.code_ligne).filter(Boolean);
    registerStation(
      idgaia,
      candidates[0].name,
      lon,
      lat,
      aliases,
      commune,
      departemen,
      candidates[0].ridership,
      lineCodes,
    );
  }

  // Register extra stations (missing major SNCF stations + RATP RER A & RER B stations)
  for (const e of EXTRA_STATIONS) {
    const existing = stationByNormName.get(normStationKey(e.name));
    if (existing && dist([existing.lon, existing.lat], [e.lon, e.lat]) < 800) {
      // Merge aliases, ridership and lineCodes if station already exists nearby
      for (const a of [e.name, ...e.aliases]) {
        if (!existing.aliases.includes(a)) existing.aliases.push(a);
        stationByNormName.set(normStationKey(a), existing);
      }
      if (e.ridership > existing.ridership) existing.ridership = e.ridership;
      if (!existing.lineCodes.includes(e.codeLigne)) existing.lineCodes.push(e.codeLigne);
      continue;
    }
    const fr = freqByName.get(normStationKey(e.name));
    registerStation(
      e.id,
      e.name,
      e.lon,
      e.lat,
      e.aliases,
      e.commune,
      e.departemen,
      e.ridership || fr?.total_voyageurs_2024 || 0,
      [e.codeLigne],
    );
  }

  // 4b. Inherit line codes for junction stations:
  // In RFN open data, junction stations (e.g. Guingamp, Auray, Saintes, Dax) only record their main line code.
  // We associate exploited branch lines whose start or end endpoint is within 2200m of the station.
  const activeLineEndpoints: { code: string; pt: Coord }[] = [];
  for (const f of linesRaw.features) {
    if (f.properties?.mnemo !== 'EXPLOITE') continue;
    const code = f.properties?.code_ligne;
    if (!code || isLgvGroup(code) || code.startsWith('RATP-')) continue;
    const coords = f.geometry?.coordinates;
    if (Array.isArray(coords) && coords.length >= 2) {
      activeLineEndpoints.push({ code, pt: coords[0] as Coord });
      activeLineEndpoints.push({ code, pt: coords[coords.length - 1] as Coord });
    }
  }

  for (const st of stations.values()) {
    const stPt: Coord = [st.lon, st.lat];
    for (const ep of activeLineEndpoints) {
      if (st.lineCodes.includes(ep.code)) continue;
      const d = dist(stPt, ep.pt);
      if (d <= 2200) {
        st.lineCodes.push(ep.code);
      }
    }
  }

  // ---- 5. Assign Direct Commercial Services to stations ----
  const findStationByFuzzyName = (name: string): GraphStation | undefined => {
    return findStation({ coords, adj, stations, nodeGroup, stationByNormName }, name);
  };

  // 5a. Curated commercial services (TGV, Train de nuit, Intercités, Île-de-France, TER corridors)
  for (const service of DIRECT_SERVICES) {
    for (const stationName of service.stations) {
      const st = findStationByFuzzyName(stationName);
      if (st && !st.services.includes(service.id)) {
        st.services.push(service.id);
      }
    }
  }

  // 5b. Automatic Île-de-France & Regional TER line assignment from RFN line codes
  for (const st of stations.values()) {
    const isIdf = IDF_DEPARTEMENTS.has(st.departemen);
    const isPureRatp = st.lineCodes.every((c) => c.startsWith('RATP-'));
    const isPureLgv = st.lineCodes.length > 0 && st.lineCodes.every((c) => isLgvGroup(c));

    // Attach Île-de-France stations to their RER / Transilien line(s)
    if (isIdf || isPureRatp) {
      for (const code of st.lineCodes) {
        const mapped = IDF_LINE_TO_SERVICES[code];
        if (mapped) {
          for (const srv of mapped) {
            if (!st.services.includes(srv)) st.services.push(srv);
          }
        }
      }
    }

    // Attach all non-LGV, non-RATP stations outside pure urban IDF lines to their regional TER line(s)
    if (!isPureRatp && !isPureLgv) {
      for (const code of st.lineCodes) {
        if (isLgvGroup(code) || code.startsWith('RATP-') || code.startsWith('9')) continue;
        const terLineId = `TER:RFN-${code}`;
        if (!st.services.includes(terLineId)) {
          st.services.push(terLineId);
        }
      }
    }
  }

  return { coords, adj, stations, nodeGroup, stationByNormName };
}

/**
 * Computes the optimal path between two station node IDs, adapting line preferences
 * to the chosen trainType:
 * - 'TGV': strongly prefers high-speed lines (LGV)
 * - 'TER' | 'Train de nuit' | 'Intercités' | 'Île-de-France': avoids LGV to stick to classic tracks
 * Always returns the true physical distance in meters.
 */
export function shortestPath(
  graph: RailGraph,
  startSid: number,
  endSid: number,
  trainType: TrainType = 'TGV',
  incomingNode?: number,
): RouteResult | null {
  const n = graph.coords.length;
  const cost = new Float64Array(n).fill(Infinity);
  const trueDist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const heap = new MinHeap();

  cost[startSid] = 0;
  trueDist[startSid] = 0;
  heap.push([0, startSid]);

  const useLgv = trainType === 'TGV';
  const incoming = incomingNode !== undefined ? incomingNode : -1;

  while (heap.size) {
    const top = heap.pop();
    if (!top) break;
    const [cc, u] = top;
    if (done[u]) continue;
    done[u] = 1;
    if (u === endSid) break;

    const pPrevNode = prev[u] !== -1 ? prev[u] : (u === startSid ? incoming : -1);
    const pPrev = pPrevNode !== -1 ? graph.coords[pPrevNode] : null;
    const pCur = graph.coords[u];

    for (const e of graph.adj[u]) {
      if (done[e.to]) continue;
      let edgeCost = e.w;
      if (e.kind === 'lgv') {
        edgeCost = useLgv ? e.w * 0.42 : e.w * 18;
      } else if (e.kind === 'junction') {
        edgeCost = e.w * 1.5;
      }

      // Reversal penalty: if turning back > 120 degrees from the incoming direction
      if (pPrev) {
        const pNext = graph.coords[e.to];
        const v1x = pCur[0] - pPrev[0];
        const v1y = pCur[1] - pPrev[1];
        const v2x = pNext[0] - pCur[0];
        const v2y = pNext[1] - pCur[1];
        const m1 = Math.hypot(v1x, v1y);
        const m2 = Math.hypot(v2x, v2y);
        if (m1 > 0.0001 && m2 > 0.0001) {
          const cos = (v1x * v2x + v1y * v2y) / (m1 * m2);
          if (cos < -0.5) {
            edgeCost += 50000; // 50km penalty for reversing!
          }
        }
      }

      const nc = cc + edgeCost;
      if (nc < cost[e.to]) {
        cost[e.to] = nc;
        trueDist[e.to] = trueDist[u] + e.w;
        prev[e.to] = u;
        heap.push([nc, e.to]);
      }
    }
  }

  if (!isFinite(cost[endSid])) return null;
  const nodes: number[] = [];
  let cur = endSid;
  while (cur !== -1) {
    nodes.push(cur);
    cur = prev[cur];
  }
  nodes.reverse();
  return { distance: trueDist[endSid], nodes };
}

/**
 * Computes a multi-waypoint path with forward-direction memory across segments,
 * preventing artificial reversals and U-turns.
 */
export function shortestPathViaWaypoints(
  graph: RailGraph,
  stationSids: number[],
  trainType: TrainType,
): RouteResult | null {
  if (stationSids.length < 2) return null;
  let totalDistance = 0;
  const allNodes: number[] = [];
  let lastInNode: number | undefined;

  for (let i = 1; i < stationSids.length; i++) {
    const fromSid = stationSids[i - 1];
    const toSid = stationSids[i];
    const seg = shortestPath(graph, fromSid, toSid, trainType, lastInNode);
    if (!seg) return null;
    totalDistance += seg.distance;
    if (allNodes.length === 0) {
      allNodes.push(...seg.nodes);
    } else {
      allNodes.push(...seg.nodes.slice(1));
    }
    if (seg.nodes.length >= 2) {
      lastInNode = seg.nodes[seg.nodes.length - 2];
    }
  }
  return { distance: totalDistance, nodes: allNodes };
}

// Douglas-Peucker, tolerance in metres
export function simplify(points: Coord[], tolerance = 8): Coord[] {
  if (points.length <= 2) return points;
  const lat0 = points[0][1];
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const ky = 110540;
  const projected = points.map(([lon, lat]) => [lon * kx, lat * ky]);
  const sqTol = tolerance * tolerance;
  const getSqSegDist = (p: number[], a: number[], b: number[]) => {
    let x = a[0];
    let y = a[1];
    let dx = b[0] - x;
    let dy = b[1] - y;
    if (dx !== 0 || dy !== 0) {
      const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
      if (t > 1) {
        x = b[0];
        y = b[1];
      } else if (t > 0) {
        x += dx * t;
        y += dy * t;
      }
    }
    dx = p[0] - x;
    dy = p[1] - y;
    return dx * dx + dy * dy;
  };
  const step = (first: number, last: number, out: Coord[]) => {
    let maxSq = sqTol;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const sq = getSqSegDist(projected[i], projected[first], projected[last]);
      if (sq > maxSq) {
        index = i;
        maxSq = sq;
      }
    }
    if (index > 0) {
      step(first, index, out);
      out.push(points[index]);
      step(index, last, out);
    }
  };
  const out: Coord[] = [points[0]];
  step(0, points.length - 1, out);
  out.push(points[points.length - 1]);
  return out;
}
