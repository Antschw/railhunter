import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getIdfLine, getIdfLineColor, getIdfLineLabel } from './idf-catalog.ts';
import type { IDFStation } from './types.ts';

export class IdfRouteError extends Error {}

type Coord = [number, number];

interface IdfEdge {
  to: number;
  distMeters: number;
}

interface IdfLineGraph {
  nodes: Coord[];
  adj: IdfEdge[][];
  stationNodes: Map<string, number>; // stationId -> node index
}

function distMeters(a: Coord, b: Coord): number {
  const dx = (a[0] - b[0]) * 73000;
  const dy = (a[1] - b[1]) * 111000;
  return Math.hypot(dx, dy);
}

declare global {
  // eslint-disable-next-line no-var
  var __idfGraphCache: Map<string, IdfLineGraph> | undefined;
  // eslint-disable-next-line no-var
  var __idfStationsCache: IDFStation[] | undefined;
}

export async function getIdfStations(): Promise<IDFStation[]> {
  if (globalThis.__idfStationsCache) return globalThis.__idfStationsCache;
  const filePath = path.join(process.cwd(), 'public', 'data', 'stations-idf.json');
  const raw = await readFile(filePath, 'utf8');
  globalThis.__idfStationsCache = JSON.parse(raw) as IDFStation[];
  return globalThis.__idfStationsCache;
}

async function getLineGraph(lineCode: string): Promise<IdfLineGraph> {
  if (!globalThis.__idfGraphCache) {
    globalThis.__idfGraphCache = new Map();
  }
  const cached = globalThis.__idfGraphCache.get(lineCode);
  if (cached) return cached;

  const netPath = path.join(process.cwd(), 'public', 'data', 'network-idf.geojson');
  const netRaw = JSON.parse(await readFile(netPath, 'utf8'));
  const lineFeatures = (netRaw.features as Array<{
    properties: { line: string };
    geometry: { type: string; coordinates: Coord[] };
  }>).filter((f) => f.properties.line === lineCode && f.geometry?.type === 'LineString');

  if (lineFeatures.length === 0) {
    throw new IdfRouteError(`Ligne ${lineCode} introuvable dans le réseau.`);
  }

  const nodes: Coord[] = [];
  const adj: IdfEdge[][] = [];

  function getOrCreateNode(coord: Coord): number {
    // Spatial index snap within 25 meters
    for (let i = 0; i < nodes.length; i++) {
      if (distMeters(nodes[i], coord) < 25) return i;
    }
    const idx = nodes.length;
    nodes.push([Number(coord[0].toFixed(5)), Number(coord[1].toFixed(5))]);
    adj.push([]);
    return idx;
  }

  for (const feature of lineFeatures) {
    const coords = feature.geometry.coordinates;
    for (let i = 0; i < coords.length - 1; i++) {
      const u = getOrCreateNode(coords[i]);
      const v = getOrCreateNode(coords[i + 1]);
      const d = distMeters(coords[i], coords[i + 1]);
      adj[u].push({ to: v, distMeters: d });
      adj[v].push({ to: u, distMeters: d });
    }
  }

  // Snap stations serving this line
  const allStations = await getIdfStations();
  const lineStations = allStations.filter((s) => s.lines.includes(lineCode));
  const stationNodes = new Map<string, number>();

  for (const st of lineStations) {
    const stCoord: Coord = [st.lon, st.lat];
    let bestNode = -1;
    let bestDist = Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const d = distMeters(nodes[i], stCoord);
      if (d < bestDist) {
        bestDist = d;
        bestNode = i;
      }
    }
    // Snap if reasonably close (< 800m, handles complex multimodal stations)
    if (bestNode !== -1 && bestDist < 800) {
      stationNodes.set(st.id, bestNode);
    }
  }

  const graph: IdfLineGraph = { nodes, adj, stationNodes };
  globalThis.__idfGraphCache.set(lineCode, graph);
  return graph;
}

export interface ComputedIdfRoute {
  path: Coord[];
  distanceKm: number;
  lineCode: string;
  lineName: string;
  color: string;
}

export async function computeIdfRoute(
  fromId: string,
  toId: string,
  lineCode: string,
): Promise<ComputedIdfRoute> {
  if (!fromId || !toId) {
    throw new IdfRouteError('Veuillez sélectionner une station de départ et d’arrivée.');
  }
  if (fromId === toId) {
    throw new IdfRouteError('La station de départ et d’arrivée doivent être différentes.');
  }

  const lineDef = getIdfLine(lineCode);
  if (!lineDef) {
    throw new IdfRouteError(`Ligne ${lineCode} inconnue.`);
  }

  const allStations = await getIdfStations();
  const fromStation = allStations.find((s) => s.id === fromId);
  const toStation = allStations.find((s) => s.id === toId);

  if (!fromStation || !toStation) {
    throw new IdfRouteError('Station introuvable dans le réseau d’Île-de-France.');
  }

  if (!fromStation.lines.includes(lineCode) || !toStation.lines.includes(lineCode)) {
    throw new IdfRouteError(
      `Les stations ${fromStation.name} et ${toStation.name} ne sont pas toutes deux desservies par ${lineDef.name}.`,
    );
  }

  const graph = await getLineGraph(lineCode);
  const startNode = graph.stationNodes.get(fromId);
  const targetNode = graph.stationNodes.get(toId);

  if (startNode === undefined || targetNode === undefined) {
    throw new IdfRouteError('Impossible de localiser ces stations sur le tracé de la ligne.');
  }

  // Dijkstra
  const n = graph.nodes.length;
  const dist = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const visited = new Uint8Array(n);

  dist[startNode] = 0;

  for (;;) {
    let u = -1;
    let minD = Infinity;
    for (let i = 0; i < n; i++) {
      if (!visited[i] && dist[i] < minD) {
        minD = dist[i];
        u = i;
      }
    }
    if (u === -1 || u === targetNode) break;
    visited[u] = 1;

    for (const edge of graph.adj[u]) {
      if (visited[edge.to]) continue;
      const alt = dist[u] + edge.distMeters;
      if (alt < dist[edge.to]) {
        dist[edge.to] = alt;
        prev[edge.to] = u;
      }
    }
  }

  if (dist[targetNode] === Infinity) {
    throw new IdfRouteError(`Aucun itinéraire direct continu n’a été trouvé sur la ${lineDef.name}.`);
  }

  // Reconstruct path
  const pathNodes: number[] = [];
  let curr = targetNode;
  while (curr !== -1) {
    pathNodes.push(curr);
    if (curr === startNode) break;
    curr = prev[curr];
  }
  pathNodes.reverse();

  const pathCoords = pathNodes.map((idx) => graph.nodes[idx]);
  const distanceKm = Math.round((dist[targetNode] / 1000) * 10) / 10;

  return {
    path: pathCoords,
    distanceKm,
    lineCode: lineDef.code,
    lineName: lineDef.name,
    color: lineDef.color,
  };
}
