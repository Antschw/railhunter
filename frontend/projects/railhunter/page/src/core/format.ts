/** Formats a distance in the given language, with one decimal below 100 km: `42.5 km`, `1,054 km`. */
export function formatKm(km: number, language: string): string {
  const digits = km < 100 ? 1 : 0;
  return `${new Intl.NumberFormat(language, { maximumFractionDigits: digits }).format(km)} km`;
}

/** Formats a `YYYY-MM-DD` day in the given language, without any time zone shift. */
export function formatDay(day: string, language: string): string {
  return new Intl.DateTimeFormat(language, { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  );
}

/** Today in the traveller's time zone, as `YYYY-MM-DD`. */
export function today(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${String(now.getDate()).padStart(2, '0')}`;
}
