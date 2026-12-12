/** What a station needs to be searched by name. */
export interface SearchableStation {
  readonly id: string;
  readonly name: string;
  readonly aliases?: readonly string[];
  readonly ridership?: number;
}

/**
 * Reduces a text to the form the search compares: lower case, no accents, and
 * every run of characters other than letters and digits reduced to one space.
 *
 * @param input the text to reduce
 * @returns the reduced text, trimmed
 */
export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Finds the stations matching a query, the best matches first.
 *
 * A station matches on its name or on one of its aliases. Exact matches score
 * 1000, prefix matches 820 minus the extra length (capped at 80), substring
 * matches 640 minus the position of the match (capped at 120), and a station
 * whose name contains every word of the query scores 420. The popularity of
 * the station adds at most 160 on top. Ties are sorted by name. An empty
 * query returns the most used stations.
 *
 * @param stations the stations to search
 * @param query what the traveller typed
 * @param limit how many stations to return at most
 * @returns the matching stations, best first
 */
export function searchStations<T extends SearchableStation>(
  stations: readonly T[],
  query: string,
  limit = 8,
): T[] {
  const normalizedQuery = normalizeText(query);
  if (normalizedQuery === '') {
    return [...stations].sort((a, b) => (b.ridership ?? 0) - (a.ridership ?? 0)).slice(0, limit);
  }

  const tokens = normalizedQuery.split(' ').filter(Boolean);
  const matches: { station: T; score: number }[] = [];

  for (const station of stations) {
    const names = [station.name, ...(station.aliases ?? [])].map(normalizeText);
    let best = 0;
    for (const name of names) {
      if (name === normalizedQuery) {
        best = Math.max(best, 1000);
      } else if (name.startsWith(normalizedQuery)) {
        best = Math.max(best, 820 - Math.min(80, name.length - normalizedQuery.length));
      } else if (name.includes(normalizedQuery)) {
        best = Math.max(best, 640 - Math.min(120, name.indexOf(normalizedQuery)));
      } else if (tokens.every((token) => name.includes(token))) {
        best = Math.max(best, 420);
      }
    }
    if (best > 0) {
      const popularity = Math.min(160, Math.log10(1 + (station.ridership ?? 0)) * 26);
      matches.push({ station, score: best + popularity });
    }
  }

  matches.sort((a, b) => b.score - a.score || a.station.name.localeCompare(b.station.name, 'fr'));
  return matches.slice(0, limit).map((match) => match.station);
}
