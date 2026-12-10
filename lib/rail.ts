import { DIRECT_SERVICES, getSharedDirectServices } from './catalog.ts';
import {
  buildRailGraph,
  findStation,
  shortestPath,
  shortestPathViaWaypoints,
  simplify,
  type Coord,
  type RailGraph,
} from './railgraph.ts';
import type { TrainType } from './types.ts';

declare global {
  // eslint-disable-next-line no-var
  var __railhunterGraphV5: Promise<RailGraph> | undefined;
}

export class RouteError extends Error {}

export function getGraph(): Promise<RailGraph> {
  if (!globalThis.__railhunterGraphV5) {
    globalThis.__railhunterGraphV5 = buildRailGraph({ onlyActive: true });
  }
  return globalThis.__railhunterGraphV5;
}

export interface ComputedRoute {
  path: Coord[];
  distanceKm: number;
  serviceId?: string;
}

export async function computeRoute(
  fromId: string,
  toId: string,
  trainType: TrainType = 'TGV',
): Promise<ComputedRoute> {
  if (!fromId || !toId) {
    throw new RouteError('Choisissez une gare de départ et une gare d’arrivée.');
  }
  if (fromId === toId) {
    throw new RouteError('Les deux gares doivent être différentes.');
  }

  const graph = await getGraph();
  const from = graph.stations.get(fromId);
  const to = graph.stations.get(toId);
  if (!from || !to) {
    throw new RouteError('Gare introuvable dans le réseau.');
  }

  const sharedServices = getSharedDirectServices(from, to, trainType);
  if (sharedServices.length === 0) {
    throw new RouteError(
      `Aucune liaison directe sans correspondance en ${trainType} entre ${from.name} et ${to.name}.`,
    );
  }

  const primaryServiceId = sharedServices[0];
  const serviceDef = DIRECT_SERVICES.find((s) => s.id === primaryServiceId);

  let result = null;

  // If the matched direct service defines corridor checkpoint(s) (e.g. Angers for Paris <-> Pays de la Loire, or classic lines for night trains):
  const vias = serviceDef?.via ?? serviceDef?.waypoints;
  if (serviceDef && vias && vias.length > 0) {
    const viaStations = vias
      .map((name) => findStation(graph, name))
      .filter((s): s is NonNullable<typeof s> => Boolean(s) && Boolean((s as any).id !== from.id && (s as any).id !== to.id));

    const fromOrder = serviceDef.stations.findIndex(
      (name) => findStation(graph, name)?.id === from.id,
    );
    const toOrder = serviceDef.stations.findIndex(
      (name) => findStation(graph, name)?.id === to.id,
    );

    let activeVias = viaStations;
    if (fromOrder !== -1 && toOrder !== -1) {
      const minO = Math.min(fromOrder, toOrder);
      const maxO = Math.max(fromOrder, toOrder);
      activeVias = viaStations.filter((s) => {
        const o = serviceDef.stations.findIndex(
          (name) => findStation(graph, name)?.id === s.id,
        );
        return o > minO && o < maxO;
      });
      if (fromOrder > toOrder) {
        activeVias.reverse();
      }
    }

    if (activeVias.length > 0) {
      // For intermediate checkpoints, route through their railway through-track node (graph.adj[s.sid][0].to)
      // rather than the station building leaf node (s.sid), preventing artificial 180° leaf-node U-turns!
      const waypoints = [
        from.sid,
        ...activeVias.map((s) => graph.adj[s.sid]?.[0]?.to ?? s.sid),
        to.sid,
      ];
      result = shortestPathViaWaypoints(graph, waypoints, trainType);
    }
  }

  if (!result) {
    result = shortestPath(graph, from.sid, to.sid, trainType);
  }

  if (!result) {
    throw new RouteError('Aucun itinéraire ferroviaire n’a été trouvé entre ces deux gares.');
  }

  const simplified = simplify(
    result.nodes.map((n) => graph.coords[n]),
    16,
  ).map(([lon, lat]) => [Number(lon.toFixed(5)), Number(lat.toFixed(5))] as Coord);

  return {
    path: simplified,
    distanceKm: Math.round(result.distance / 100) / 10,
    serviceId: primaryServiceId,
  };
}
