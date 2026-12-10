import type { Station } from './types';

export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export interface SearchableStation {
  id: string;
  name: string;
  aliases?: string[];
  ridership?: number;
}

export function searchStations<T extends SearchableStation>(stations: T[], query: string, limit = 8): T[] {
  const q = normalizeText(query);
  if (!q) {
    return [...stations].sort((a, b) => (b.ridership ?? 0) - (a.ridership ?? 0)).slice(0, limit);
  }

  const tokens = q.split(' ').filter(Boolean);
  const results: { station: T; score: number }[] = [];

  for (const station of stations) {
    const names = [station.name, ...(station.aliases ?? [])].map(normalizeText);
    let best = 0;
    for (const name of names) {
      if (name === q) best = Math.max(best, 1000);
      else if (name.startsWith(q)) best = Math.max(best, 820 - Math.min(80, name.length - q.length));
      else if (name.includes(q)) best = Math.max(best, 640 - Math.min(120, name.indexOf(q)));
      else if (tokens.every((t) => name.includes(t))) best = Math.max(best, 420);
    }
    if (best > 0) {
      const popularity = Math.min(160, Math.log10(1 + (station.ridership ?? 0)) * 26);
      results.push({ station, score: best + popularity });
    }
  }

  results.sort((a, b) => b.score - a.score || a.station.name.localeCompare(b.station.name, 'fr'));
  return results.slice(0, limit).map((r) => r.station);
}

export function formatKm(km: number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(km)} km`;
}

export function formatDate(date: string | null): string {
  if (!date) return 'Date non renseignée';
  const d = new Date(`${date}T12:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
}
