import type { IdfLine, Trip } from '../core/models';
import { normalizeText } from '../core/station-search';

/** How the list of journeys is ordered. */
export type TripSort = 'date' | 'distance' | 'name';

/** The `reason` codes the server may refuse a journey with. */
const REASONS = [
  'TRIP_NOT_FOUND',
  'TRAVELLER_NOT_FOUND',
  'STATION_NOT_FOUND',
  'SAME_STATION',
  'TRAIN_TYPE_MISMATCH',
  'NO_DIRECT_SERVICE',
  'LINE_MISMATCH',
  'NO_ROUTE',
] as const;

/** Whether a station has at least one direct service of the given train type, a service reading `<TYPE>:<code>`. */
export function hasServiceOfType(
  station: { readonly id: string; readonly services?: readonly string[] },
  trainType: string,
): boolean {
  const prefix = `${trainType}:`;
  return (station.services ?? []).some((service) => service.startsWith(prefix));
}

/** Stations having at least one direct service of the given train type. */
export function stationsWithService<
  T extends { readonly id: string; readonly services?: readonly string[] },
>(stations: readonly T[], trainType: string): T[] {
  return stations.filter((station) => hasServiceOfType(station, trainType));
}

/** Whether both stations share at least one direct service of the given train type. */
export function sharesServiceOfType(
  a: { readonly id: string; readonly services?: readonly string[] },
  b: { readonly id: string; readonly services?: readonly string[] },
  trainType: string,
): boolean {
  const prefix = `${trainType}:`;
  const servicesOfA = new Set((a.services ?? []).filter((service) => service.startsWith(prefix)));
  return (b.services ?? []).some((service) => servicesOfA.has(service));
}

/** Stations reachable from `from` by one direct train of the type, `from` itself excluded. */
export function reachableFrom<
  T extends { readonly id: string; readonly services?: readonly string[] },
>(
  stations: readonly T[],
  from: { readonly id: string; readonly services?: readonly string[] },
  trainType: string,
): T[] {
  return stationsWithService(stations, trainType).filter(
    (station) => station.id !== from.id && sharesServiceOfType(from, station, trainType),
  );
}

/** The lines of a transport mode. */
export function linesOfMode(lines: readonly IdfLine[], mode: string): IdfLine[] {
  return lines.filter((line) => line.mode === mode);
}

/** The stations served by a line. */
export function stationsOfLine<T extends { readonly lines?: readonly string[] }>(
  stations: readonly T[],
  lineCode: string,
): T[] {
  return stations.filter((station) => (station.lines ?? []).includes(lineCode));
}

/** Whether a station is served by a line. */
export function isOnLine(
  station: { readonly id: string; readonly lines?: readonly string[] },
  lineCode: string,
): boolean {
  return (station.lines ?? []).includes(lineCode);
}

/** The journeys whose departure or arrival matches the query, and of the given train type (`null` keeps every type). */
export function filterTrips(
  trips: readonly Trip[],
  query: string,
  trainType: string | null,
): Trip[] {
  const wanted = normalizeText(query);
  return trips.filter((trip) => {
    if (trainType !== null && trip.trainType !== trainType) return false;
    if (wanted === '') return true;
    return (
      normalizeText(trip.fromName).includes(wanted) || normalizeText(trip.toName).includes(wanted)
    );
  });
}

/** An ordered copy of the journeys: most recent first with the undated ones last, longest first, or by station name. */
export function sortTrips(trips: readonly Trip[], criterion: TripSort, locale: string): Trip[] {
  const sorted = [...trips];
  switch (criterion) {
    case 'distance':
      sorted.sort((a, b) => b.distanceKm - a.distanceKm);
      break;
    case 'name':
      sorted.sort(
        (a, b) =>
          a.fromName.localeCompare(b.fromName, locale) || a.toName.localeCompare(b.toName, locale),
      );
      break;
    case 'date':
      sorted.sort((a, b) => {
        if (a.date !== null && b.date !== null) return b.date.localeCompare(a.date);
        if (a.date !== null) return -1;
        if (b.date !== null) return 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
      break;
  }
  return sorted;
}

/** The translation key of a refusal: the `reason` of the Problem Details body, or `UNKNOWN`. */
export function refusalKey(error: unknown): string {
  const reason = reasonOf(error);
  return typeof reason === 'string' && (REASONS as readonly string[]).includes(reason)
    ? `railhunter.errors.${reason}`
    : 'railhunter.errors.UNKNOWN';
}

function reasonOf(error: unknown): unknown {
  if (typeof error !== 'object' || error === null || !('error' in error)) return undefined;
  const body = (error as { readonly error: unknown }).error;
  if (typeof body !== 'object' || body === null || !('reason' in body)) return undefined;
  return (body as { readonly reason: unknown }).reason;
}
