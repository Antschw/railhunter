/** What a station needs to be searched by name. */
export interface SearchableStation {
  readonly id: string;
  readonly name: string;
  readonly aliases?: readonly string[];
  readonly ridership?: number;
}

/**
 * Finds the stations matching a query, the best matches first.
 *
 * @param stations the stations to search
 * @param query what the traveller typed
 * @param limit how many stations to return at most
 */
export function searchStations<T extends SearchableStation>(
  stations: readonly T[],
  query: string,
  limit = 8,
): T[] {
  const wanted = query.toLowerCase();
  return stations
    .filter((station) => station.name.toLowerCase().includes(wanted))
    .slice(0, limit);
}
